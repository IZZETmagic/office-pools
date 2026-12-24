-- =============================================================
-- 222 — A PUBLIC POOL SAYS WHERE ITS GAME IS
-- =============================================================
-- Discover shows every pool the same three numbers: players, matchweek, picks lock. For three of the
-- games that is the wrong answer to "what happens if I join today?":
--   · Last Man Standing  a round is running, and a late joiner waits for the next one
--   · Showdown           this week's pairs may already be drawn, so the first duel is a week later
--   · Predict the Table  it pays for things nobody outside the pool can read the price of
-- and a round-by-round cup never says which stage it has reached.
--
-- The facts exist. Every table holding them (`league_lms_rounds`, `league_lms_survivors`,
-- `league_duels`, `league_pool_settings`, `pool_round_states`) is readable by the pool's members only,
-- which is right for the rows and wrong for these few numbers.
--
-- ⭐ NUMBERS, NOT A DOOR — the rule 184 set. Counts, a round number, a matchweek number, a stage and a
-- price list. No entry ids, no names, and never WHO is still in or who plays whom. Public pools only: a
-- private pool is simply missing from the result, and callers draw the card without its extra facts.
--
-- Every rule is somebody else's, read rather than restated:
--   · who is in a round and still standing    league_lms_settle (134: a retired entry does not count)
--   · the first duel a joiner can be drawn in league_showdown_plays_matchweek + league_duel_is_revealed,
--                                             the two tests league_generate_duel_schedule writes by
--   · table prices and bands                  the COALESCE in league_score_table and
--                                             /api/pools/[pool_id]/table-prediction (093 / 113)
--
-- Idempotent: `create or replace`, grants restated.
-- =============================================================

create or replace function public.public_pool_game_facts(p_pool_ids uuid[])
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
  where p.pool_id = any (p_pool_ids)
    and p.is_private = false;
$$;

comment on function public.public_pool_game_facts(uuid[]) is
  'Where each PUBLIC pool''s game has got to, for people deciding whether to join: the Last Man Standing round, the first Showdown duel, the Table prices, the cup stage. Counts and prices only — no ids, no names. See 222.';

revoke all on function public.public_pool_game_facts(uuid[]) from public, anon;
grant execute on function public.public_pool_game_facts(uuid[]) to authenticated, service_role;
