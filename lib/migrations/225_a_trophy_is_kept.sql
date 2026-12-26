-- =============================================================
-- 225 — A TROPHY IS KEPT
-- =============================================================
-- League trophies for Pick'em and Showdown (Ryan approved the set on 2026-12-25;
-- drafts/2026-12-25_league_trophies_plan.md). Last Man Standing and Table follow in their own updates.
--
--   league_trophies                  one row per trophy a member has won
--   league_trophy_weeks              which matchweeks have been judged, so each is judged once
--   league_trophies_won(pool, week)  the rules. Read-only: what that matchweek earned, written nowhere
--   league_award_trophies()          the job. Every five minutes; judges weeks that have just settled
--
-- ⚠ ADDITIVE ONLY. No existing table, column, policy, trigger or function is touched.
--
-- ⚠⚠ IT ARRIVES SWITCHED OFF. The first run judges every week already played this season, and that
-- fill-in is Ryan's to approve. To switch it on:
--   UPDATE sync_settings SET setting_value = 'true', updated_at = now()
--    WHERE setting_key = 'league_trophies_enabled';
--
-- ⭐ NOTHING HERE SCORES OR RANKS. Points come from `league_match_scores`, places from the history that
-- 149 captures when a week settles, duels from `league_duels`. It is its own cron job, not a trigger on
-- the settling week, so a fault in a trophy can never hold up anybody's points.
--
-- ⭐ A WEEK IS JUDGED ONCE, WHEN IT SETTLES (`ranks_snapshot_at`, 094), and what it gave is kept. A
-- result corrected afterwards takes nothing away and gives nothing new for that week; the season's
-- running counts do use the corrected result from the next week on.
--
-- ⚠ WEEKS CAN SETTLE OUT OF ORDER, or not at all: La Liga matchweek 8 was still open in December, two
-- months after its one abandoned match. So a week never waits for an earlier one. It is judged on
-- every finished match up to and including it, and only gives what was completed IN it.
--
-- What the plan's one-line rules leave open, and the reading taken here:
--   · "in a row" means consecutive matches. One you did not pick is neither right nor a miss, so it
--     ends a run of either. Otherwise picking one safe match a week would earn Inferno.
--   · "4+ members" means four who are playing: a trophy that compares you with the pool needs picks
--     from at least four members, or the last active member of a quiet pool would win it every week.
--   · A calendar month needs at least two of the pool's matchweeks. With one, Manager of the Month is
--     the Matchweek Winner again.
--   · Season targets are written for 380 matches and scaled to the matches the pool has, which also
--     gives the 18-club leagues their 16 draws and 8 / 24 / 32 exact scores.
--   · Top Dog is held, not won, so it has no row: it is whoever 149 has first after the latest week.
-- =============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.league_trophies (
  entry_id          uuid        NOT NULL REFERENCES public.pool_entries(entry_id) ON DELETE CASCADE,
  pool_id           uuid        NOT NULL REFERENCES public.pools(pool_id) ON DELETE CASCADE,
  trophy            text        NOT NULL,
  -- What it was won for, so the same thing cannot be given twice: a match (its fixture_id), a
  -- matchweek ('17'), a calendar month ('2026-11') or the whole season ('season').
  occasion          text        NOT NULL,
  matchweek_number  integer     NOT NULL,   -- the matchweek that earned it
  fixture_id        uuid        REFERENCES public.league_fixtures(fixture_id) ON DELETE SET NULL,
  awarded_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (entry_id, trophy, occasion)
);
CREATE INDEX IF NOT EXISTS idx_league_trophies_pool ON public.league_trophies (pool_id, matchweek_number);

COMMENT ON TABLE public.league_trophies IS
  'Migration 225. Every league trophy a member has won, kept for good. Written only by '
  'league_award_trophies(). Deny-all: admin client only.';

CREATE TABLE IF NOT EXISTS public.league_trophy_weeks (
  pool_id           uuid        NOT NULL REFERENCES public.pools(pool_id) ON DELETE CASCADE,
  matchweek_number  integer     NOT NULL,
  judged_at         timestamptz,            -- NULL: it failed, and is tried again
  attempts          integer     NOT NULL DEFAULT 1,
  last_error        text,
  PRIMARY KEY (pool_id, matchweek_number)
);

COMMENT ON TABLE public.league_trophy_weeks IS
  'Migration 225. Which matchweeks each pool''s trophies have been judged for. A row with no '
  'judged_at failed and is retried. Deny-all: admin client only.';

ALTER TABLE public.league_trophies     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.league_trophy_weeks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.league_trophies, public.league_trophy_weeks FROM anon, authenticated;

-- The first matchweek a pool plays: the start it was given (143/165) or, for the pools made before
-- that was stored, the first week to lock after it was created. A week it scored in always counts.
CREATE OR REPLACE FUNCTION public.league_trophy_first_week(p_pool_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $fn$
  SELECT COALESCE(p.league_start_matchweek, LEAST(
           (SELECT min(s.matchweek_number) FROM league_match_scores s WHERE s.pool_id = p.pool_id),
           (SELECT m.matchweek_number
              FROM league_matchweeks m
             WHERE m.season_id = p.league_season_id AND m.lock_at > p.created_at
             ORDER BY m.lock_at, m.matchweek_number
             LIMIT 1)))
    FROM pools p
   WHERE p.pool_id = p_pool_id;
$fn$;

COMMENT ON FUNCTION public.league_trophy_first_week(uuid) IS
  'The first matchweek a league pool plays, for its trophies. Migration 225.';

-- A season target in this pool. Written for 380 matches (20 clubs, 38 weeks) and scaled to the matches
-- the pool has. Counted from the calendar, not from the fixture list, so a match moved between weeks
-- never moves anybody's target.
CREATE OR REPLACE FUNCTION public.league_trophy_target(p_pool_id uuid, p_full_season integer)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $fn$
  SELECT GREATEST(1, round(p_full_season * s.club_count / 2.0
                           * (s.matchweek_count - league_trophy_first_week(p.pool_id) + 1) / 380.0))::int
    FROM pools p
    JOIN league_seasons s ON s.season_id = p.league_season_id
   WHERE p.pool_id = p_pool_id;
$fn$;

COMMENT ON FUNCTION public.league_trophy_target(uuid, integer) IS
  'A season-long trophy target (20 draws, 30 exact scores) scaled to the matches this pool has. '
  'Migration 225.';

CREATE OR REPLACE FUNCTION public.league_trophies_won(p_pool_id uuid, p_matchweek integer)
RETURNS TABLE (entry_id uuid, trophy text, occasion text, fixture_id uuid)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $fn$
  WITH pool AS (
    SELECT p.league_season_id AS season_id,
           p.league_mode = 'showdown' AS has_duels,
           -- ⚠ NULL depth is a Scores pool (064), so test for 'results', never for 'scores'.
           p.league_depth IS DISTINCT FROM 'results' AS has_scores,
           s.club_count AS clubs,
           s.matchweek_count AS last_week,
           league_trophy_first_week(p.pool_id) AS first_week
      FROM pools p
      JOIN league_seasons s ON s.season_id = p.league_season_id
     WHERE p.pool_id = p_pool_id AND p.league_mode IN ('pickem', 'showdown')
  ),
  -- Everybody who can win: the same test as league_finalize_ranks (057). Whoever has left cannot.
  field AS (
    SELECT pe.entry_id, pe.member_id
      FROM pool_entries pe
     WHERE pe.pool_id = p_pool_id AND pe.member_id IS NOT NULL AND pe.retired_at IS NULL
  ),
  size AS (SELECT count(*)::int AS entries, count(DISTINCT f.member_id)::int AS members FROM field f),

  -- ---------------------------------------------------------------- the matches
  games AS (
    SELECT g.fixture_id, m.matchweek_number AS n, g.home_club_id, g.away_club_id,
           g.home_goals = g.away_goals AS was_draw,
           to_char(g.kickoff_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
           row_number() OVER (ORDER BY m.matchweek_number, g.kickoff_at, g.fixture_number) AS seq
      FROM pool
      JOIN league_matchweeks m ON m.season_id = pool.season_id
       AND m.matchweek_number BETWEEN pool.first_week AND p_matchweek
      JOIN league_fixtures g ON g.matchweek_id = m.matchweek_id AND g.is_completed
  ),
  calls AS (
    SELECT f.entry_id, f.member_id, g.fixture_id, g.n, g.seq, g.month, g.was_draw,
           CASE WHEN s.entry_id IS NULL     THEN 'none'
                WHEN s.score_type = 'miss'  THEN 'miss'
                ELSE 'right' END AS call,
           COALESCE(s.score_type = 'exact', false) AS exact,
           COALESCE(s.total_points, 0) AS pts
      FROM field f
     CROSS JOIN games g
      LEFT JOIN league_match_scores s ON s.entry_id = f.entry_id AND s.fixture_id = g.fixture_id
  ),
  -- `run` counts how many of the same call in a row this one makes.
  runs AS (
    SELECT i.*, row_number() OVER (PARTITION BY i.entry_id, i.call, i.island ORDER BY i.seq) AS run
      FROM (SELECT c.*, c.seq - row_number() OVER (PARTITION BY c.entry_id, c.call ORDER BY c.seq) AS island
              FROM calls c) i
  ),
  streaks AS (
    SELECT r.entry_id, r.fixture_id, r.n, r.call, r.run,
           lag(r.call) OVER w AS call_before, lag(r.run) OVER w AS run_before
      FROM runs r
    WINDOW w AS (PARTITION BY r.entry_id ORDER BY r.seq)
  ),
  crowd AS (
    SELECT c.fixture_id,
           count(DISTINCT c.member_id) FILTER (WHERE c.call <> 'none') AS members_in,
           count(*) FILTER (WHERE c.call <> 'none') AS picked,
           count(*) FILTER (WHERE c.call = 'right') AS were_right
      FROM calls c
     WHERE c.n = p_matchweek
     GROUP BY c.fixture_id
  ),

  -- ---------------------------------------------------------------- the weeks
  my_weeks AS (
    SELECT c.entry_id, c.n, count(*) AS games,
           count(*) FILTER (WHERE c.call <> 'none') AS picked,
           count(*) FILTER (WHERE c.call = 'right') AS were_right,
           count(*) FILTER (WHERE c.exact) AS exacts,
           sum(c.pts) AS pts
      FROM calls c
     GROUP BY c.entry_id, c.n
  ),
  this_week AS (SELECT w.* FROM my_weeks w WHERE w.n = p_matchweek),
  contested AS (
    SELECT c.n
      FROM calls c
     WHERE c.call <> 'none'
     GROUP BY c.n
    HAVING count(DISTINCT c.member_id) >= 4
  ),
  -- Four members in the pool, and four who picked this week.
  four AS (
    SELECT 1 FROM size WHERE size.members >= 4 AND EXISTS (SELECT 1 FROM contested x WHERE x.n = p_matchweek)
  ),
  best_week AS (
    SELECT max(w.pts) AS pts, count(*) FILTER (WHERE w.pts = (SELECT max(t.pts) FROM this_week t)) AS sharing
      FROM this_week w
  ),

  -- ---------------------------------------------------------------- the calendar months
  -- A month is over once its last matchweek settles and nothing in it is still to be played. It is
  -- looked at again a week later, in case a rearranged match was holding it open.
  months AS (
    SELECT to_char(g.kickoff_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month
      FROM pool
      JOIN league_matchweeks m ON m.season_id = pool.season_id AND m.matchweek_number >= pool.first_week
      JOIN league_fixtures g ON g.matchweek_id = m.matchweek_id AND g.status NOT IN ('postponed', 'cancelled')
     GROUP BY 1
    HAVING max(m.matchweek_number) IN (p_matchweek - 1, p_matchweek)
       AND count(DISTINCT m.matchweek_number) >= 2
       AND bool_and(g.is_completed)
  ),
  my_months AS (
    SELECT c.month, c.entry_id, sum(c.pts) AS pts,
           count(*) FILTER (WHERE c.call <> 'none') AS picked, count(*) AS games
      FROM calls c JOIN months USING (month)
     GROUP BY c.month, c.entry_id
  ),
  month_best AS (
    SELECT c.month
      FROM calls c JOIN months USING (month) CROSS JOIN size
     WHERE c.call <> 'none' AND size.members >= 4
       AND NOT EXISTS (SELECT 1 FROM league_trophies t
                        WHERE t.pool_id = p_pool_id AND t.trophy = 'manager_of_the_month' AND t.occasion = c.month)
     GROUP BY c.month
    HAVING count(DISTINCT c.member_id) >= 4
  ),

  -- ---------------------------------------------------------------- the season so far
  season AS (
    SELECT c.entry_id,
           count(*) FILTER (WHERE c.call = 'right') AS were_right,
           count(*) FILTER (WHERE c.call = 'right' AND c.was_draw) AS draws,
           count(*) FILTER (WHERE c.exact) AS exacts
      FROM calls c
     GROUP BY c.entry_id
  ),
  -- `back` is 1 for this week, 2 for the one before it. Counted over the weeks that had matches and
  -- settled: moving fixtures empties about one matchweek a season (106), and that must not end a reign.
  places AS (
    SELECT h.entry_id, h.matchweek_number AS n, h.rank, dense_rank() OVER (ORDER BY h.matchweek_number DESC) AS back,
           -- Closed up over anybody who has since left, so their going is not a climb.
           row_number() OVER (PARTITION BY h.matchweek_number ORDER BY h.rank) AS place,
           h.matchweek_number IN (SELECT x.n FROM contested x) AS contested
      FROM league_entry_rank_history h
      JOIN field f ON f.entry_id = h.entry_id
     WHERE h.matchweek_number IN (SELECT g.n FROM games g)
  ),

  -- ---------------------------------------------------------------- the duels, one row per side
  duels AS (
    SELECT d.matchweek_number AS n, x.me, x.foe, x.won, x.lost
      FROM pool
      JOIN league_duels d ON pool.has_duels AND d.pool_id = p_pool_id
       AND d.matchweek_number <= p_matchweek AND d.settled_at IS NOT NULL
       AND d.entry_b IS NOT NULL                       -- a bye is not a duel
     CROSS JOIN LATERAL (VALUES
             (d.entry_a, d.entry_b, d.points_a > d.points_b, d.points_a < d.points_b),
             (d.entry_b, d.entry_a, d.points_b > d.points_a, d.points_b < d.points_a)) AS x(me, foe, won, lost)
      JOIN field f ON f.entry_id = x.me
     -- Level at nothing each because you did not pick is not a duel you came through.
     WHERE x.won OR x.lost
        OR EXISTS (SELECT 1 FROM my_weeks w WHERE w.entry_id = x.me AND w.n = d.matchweek_number AND w.picked > 0)
  ),
  duel_runs AS (
    SELECT u.me, u.n, u.lost, row_number() OVER (PARTITION BY u.me, u.losses, u.lost ORDER BY u.n) AS run
      FROM (SELECT d.*, count(*) FILTER (WHERE d.lost) OVER (PARTITION BY d.me ORDER BY d.n) AS losses
              FROM duels d) u
  ),
  duels_won AS (SELECT d.me, d.foe FROM duels d WHERE d.n = p_matchweek AND d.won),

  -- ================================================================ the rules
  won AS (
    -- One match. A pick, or a run of them, completed in this week.
    SELECT s.entry_id, t.trophy, s.fixture_id::text AS occasion, s.fixture_id
      FROM streaks s
     CROSS JOIN LATERAL (VALUES
             ('on_fire',     s.run = 5),
             ('inferno',     s.run = 10),
             ('ice_breaker', s.run = 1 AND s.call_before = 'miss' AND s.run_before >= 5)) AS t(trophy, got)
     WHERE s.n = p_matchweek AND s.call = 'right' AND t.got
    UNION ALL
    SELECT c.entry_id, t.trophy, c.fixture_id::text, c.fixture_id
      FROM calls c
      JOIN crowd k ON k.fixture_id = c.fixture_id
     CROSS JOIN size
     CROSS JOIN LATERAL (VALUES
             ('lone_voice', size.members >= 4  AND k.were_right = 1),
             ('dark_horse', size.members >= 12 AND k.were_right * 4 < k.picked)) AS t(trophy, got)
     WHERE c.call = 'right' AND k.members_in >= 4 AND t.got
    UNION ALL
    SELECT c.entry_id, 'big_match', c.fixture_id::text, c.fixture_id
      FROM calls c
      JOIN games g ON g.fixture_id = c.fixture_id
      JOIN league_clubs h ON h.club_id = g.home_club_id
      JOIN league_clubs a ON a.club_id = g.away_club_id
     WHERE c.n = p_matchweek AND c.call = 'right'
       -- The provider's club ids, the same every season.
       AND (LEAST(h.external_club_id, a.external_club_id), GREATEST(h.external_club_id, a.external_club_id)) IN (
             (33, 40),      -- Manchester United, Liverpool
             (529, 541),    -- Barcelona, Real Madrid
             (489, 505),    -- AC Milan, Inter
             (157, 165),    -- Bayern München, Borussia Dortmund
             (81, 85))      -- Marseille, Paris Saint Germain

    -- One matchweek.
    UNION ALL
    SELECT w.entry_id, t.trophy, p_matchweek::text, NULL::uuid
      FROM this_week w
     CROSS JOIN pool CROSS JOIN best_week b
     CROSS JOIN LATERAL (VALUES
             ('perfect_week',     w.games >= 8 AND w.were_right = w.games),
             ('one_away',         w.games >= 8 AND w.picked = w.games AND w.were_right = w.games - 1),
             ('hat_trick',        pool.has_scores AND w.exacts >= 3),
             ('matchweek_winner', w.pts > 0 AND w.pts = b.pts AND b.sharing <= 3
                                  AND EXISTS (SELECT 1 FROM four))) AS t(trophy, got)
     WHERE t.got
    UNION ALL
    SELECT now_.entry_id, 'comeback', p_matchweek::text, NULL
      FROM places now_
      JOIN places was ON was.entry_id = now_.entry_id AND was.back = 2
     CROSS JOIN size
     WHERE now_.back = 1 AND size.members >= 8 AND EXISTS (SELECT 1 FROM four)
       AND was.place - now_.place >= 3
       AND (was.place - now_.place) * 4 >= size.entries
    UNION ALL
    SELECT p.entry_id, 'long_reign', p_matchweek::text, NULL
      FROM places p
     WHERE p.rank = 1 AND p.contested AND EXISTS (SELECT 1 FROM four)
     GROUP BY p.entry_id
    HAVING count(*) FILTER (WHERE p.back <= 5) = 5
       AND count(*) FILTER (WHERE p.back = 6) = 0

    -- One calendar month.
    UNION ALL
    SELECT m.entry_id, 'stadium_regular', m.month, NULL
      FROM my_months m
     WHERE m.picked = m.games
    UNION ALL
    SELECT m.entry_id, 'manager_of_the_month', m.month, NULL
      FROM my_months m
      JOIN month_best b ON b.month = m.month
     WHERE m.pts > 0 AND m.pts = (SELECT max(x.pts) FROM my_months x WHERE x.month = m.month)

    -- The season so far. Once each.
    UNION ALL
    SELECT s.entry_id, t.trophy, 'season', NULL
      FROM season s
     CROSS JOIN pool
     CROSS JOIN LATERAL (VALUES
             ('century',         s.were_right >= 100),
             ('double_century',  s.were_right >= 200 AND pool.clubs = 20),
             ('draw_specialist', s.draws >= league_trophy_target(p_pool_id, 20)),
             ('sharpshooter',    pool.has_scores AND s.exacts >= league_trophy_target(p_pool_id, 10)),
             ('marksman',        pool.has_scores AND s.exacts >= league_trophy_target(p_pool_id, 30)),
             ('deadeye',         pool.has_scores AND s.exacts >= league_trophy_target(p_pool_id, 40)),
             ('golden_boot',     pool.has_scores AND p_matchweek = pool.last_week AND EXISTS (SELECT 1 FROM four)
                                 AND s.exacts > 0 AND s.exacts = (SELECT max(x.exacts) FROM season x))) AS t(trophy, got)
     WHERE t.got

    -- One duel, or a run of them.
    UNION ALL
    SELECT r.me, t.trophy, p_matchweek::text, NULL
      FROM duel_runs r
     CROSS JOIN LATERAL (VALUES ('unbeaten', r.run = 5), ('invincible', r.run = 10)) AS t(trophy, got)
     WHERE r.n = p_matchweek AND NOT r.lost AND t.got
    UNION ALL
    SELECT d.me, 'payback', p_matchweek::text, NULL
      FROM duels_won d
     WHERE (SELECT p.lost FROM duels p
             WHERE p.me = d.me AND p.foe = d.foe AND p.n < p_matchweek
             ORDER BY p.n DESC LIMIT 1)
    UNION ALL
    -- "So far" needs something to compare with: at least three earlier weeks they picked in.
    SELECT d.me, 'won_ugly', p_matchweek::text, NULL
      FROM duels_won d
      JOIN this_week w ON w.entry_id = d.me
      JOIN my_weeks e ON e.entry_id = d.me AND e.n < p_matchweek AND e.picked > 0
     GROUP BY d.me, w.pts
    HAVING count(*) >= 3 AND w.pts <= min(e.pts)
    UNION ALL
    -- Read from the history itself, not from `places`: the opponent may have left since.
    SELECT d.me, 'giant_slayer', p_matchweek::text, NULL
      FROM duels_won d
      JOIN league_entry_rank_history h ON h.entry_id = d.foe AND h.rank = 1
       AND h.matchweek_number = (SELECT max(p.n) FROM places p WHERE p.back = 2)
     WHERE EXISTS (SELECT 1 FROM four)
    UNION ALL
    -- Counted from the scores, not from `my_weeks`: as above, the opponent may have left since.
    SELECT d.me, 'knockout', p_matchweek::text, NULL
      FROM duels_won d
      JOIN league_match_scores s ON s.entry_id IN (d.me, d.foe) AND s.score_type <> 'miss'
      JOIN games g ON g.fixture_id = s.fixture_id AND g.n = p_matchweek
     GROUP BY d.me, d.foe
    HAVING count(*) FILTER (WHERE s.entry_id = d.me) - count(*) FILTER (WHERE s.entry_id = d.foe) >= 4
    UNION ALL
    SELECT d.me, 'clean_sweep', 'season', NULL
      FROM duels_won d
     CROSS JOIN size
     WHERE size.entries BETWEEN 6 AND 18
       AND NOT EXISTS (SELECT 1 FROM field f
                        WHERE f.entry_id <> d.me
                          AND NOT EXISTS (SELECT 1 FROM duels b WHERE b.me = d.me AND b.foe = f.entry_id AND b.won))
  )
  SELECT w.entry_id, w.trophy, w.occasion, w.fixture_id
    FROM won w
   WHERE NOT EXISTS (SELECT 1 FROM league_trophies t
                      WHERE t.entry_id = w.entry_id AND t.trophy = w.trophy AND t.occasion = w.occasion);
$fn$;

COMMENT ON FUNCTION public.league_trophies_won(uuid, integer) IS
  'The rules of the Pick''em and Showdown trophies: what one settled matchweek earns in one pool, '
  'leaving out anything already held. Writes nothing. Service role only. Migration 225.';

CREATE OR REPLACE FUNCTION public.league_award_trophies(p_limit integer DEFAULT 500)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_due      record;
  v_stuck    uuid;
  v_new      integer;
  v_weeks    integer := 0;
  v_trophies integer := 0;
  v_failed   integer := 0;
BEGIN
  -- Off only when it says so, like every other switch in this table.
  IF (SELECT setting_value FROM sync_settings WHERE setting_key = 'league_trophies_enabled') = 'false'::jsonb THEN
    RETURN jsonb_build_object('skipped', 'league_trophies_enabled=false');
  END IF;
  IF NOT pg_try_advisory_xact_lock(hashtextextended('league_award_trophies', 0)) THEN
    RETURN jsonb_build_object('skipped', 'already running');
  END IF;

  FOR v_due IN
    SELECT p.pool_id, m.matchweek_number AS n
      FROM pools p
     CROSS JOIN LATERAL (SELECT league_trophy_first_week(p.pool_id) AS n) f
      JOIN league_matchweeks m ON m.season_id = p.league_season_id
       AND m.matchweek_number >= f.n AND m.ranks_snapshot_at IS NOT NULL
     WHERE p.league_mode IN ('pickem', 'showdown') AND p.archived_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM league_trophy_weeks w
                        WHERE w.pool_id = p.pool_id AND w.matchweek_number = m.matchweek_number
                          AND w.judged_at IS NOT NULL)
     ORDER BY p.pool_id, m.matchweek_number
     LIMIT p_limit
  LOOP
    -- A pool whose week failed waits there: its later weeks are not judged ahead of it.
    CONTINUE WHEN v_due.pool_id = v_stuck;
    BEGIN
      INSERT INTO league_trophies (entry_id, pool_id, trophy, occasion, matchweek_number, fixture_id)
      SELECT w.entry_id, v_due.pool_id, w.trophy, w.occasion, v_due.n, w.fixture_id
        FROM league_trophies_won(v_due.pool_id, v_due.n) w
      ON CONFLICT DO NOTHING;
      GET DIAGNOSTICS v_new = ROW_COUNT;

      INSERT INTO league_trophy_weeks AS w (pool_id, matchweek_number, judged_at)
      VALUES (v_due.pool_id, v_due.n, now())
      ON CONFLICT (pool_id, matchweek_number)
      DO UPDATE SET judged_at = now(), attempts = w.attempts + 1, last_error = NULL;

      v_weeks := v_weeks + 1;
      v_trophies := v_trophies + v_new;
    EXCEPTION WHEN OTHERS THEN
      -- This pool's week is undone and every other pool carries on.
      INSERT INTO league_trophy_weeks AS w (pool_id, matchweek_number, last_error)
      VALUES (v_due.pool_id, v_due.n, SQLERRM)
      ON CONFLICT (pool_id, matchweek_number)
      DO UPDATE SET attempts = w.attempts + 1, last_error = EXCLUDED.last_error;
      v_stuck := v_due.pool_id;
      v_failed := v_failed + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object('weeks', v_weeks, 'trophies', v_trophies, 'failed', v_failed);
END;
$fn$;

COMMENT ON FUNCTION public.league_award_trophies(integer) IS
  'Judges every settled matchweek that has not been judged yet and keeps what it earned. Run by the '
  'league-trophies cron job. Sends nobody anything. Service role only. Migration 225.';

REVOKE ALL ON FUNCTION public.league_trophy_first_week(uuid)        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.league_trophy_target(uuid, integer)   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.league_trophies_won(uuid, integer)    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.league_award_trophies(integer)        FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.league_trophy_first_week(uuid)      TO service_role;
GRANT EXECUTE ON FUNCTION public.league_trophy_target(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.league_trophies_won(uuid, integer)  TO service_role;
GRANT EXECUTE ON FUNCTION public.league_award_trophies(integer)      TO service_role;

INSERT INTO sync_settings (setting_key, setting_value)
VALUES ('league_trophies_enabled', 'false'::jsonb)
ON CONFLICT (setting_key) DO NOTHING;

COMMIT;

-- =============================================================
-- The cron, outside the transaction like 135, 161 and 164. Pure SQL: no HTTP, no secret.
-- =============================================================
DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job j WHERE j.jobname = 'league-trophies') THEN
    PERFORM cron.unschedule('league-trophies');
  END IF;
  PERFORM cron.schedule('league-trophies', '*/5 * * * *', $job$SELECT public.league_award_trophies()$job$);
END
$cron$;

-- =============================================================
-- VERIFY — run after applying.
-- =============================================================
-- 1. Only the service role (and the owner) may run them. expect: four rows, no anon, no authenticated.
-- SELECT proname, prosecdef, proacl FROM pg_proc
--  WHERE proname IN ('league_trophy_first_week', 'league_trophy_target', 'league_trophies_won', 'league_award_trophies');
--
-- 2. It is off. expect: {"skipped": "league_trophies_enabled=false"} and no rows.
-- SELECT public.league_award_trophies();
-- SELECT (SELECT count(*) FROM league_trophies), (SELECT count(*) FROM league_trophy_weeks);
--
-- 3. Once it is on: nothing failed, and the trophies match a second, separate working-out.
-- SELECT * FROM league_trophy_weeks WHERE judged_at IS NULL;
-- npx tsx scripts/verify-league-trophies.ts
