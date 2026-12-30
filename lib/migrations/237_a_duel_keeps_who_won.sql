-- =============================================================
-- 237: A DUEL KEEPS WHO WON
-- =============================================================
-- Until now a duel stored what each side was paid, and every screen worked out who won from that:
-- 500 is a win, 250 a tie, 0 a loss. Chips break it. A drawn Double Stakes pays its caller 0, and a duel
-- whose opponent left the pool pays 250 and 0 as well, so the same two numbers can mean two things.
--
-- `league_duels.result` says it instead: 'a' or 'b' for the side that won, 'draw', or 'none' when there
-- was no opponent or one of the two had left. NULL until the duel settles.
--
--   1. The column, filled in for the duels already settled.
--   2. league_score_duels writes it as it settles one.          (last defined in 134)
--   3. The Form tab reads it.                                   (last defined in 224)
--   4. Trophies read it.                                        (last defined in 225)
--
-- Nobody's points, places or trophies change. The one change to what is shown: a duel against somebody
-- who had left is a bye on the Form tab and earns no duel trophy, which is what 134 already paid. On
-- 2026-12-30 no settled duel was one of those (0 of 131).
--
-- APPLIED 2026-12-30, 19:17 UTC. 131 settled duels: 49 a, 58 b, 18 draw, 6 none; no point or total moved.
-- Before it, md5(prosrc) of the three functions in production was, and to apply it again must be
--     league_score_duels  8d9e6212b0a4befc91c813bceca442a3   (134's code; its comments were shortened)
--     league_entry_form   58f4fb55c084e295ae26e956f74204a3   (224)
--     league_trophies_won 429afc80c7c3a0d043f2eec8cad75eb1   (225)
-- and scripts/verify-duel-results.ts must come back clean. Apply it before the website that reads the
-- column. The website that is live now does not mind it.
--
-- Tests: bash scripts/sql/showdown/run.sh 237
--
-- UNDO: put the website back to a version that does not read the column. Then, in ONE transaction:
--   ALTER TABLE public.league_duels DROP COLUMN result;
--   and the three functions from 134, 224 and 225 again.
-- ⚠ Never the functions on their own: duel_settled_result_ck would refuse every duel the old
-- league_score_duels settles, and the match that finishes the week would not score at all.
-- scripts/sql/showdown/237_undo.sql runs these steps.
-- =============================================================

BEGIN;

SET LOCAL lock_timeout = '3s';

-- ---------------------------------------------------------------- 1. the column
-- Adding it holds the table until COMMIT, so nothing can settle a duel in between.
ALTER TABLE public.league_duels
  ADD COLUMN result text CONSTRAINT duel_result_ck CHECK (result IN ('a', 'b', 'draw', 'none'));

COMMENT ON COLUMN public.league_duels.result IS
  'Who won: ''a'', ''b'', ''draw'', or ''none'' (no opponent, or one of the two had left). NULL until '
  'settled. Written by league_score_duels. Never work this out from the points. Migration 237.';

UPDATE public.league_duels
   SET result = CASE WHEN entry_b IS NULL AND points_a IN (250, 0) AND points_b IS NULL THEN 'none'
                     WHEN entry_b IS NULL                           THEN NULL
                     WHEN (points_a, points_b) = (500, 0)           THEN 'a'
                     WHEN (points_a, points_b) = (0, 500)           THEN 'b'
                     WHEN (points_a, points_b) = (250, 250)         THEN 'draw'
                     WHEN (points_a, points_b) IN ((250, 0), (0, 250), (0, 0)) THEN 'none' END
 WHERE settled_at IS NOT NULL;

DO $check$
DECLARE v_odd text;
BEGIN
  SELECT string_agg(format('%s (%s/%s)', duel_id, coalesce(points_a::text, 'null'), coalesce(points_b::text, 'null')), ', ')
    INTO v_odd
    FROM public.league_duels
   WHERE settled_at IS NOT NULL AND result IS NULL;
  IF v_odd IS NOT NULL THEN
    RAISE EXCEPTION 'these settled duels hold points that cannot have been paid: %', v_odd;
  END IF;
END
$check$;

ALTER TABLE public.league_duels
  ADD CONSTRAINT duel_settled_result_ck CHECK ((result IS NULL) = (settled_at IS NULL));

-- ---------------------------------------------------------------- 2. settling a duel
CREATE OR REPLACE FUNCTION public.league_score_duels(p_pool_id uuid, p_matchweek_number integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_mode    text;
  v_settled integer := 0;
BEGIN
  SELECT league_mode INTO v_mode FROM pools WHERE pool_id = p_pool_id;
  IF v_mode IS DISTINCT FROM 'showdown' THEN
    RETURN jsonb_build_object('skipped', 'not a showdown pool');
  END IF;

  -- The weekly accuracy number is whatever the DEPTH produced: both Results and
  -- Scores write league_match_scores.total_points, so Showdown reads one column
  -- and never learns which depth it is layered over. That is the whole reason
  -- Decision 9 calls it a layer and not a peer engine.
  WITH acc AS (
    SELECT d.duel_id,
           -- 134. Who is still in the pool. A duel names two entries and
           -- either can have walked away between the draw and the whistle.
           EXISTS (SELECT 1 FROM pool_entries pe
                    WHERE pe.entry_id = d.entry_a AND pe.retired_at IS NOT NULL) AS a_gone,
           (d.entry_b IS NOT NULL AND EXISTS (SELECT 1 FROM pool_entries pe
                    WHERE pe.entry_id = d.entry_b AND pe.retired_at IS NOT NULL)) AS b_gone,
           COALESCE((SELECT SUM(s.total_points) FROM league_match_scores s
                      WHERE s.entry_id = d.entry_a AND s.pool_id = p_pool_id
                        AND s.matchweek_number = p_matchweek_number), 0) AS a,
           CASE WHEN d.entry_b IS NULL THEN NULL ELSE
             COALESCE((SELECT SUM(s.total_points) FROM league_match_scores s
                        WHERE s.entry_id = d.entry_b AND s.pool_id = p_pool_id
                          AND s.matchweek_number = p_matchweek_number), 0)
           END AS b
      FROM league_duels d
     WHERE d.pool_id = p_pool_id
       AND d.matchweek_number = p_matchweek_number
       AND d.settled_at IS NULL
  )
  UPDATE league_duels d
     SET accuracy_a = acc.a,
         accuracy_b = acc.b,
         -- 500 / 250 / 0 — half a perfect matchweek for a win, a quarter for a
         -- tie. These are LEADERBOARD points now, not a private 3/1/0 currency:
         -- league_finalize_ranks below adds them to what your picking scored.
         --
         -- A BYE IS WORTH A TIE. No opponent, so no defeat — the same rule Last
         -- Man Standing already applies to a club whose match was never played.
         -- Zero would punish a member for a fixture that did not exist, and
         -- once joins start flipping the rotation's parity the byes stop being
         -- evenly shared. (Migration 100, unchanged in reasoning.)
         --
         -- 134. A RETIRED OPPONENT IS A BYE, NOT A WIN. The retiree filed no
         -- picks, so they scored 0 and the member left standing beat a ghost
         -- 500 — an advantage decided by an admin action rather than by
         -- football, which is exactly the uncertainty this product refuses to
         -- manufacture. 250 is the answer already given to "no opponent", and a
         -- retired opponent is no opponent.
         --
         -- The retiree themselves takes 0. They are filtered out of the totals
         -- INSERT below and off every leaderboard, so the number is bookkeeping
         -- rather than a score — but it must not be 500 either, in case a
         -- restore (Decision 15) ever brings the row back into view.
         points_a = CASE WHEN acc.a_gone THEN 0
                         WHEN acc.b IS NULL OR acc.b_gone THEN 250
                         WHEN acc.a > acc.b THEN 500
                         WHEN acc.a = acc.b THEN 250
                         ELSE 0 END,
         points_b = CASE WHEN acc.b IS NULL THEN NULL
                         WHEN acc.b_gone THEN 0
                         WHEN acc.a_gone THEN 250
                         WHEN acc.b > acc.a THEN 500
                         WHEN acc.a = acc.b THEN 250
                         ELSE 0 END,
         -- 237. Who won, said once, here. Nothing else may work it out from the points.
         result = CASE WHEN acc.b IS NULL OR acc.a_gone OR acc.b_gone THEN 'none'
                       WHEN acc.a > acc.b THEN 'a'
                       WHEN acc.a = acc.b THEN 'draw'
                       ELSE 'b' END,
         settled_at = now()
    FROM acc
   WHERE d.duel_id = acc.duel_id;
  GET DIAGNOSTICS v_settled = ROW_COUNT;

  -- INSERT, not UPDATE: an entry that has never picked has no totals row yet,
  -- and updating nothing would drop them off the leaderboard entirely. They are
  -- still in the pool, so they appear on 0 — the same call decision 11 makes for
  -- a late joiner in Table mode.
  --
  -- Recomputed from the duels, never incremented: a corrected fixture has to be
  -- able to take duel points back, exactly as the fixture engine does.
  INSERT INTO league_entry_totals (entry_id, pool_id, duel_points, updated_at)
  SELECT pe.entry_id, p_pool_id,
         COALESCE((
           SELECT SUM(CASE WHEN d.entry_a = pe.entry_id THEN d.points_a ELSE d.points_b END)
             FROM league_duels d
            WHERE d.pool_id = p_pool_id
              AND d.settled_at IS NOT NULL
              AND (d.entry_a = pe.entry_id OR d.entry_b = pe.entry_id)
         ), 0),
         now()
    FROM pool_entries pe
    JOIN pool_members pm ON pe.member_id = pm.member_id
   WHERE pm.pool_id = p_pool_id
     AND pe.retired_at IS NULL
  ON CONFLICT (entry_id) DO UPDATE
    SET duel_points = EXCLUDED.duel_points,
        updated_at  = now();

  PERFORM league_finalize_ranks(p_pool_id);

  RETURN jsonb_build_object('settled', v_settled, 'matchweek', p_matchweek_number);
END;
$fn$;

-- ---------------------------------------------------------------- 3. the Form tab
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
    SELECT d.matchweek_number AS n, d.settled_at IS NOT NULL AS settled, d.result,
           CASE WHEN d.entry_a = p_entry_id THEN 'a' ELSE 'b' END AS side,
           -- 237. Nobody, too, when the opponent had left: 'none' is a bye.
           CASE WHEN d.result = 'none'      THEN NULL
                WHEN d.entry_a = p_entry_id THEN d.entry_b    ELSE d.entry_a    END AS foe,
           CASE WHEN d.entry_a = p_entry_id THEN d.accuracy_a ELSE d.accuracy_b END AS my_score,
           CASE WHEN d.entry_a = p_entry_id THEN d.accuracy_b ELSE d.accuracy_a END AS foe_score
      FROM league_duels d
     WHERE d.pool_id = p_pool_id AND p_entry_id IN (d.entry_a, d.entry_b)
  ),
  duel_json AS (
    SELECT d.n,
           jsonb_build_object(
             -- ⚠ Read from the stored result, never from the points (237).
             'result', CASE WHEN d.foe IS NULL THEN 'bye'
                            WHEN NOT d.settled THEN 'live'
                            WHEN d.result = d.side THEN 'won'
                            WHEN d.result = 'draw' THEN 'tied'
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

-- ---------------------------------------------------------------- 4. trophies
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
       AND d.result <> 'none'                          -- a bye is not a duel, nor is an opponent who left (237)
     CROSS JOIN LATERAL (VALUES
             (d.entry_a, d.entry_b, d.result = 'a', d.result = 'b'),
             (d.entry_b, d.entry_a, d.result = 'b', d.result = 'a')) AS x(me, foe, won, lost)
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

COMMIT;

-- =============================================================
-- VERIFY — run after applying.
-- =============================================================
-- 1. Every settled duel has a result and no other does. expect: 0.
-- SELECT count(*) FROM league_duels WHERE (result IS NULL) <> (settled_at IS NULL);
--
-- 2. Still only the service role (and the owner). expect: three rows, no anon, no authenticated.
-- SELECT proname, prosecdef, proacl FROM pg_proc
--  WHERE proname IN ('league_score_duels', 'league_entry_form', 'league_trophies_won');
--
-- 3. npx tsx scripts/verify-duel-results.ts   expect: the same answer as before 237.
