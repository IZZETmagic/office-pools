-- =============================================================
-- 224 — A MEMBER'S SEASON ON ONE PAGE
-- =============================================================
-- The numbers behind the league Form tab (Pick'em and Showdown). Two new read-only functions:
--
--   league_entry_form(pool, entry)             the whole tab, one row per matchweek
--   league_entry_form_week(pool, entry, week)  one opened week: each match and how the pool split on it
--
-- ⚠ ADDITIVE ONLY. No table, column, policy or existing function is touched.
-- ⚠ APPLY BEFORE DEPLOYING THE ROUTE THAT NAMES THEM (/api/pools/[pool_id]/entries/[entry_id]/form).
--
-- ⭐ NOTHING HERE SCORES OR RANKS. Points come from `league_match_scores`, ranks from the history that
-- 149 captures when a week settles, duels from `league_duels`, totals from `league_entry_totals`, and
-- the pool's middle score from `league_matchweek_series`, which the Duel tab's own chart already draws.
-- The website and the app read the same answer, so they cannot disagree with each other or the board.
--
-- ⚠⚠ THESE FUNCTIONS DO NOT ASK WHO IS CALLING. The route does: it only passes an entry that belongs to
-- the person signed in. So nobody but the service role may run them, and they are SECURITY INVOKER, so a
-- mistaken grant still meets the tables' own row security instead of walking past it.
--
-- ⚠⚠ ONLY LOCKED WEEKS. `lock_at <= now()` is the seal on everybody's picks, and both functions apply it.
-- A Showdown draw needs no second gate: every rule in `league_duel_reveals_at` opens it before the lock.
--
-- What a square can be, beyond the four `score_type`s:
--   no_pick   the member filed nothing for a match that could still be scored. Not a miss.
--   pending   a pick is in, and the match has no score row yet (still to kick off, or a tick behind).
-- A called-off match (187 gives its points back) has no square at all, and a settled week shows only
-- what was played: a postponed match moves to the week it is played in.
-- =============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.league_entry_form(p_pool_id uuid, p_entry_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $fn$
  WITH pool AS (
    SELECT p.league_season_id AS season_id, p.league_mode AS mode, p.league_start_matchweek AS start_mw,
           -- ⚠ NULL depth is a Scores pool (064), so test for 'results', never for 'scores'.
           CASE WHEN p.league_depth = 'results' THEN 'results' ELSE 'scores' END AS depth
      FROM pools p
     WHERE p.pool_id = p_pool_id
       AND p.league_mode IN ('pickem', 'showdown')
       AND p.league_season_id IS NOT NULL
  ),
  me AS (
    SELECT pe.created_at, pe.member_id IS NOT NULL AND pe.retired_at IS NULL AS playing
      FROM pool_entries pe
     WHERE pe.entry_id = p_entry_id AND pe.pool_id = p_pool_id
  ),
  -- Everybody the member is ranked against: the same test as league_finalize_ranks (057).
  field AS (
    SELECT pe.entry_id
      FROM pool_entries pe
     WHERE pe.pool_id = p_pool_id AND pe.member_id IS NOT NULL AND pe.retired_at IS NULL
  ),
  size AS (SELECT count(*)::int AS n FROM field),
  -- The first week that is theirs: the first to lock after they joined, and not before the pool's own
  -- start. A week they did score in always counts, however they came by it.
  first_week AS (
    SELECT LEAST(
             (SELECT min(s.matchweek_number) FROM league_match_scores s WHERE s.entry_id = p_entry_id),
             GREATEST(
               COALESCE(pool.start_mw, 1),
               COALESCE((SELECT m.matchweek_number
                           FROM league_matchweeks m
                          WHERE m.season_id = pool.season_id AND m.lock_at > me.created_at
                          ORDER BY m.lock_at, m.matchweek_number
                          LIMIT 1), 2147483647))) AS n
      FROM pool CROSS JOIN me
  ),
  weeks AS (
    SELECT m.matchweek_id, m.matchweek_number AS n, m.ranks_snapshot_at IS NOT NULL AS settled
      FROM pool
      JOIN league_matchweeks m ON m.season_id = pool.season_id
     CROSS JOIN first_week f
     WHERE m.lock_at <= now()
       AND m.matchweek_number >= f.n
       AND EXISTS (SELECT 1 FROM league_fixtures x
                    WHERE x.matchweek_id = m.matchweek_id AND x.status IN ('live', 'completed'))
  ),
  games AS (
    SELECT w.n, f.fixture_id, f.fixture_number, f.kickoff_at, f.is_completed
      FROM weeks w
      JOIN league_fixtures f ON f.matchweek_id = w.matchweek_id
     WHERE f.status <> 'cancelled' AND (f.is_completed OR NOT w.settled)
  ),
  mine AS (
    SELECT g.n, g.fixture_id, g.fixture_number, g.kickoff_at, g.is_completed,
           CASE WHEN s.entry_id IS NOT NULL THEN s.score_type
                WHEN p.entry_id IS NOT NULL THEN 'pending'
                ELSE 'no_pick' END AS result,
           COALESCE(p.predicted_outcome,
                    CASE sign(p.predicted_home_score - p.predicted_away_score)
                      WHEN 1 THEN 'home' WHEN -1 THEN 'away' WHEN 0 THEN 'draw' END) AS side
      FROM games g
      LEFT JOIN league_predictions  p ON p.entry_id = p_entry_id AND p.fixture_id = g.fixture_id
      LEFT JOIN league_match_scores s ON s.entry_id = p_entry_id AND s.fixture_id = g.fixture_id
  ),
  rows_by_week AS (
    SELECT m.n,
           count(*) FILTER (WHERE m.result <> 'no_pick') AS picked,
           bool_or(NOT m.is_completed) AS unfinished,
           jsonb_agg(jsonb_build_object('fixture', m.fixture_number, 'result', m.result, 'side', m.side)
                     ORDER BY m.kickoff_at, m.fixture_number) AS squares
      FROM mine m
     GROUP BY m.n
  ),
  my_points AS (
    SELECT s.matchweek_number AS n, sum(s.total_points)::int AS pts
      FROM league_match_scores s
     WHERE s.entry_id = p_entry_id
     GROUP BY s.matchweek_number
  ),
  scored AS (
    SELECT s.entry_id, s.fixture_id, s.matchweek_number AS n, s.total_points,
           COALESCE(s.predicted_outcome,
                    CASE sign(s.predicted_home_score - s.predicted_away_score)
                      WHEN 1 THEN 'home' WHEN -1 THEN 'away' WHEN 0 THEN 'draw' END) AS side
      FROM league_match_scores s
      JOIN field f ON f.entry_id = s.entry_id
     WHERE s.pool_id = p_pool_id
  ),
  everyones_points AS (
    SELECT n, entry_id, sum(total_points)::int AS pts FROM scored GROUP BY n, entry_id
  ),
  duels AS (
    SELECT d.matchweek_number AS n, d.settled_at IS NOT NULL AS settled,
           CASE WHEN d.entry_a = p_entry_id THEN d.entry_b    ELSE d.entry_a    END AS foe,
           CASE WHEN d.entry_a = p_entry_id THEN d.points_a   ELSE d.points_b   END AS my_award,
           CASE WHEN d.entry_a = p_entry_id THEN d.points_b   ELSE d.points_a   END AS foe_award,
           CASE WHEN d.entry_a = p_entry_id THEN d.accuracy_a ELSE d.accuracy_b END AS my_score,
           CASE WHEN d.entry_a = p_entry_id THEN d.accuracy_b ELSE d.accuracy_a END AS foe_score
      FROM league_duels d
     WHERE d.pool_id = p_pool_id AND p_entry_id IN (d.entry_a, d.entry_b)
  ),
  duel_json AS (
    SELECT d.n,
           jsonb_build_object(
             -- ⚠ A bye is a missing opponent, never a points value: a bye and a tie both pay 250 (121).
             'result', CASE WHEN d.foe IS NULL THEN 'bye'
                            WHEN NOT d.settled THEN 'live'
                            WHEN d.my_award > d.foe_award THEN 'won'
                            WHEN d.my_award = d.foe_award THEN 'tied'
                            ELSE 'lost' END,
             -- The name the Duel tab uses: the entry's own, then the person's username.
             'opponent', (SELECT COALESCE(NULLIF(pe.entry_name, ''), u.username, 'Entry')
                            FROM pool_entries pe LEFT JOIN users u ON u.user_id = pe.user_id
                           WHERE pe.entry_id = d.foe),
             'yours', CASE WHEN d.settled THEN d.my_score
                           ELSE COALESCE((SELECT x.pts FROM my_points x WHERE x.n = d.n), 0) END,
             'theirs', CASE WHEN d.foe IS NULL THEN NULL
                            WHEN d.settled THEN d.foe_score
                            ELSE COALESCE((SELECT sum(s.total_points)::int FROM league_match_scores s
                                            WHERE s.entry_id = d.foe AND s.matchweek_number = d.n), 0) END
           ) AS duel
      FROM duels d
  ),
  week_json AS (
    SELECT w.n,
           jsonb_build_object(
             'matchweek', w.n,
             'live', NOT w.settled AND r.unfinished,
             'points', COALESCE(mp.pts, 0),
             'poolPoints', COALESCE(series.median_points, 0),
             -- Ties share a place. No place for a week they sat out, or in a pool of one.
             'finish', CASE WHEN r.picked > 0 AND size.n > 1 AND me.playing
                            THEN 1 + (SELECT count(*) FROM everyones_points e
                                       WHERE e.n = w.n AND e.pts > COALESCE(mp.pts, 0)) END,
             'rank', h.rank,
             'duel', CASE WHEN pool.mode = 'showdown' THEN dj.duel END,
             'squares', r.squares) AS week
      FROM weeks w
     CROSS JOIN pool CROSS JOIN me CROSS JOIN size
      JOIN rows_by_week r ON r.n = w.n
      LEFT JOIN my_points mp ON mp.n = w.n
      LEFT JOIN league_matchweek_series(p_pool_id, p_entry_id) series ON series.matchweek_number = w.n
      LEFT JOIN league_entry_rank_history h ON h.entry_id = p_entry_id AND h.matchweek_number = w.n
      LEFT JOIN duel_json dj ON dj.n = w.n
  ),
  -- How the pool called each match, and the size of its most popular call.
  calls AS (
    SELECT s.fixture_id, s.side, count(*) AS n,
           sum(count(*)) OVER (PARTITION BY s.fixture_id) AS total,
           max(count(*)) OVER (PARTITION BY s.fixture_id) AS top
      FROM scored s
     GROUP BY s.fixture_id, s.side
  ),
  -- Finished matches the member picked, with at least two others on them. Level at the top counts as
  -- agreeing: their pick is one of the pool's most popular.
  against_pool AS (
    SELECT m.result <> 'miss' AS was_right,
           COALESCE((SELECT c.n = c.top FROM calls c WHERE c.fixture_id = m.fixture_id AND c.side = m.side), false) AS agreed
      FROM mine m
     WHERE m.is_completed
       AND m.result NOT IN ('no_pick', 'pending')
       AND EXISTS (SELECT 1 FROM calls c WHERE c.fixture_id = m.fixture_id AND c.total >= 3)
  )
  SELECT jsonb_build_object(
    'mode', pool.mode,
    'depth', pool.depth,
    'field', size.n,
    'rank', t.final_rank,
    'totalWeeks', (SELECT count(*) FROM league_matchweeks m, first_week f
                    WHERE m.season_id = pool.season_id AND m.matchweek_number >= f.n),
    'season', jsonb_build_object(
      'total', COALESCE(t.total_points + t.duel_points, 0),
      'picks', COALESCE(t.total_points, 0),
      'duels', COALESCE(t.duel_points, 0)),
    'weeks', COALESCE((SELECT jsonb_agg(wj.week ORDER BY wj.n) FROM week_json wj), '[]'::jsonb),
    -- Four members, the floor for anything that compares you with the pool (Ryan, 2026-12-25).
    'crowd', CASE WHEN size.n >= 4 THEN (
      SELECT jsonb_build_object(
               'agreed',       count(*) FILTER (WHERE a.agreed),
               'agreedRight',  count(*) FILTER (WHERE a.agreed AND a.was_right),
               'against',      count(*) FILTER (WHERE NOT a.agreed),
               'againstRight', count(*) FILTER (WHERE NOT a.agreed AND a.was_right))
        FROM against_pool a
      HAVING count(*) > 0) END)
    FROM pool CROSS JOIN me CROSS JOIN size
    LEFT JOIN league_entry_totals t ON t.entry_id = p_entry_id;
$fn$;

COMMENT ON FUNCTION public.league_entry_form(uuid, uuid) IS
  'The league Form tab for one entry (Pick''em and Showdown), as one object: totals, a row per locked '
  'matchweek with a square per match, and how often they side with the pool. Reads what is stored; '
  'scores and ranks nothing. NULL when the entry is not in the pool or the game has no Form tab. Does '
  'not check who is asking, so service role only. Migration 224.';

CREATE OR REPLACE FUNCTION public.league_entry_form_week(p_pool_id uuid, p_entry_id uuid, p_matchweek integer)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $fn$
  WITH week AS (
    SELECT m.matchweek_id, m.ranks_snapshot_at IS NOT NULL AS settled
      FROM pools p
      JOIN league_matchweeks m ON m.season_id = p.league_season_id AND m.matchweek_number = p_matchweek
     WHERE p.pool_id = p_pool_id
       AND p.league_mode IN ('pickem', 'showdown')
       AND m.lock_at <= now()   -- ⚠⚠ the seal
       AND EXISTS (SELECT 1 FROM pool_entries pe WHERE pe.entry_id = p_entry_id AND pe.pool_id = p_pool_id)
  ),
  games AS (
    SELECT f.*
      FROM week w
      JOIN league_fixtures f ON f.matchweek_id = w.matchweek_id
     WHERE f.status <> 'cancelled' AND (f.is_completed OR NOT w.settled)
  ),
  votes AS (
    SELECT lp.fixture_id,
           COALESCE(lp.predicted_outcome,
                    CASE sign(lp.predicted_home_score - lp.predicted_away_score)
                      WHEN 1 THEN 'home' WHEN -1 THEN 'away' WHEN 0 THEN 'draw' END) AS side
      FROM league_predictions lp
      JOIN pool_entries pe ON pe.entry_id = lp.entry_id
       AND pe.pool_id = p_pool_id AND pe.member_id IS NOT NULL AND pe.retired_at IS NULL
     WHERE lp.fixture_id IN (SELECT g.fixture_id FROM games g)
  ),
  split AS (
    SELECT v.fixture_id,
           jsonb_build_object(
             'home', count(*) FILTER (WHERE v.side = 'home'),
             'draw', count(*) FILTER (WHERE v.side = 'draw'),
             'away', count(*) FILTER (WHERE v.side = 'away')) AS pool
      FROM votes v
     GROUP BY v.fixture_id
  )
  SELECT CASE WHEN EXISTS (SELECT 1 FROM week) THEN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
             'fixture', g.fixture_number,
             'home', jsonb_build_object('name', h.name, 'crestUrl', h.crest_url),
             'away', jsonb_build_object('name', a.name, 'crestUrl', a.crest_url),
             'homeScore', CASE WHEN g.status IN ('live', 'completed') THEN g.home_goals END,
             'awayScore', CASE WHEN g.status IN ('live', 'completed') THEN g.away_goals END,
             'result', CASE WHEN s.entry_id IS NOT NULL THEN s.score_type
                            WHEN p.entry_id IS NOT NULL THEN 'pending'
                            ELSE 'no_pick' END,
             'points', COALESCE(s.total_points, 0),
             'pick', CASE WHEN p.entry_id IS NOT NULL THEN jsonb_build_object(
                       'side', COALESCE(p.predicted_outcome,
                                        CASE sign(p.predicted_home_score - p.predicted_away_score)
                                          WHEN 1 THEN 'home' WHEN -1 THEN 'away' WHEN 0 THEN 'draw' END),
                       'score', p.predicted_home_score || '–' || p.predicted_away_score) END,
             'pool', COALESCE(x.pool, '{"home": 0, "draw": 0, "away": 0}'::jsonb))
             ORDER BY g.kickoff_at, g.fixture_number)
      FROM games g
      JOIN league_clubs h ON h.club_id = g.home_club_id
      JOIN league_clubs a ON a.club_id = g.away_club_id
      LEFT JOIN league_predictions  p ON p.entry_id = p_entry_id AND p.fixture_id = g.fixture_id
      LEFT JOIN league_match_scores s ON s.entry_id = p_entry_id AND s.fixture_id = g.fixture_id
      LEFT JOIN split x ON x.fixture_id = g.fixture_id), '[]'::jsonb) END;
$fn$;

COMMENT ON FUNCTION public.league_entry_form_week(uuid, uuid, integer) IS
  'One opened week of the league Form tab: each match, this entry''s pick, and how many in the pool '
  'called it home, draw or away. NULL until the week locks. Does not check who is asking, so service '
  'role only. Migration 224.';

REVOKE ALL ON FUNCTION public.league_entry_form(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.league_entry_form_week(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.league_entry_form(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.league_entry_form_week(uuid, uuid, integer) TO service_role;

COMMIT;

-- =============================================================
-- VERIFY — run after applying.
-- =============================================================
-- 1. Only the service role (and the owner) may run them. expect: two rows, no anon, no authenticated.
-- SELECT proname, prosecdef, proacl FROM pg_proc WHERE proname IN ('league_entry_form', 'league_entry_form_week');
--
-- 2. Every member's weeks add up to their match points. expect: zero rows.
-- SELECT e.entry_id, t.match_points, sum((w->>'points')::int)
--   FROM pool_entries e JOIN pools p ON p.pool_id = e.pool_id AND p.league_mode IN ('pickem', 'showdown')
--   JOIN league_entry_totals t ON t.entry_id = e.entry_id
--  CROSS JOIN LATERAL jsonb_array_elements(league_entry_form(e.pool_id, e.entry_id)->'weeks') w
--  GROUP BY 1, 2 HAVING t.match_points <> sum((w->>'points')::int);
