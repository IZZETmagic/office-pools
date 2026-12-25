-- =============================================================
-- 223 — AN INVITE SAYS WHERE ITS GAME IS
-- =============================================================
-- 222 tells Discover where a PUBLIC pool's game has got to: the Last Man Standing round, the first
-- Showdown duel, the Table's prices, the cup's stage. The invite page (/join/CODE) needs the same facts,
-- and most pools people are invited to are private.
--
-- So 222's body moves, word for word, into `pool_game_facts`, which answers for any pool and which only
-- the service role may call: the website reads it for ONE pool, found by its invite code. The public
-- function keeps its name, its grants and its answer, and becomes "the same, for public pools".
--
-- ⭐ ONE COPY OF THE RULES. The page and Discover cannot disagree about which round you would join.
--
-- Idempotent: `create or replace`, grants restated.
-- =============================================================

create or replace function public.pool_game_facts(p_pool_ids uuid[])
returns table (pool_id uuid, facts jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select p.pool_id,
    case
      -- The open round. `lockAt` is the round's FIRST lock: once it has passed, an entry waits for the
      -- next round (lms_entry_joins_open_round). The caller compares it, so a card drawn a minute
      -- later is still right.
      when p.league_mode = 'last_man_standing' then (
        select jsonb_build_object('round', jsonb_build_object(
                 'number', r.round_number,
                 'startsAt', r.first_matchweek,
                 'lockAt', mw.lock_at,
                 'entries', c.entries,
                 'standing', c.standing))
          from public.league_lms_rounds r
          left join public.league_matchweeks mw
            on mw.season_id = p.league_season_id and mw.matchweek_number = r.first_matchweek
         cross join lateral (
           select count(*)::integer as entries,
                  (count(*) filter (where s.eliminated_matchweek is null))::integer as standing
             from public.league_lms_survivors s
             join public.pool_entries e on e.entry_id = s.entry_id and e.retired_at is null
            where s.round_id = r.round_id
         ) c
         where r.pool_id = p.pool_id and r.last_matchweek is null
         limit 1)

      -- The first matchweek whose pairs are not drawn. `offset 0` fences the ordered weeks, so the two
      -- calls below run week by week and stop at the first that passes, not once for all 38.
      when p.league_mode = 'showdown' then (
        select jsonb_build_object('firstDuel', w.matchweek_number)
          from (select m.matchweek_number, m.lock_at
                  from public.league_matchweeks m
                 where m.season_id = p.league_season_id and m.lock_at > now()
                 order by m.lock_at, m.matchweek_number
                offset 0) w
         where public.league_showdown_plays_matchweek(p.pool_id, w.matchweek_number)
           and not public.league_duel_is_revealed(p.pool_id, w.matchweek_number)
         order by w.lock_at, w.matchweek_number
         limit 1)

      when p.league_mode = 'table' then (
        select jsonb_build_object('table', jsonb_build_object(
                 'clubs', ls.club_count,
                 'bandsOnly', coalesce(p.league_table_profile = 'headline_only', false),
                 'exact', coalesce(s.table_exact_points, 100),
                 'step', coalesce(s.table_step_penalty, 20),
                 'champion', coalesce(s.table_champion_bonus, 500),
                 'top', coalesce(s.table_top_four_bonus, 100),
                 'topSet', coalesce(s.table_perfect_top_four_bonus, 250),
                 'europa', case when b.bands ->> 'europa_from' is null then null
                                else coalesce(s.table_europa_bonus, 50) end,
                 'conference', case when b.bands ->> 'conference_from' is null then null
                                    else coalesce(s.table_conference_bonus, 25) end,
                 'relegation', coalesce(s.table_relegation_bonus, 100),
                 'topN', coalesce(s.table_top_n, (b.bands ->> 'top_n')::integer, 4),
                 'relegationN', coalesce(s.table_relegation_n, (b.bands ->> 'relegation_n')::integer, 3)))
          from public.league_seasons ls
         cross join lateral (select public.league_default_bands(ls.season_id) as bands) b
          left join public.league_pool_settings s on s.pool_id = p.pool_id
         where ls.season_id = p.league_season_id)

      when p.prediction_mode = 'progressive' then (
        select jsonb_build_object('stage', jsonb_build_object('key', r.round_key, 'lockAt', r.deadline))
          from public.pool_round_states r
         where r.pool_id = p.pool_id and r.state = 'open'
         order by r.deadline nulls last
         limit 1)
    end as facts
  from public.pools p
  where p.pool_id = any (p_pool_ids);
$$;

comment on function public.pool_game_facts(uuid[]) is
  'Where each pool''s game has got to, private pools included, for the invite page. Service role only: the website asks for the one pool an invite code names. Counts and prices only — no ids, no names. See 222 and 223.';

revoke all on function public.pool_game_facts(uuid[]) from public, anon, authenticated;
grant execute on function public.pool_game_facts(uuid[]) to service_role;

-- Public pools only, as before 223. The private ones are left out BEFORE the facts are worked out.
create or replace function public.public_pool_game_facts(p_pool_ids uuid[])
returns table (pool_id uuid, facts jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select f.pool_id, f.facts
    from public.pool_game_facts(array(
      select p.pool_id from public.pools p where p.pool_id = any (p_pool_ids) and p.is_private = false
    )) f;
$$;

revoke all on function public.public_pool_game_facts(uuid[]) from public, anon;
grant execute on function public.public_pool_game_facts(uuid[]) to authenticated, service_role;
