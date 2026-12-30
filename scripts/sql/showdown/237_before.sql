-- A Showdown pool part-way through a season, as it stands before 237.
--
-- Entries: ann, bob, cat, dan, eve and fay play. lee and max have left.
-- Matchweeks 1 and 2 are settled. 3 and 4 have been played but not settled. 5 is in play.
\o /dev/null

CREATE FUNCTION t.id(name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT md5(name)::uuid $$;

INSERT INTO league_seasons VALUES (t.id('season'), 20, 38);
INSERT INTO league_clubs (club_id, season_id, name, external_club_id)
SELECT t.id('club' || c), t.id('season'), 'Club ' || c, 9000 + c FROM generate_series(1, 4) c;
INSERT INTO league_matchweeks (matchweek_id, season_id, matchweek_number, first_kickoff_at, lock_at, ranks_snapshot_at)
SELECT t.id('mw' || n), t.id('season'), n, k, k - interval '1 hour', CASE WHEN n <= 4 THEN k + interval '3 days' END
  FROM generate_series(1, 5) n, LATERAL (SELECT now() - interval '2 hours' - (5 - n) * interval '7 days') x(k);
INSERT INTO league_fixtures (fixture_id, season_id, matchweek_id, fixture_number, home_club_id, away_club_id,
                             kickoff_at, home_goals, away_goals, status, is_completed)
SELECT t.id('game' || n || g), t.id('season'), t.id('mw' || n), n * 10 + g, t.id('club' || (g * 2 - 1)), t.id('club' || (g * 2)),
       now() - interval '2 hours' - (5 - n) * interval '7 days', 1, 0,
       CASE WHEN n < 5 THEN 'completed' ELSE 'live' END, n < 5
  FROM generate_series(1, 5) n, generate_series(1, 2) g;

INSERT INTO pools (pool_id, created_at, league_season_id, league_depth, league_mode, league_start_matchweek)
VALUES (t.id('pool'), now() - interval '60 days', t.id('season'), 'results', 'showdown', 1);
INSERT INTO users (user_id, username) SELECT t.id('user ' || w), w
  FROM unnest(ARRAY['ann','bob','cat','dan','eve','fay','lee','max']) w;
INSERT INTO pool_members SELECT t.id('member ' || username), t.id('pool'), user_id FROM users;
INSERT INTO pool_entries (entry_id, member_id, entry_name, created_at, pool_id, user_id, retired_at)
SELECT t.id(username), t.id('member ' || username), username, now() - interval '50 days', t.id('pool'), user_id,
       CASE WHEN username IN ('lee', 'max') THEN now() - interval '20 days' END
  FROM users;

-- What each of them scored: how many of the week's two matches they got right, 100 each.
INSERT INTO league_match_scores (entry_id, fixture_id, pool_id, matchweek_number, score_type, total_points, predicted_outcome)
SELECT t.id(s.who), t.id('game' || s.n || g), t.id('pool'), s.n,
       CASE WHEN g <= s.hits THEN 'winner' ELSE 'miss' END,
       CASE WHEN g <= s.hits THEN 100 ELSE 0 END,
       CASE WHEN g <= s.hits THEN 'home' ELSE 'away' END
  FROM (VALUES ('ann', 1, 0), ('bob', 1, 2), ('cat', 1, 0), ('eve', 1, 1), ('fay', 1, 0), ('lee', 1, 1), ('max', 1, 1),
               ('ann', 2, 1), ('bob', 2, 1), ('cat', 2, 1), ('dan', 2, 1), ('eve', 2, 1), ('fay', 2, 1),
               ('ann', 3, 2), ('bob', 3, 1), ('cat', 3, 1), ('dan', 3, 1), ('eve', 3, 1), ('fay', 3, 1),
               ('ann', 4, 0), ('bob', 4, 2), ('fay', 4, 1)) AS s(who, n, hits),
       generate_series(1, 2) g;

INSERT INTO league_duels (pool_id, matchweek_number, entry_a, entry_b, accuracy_a, accuracy_b, points_a, points_b, settled_at, drawn_at)
SELECT t.id('pool'), n, t.id(a), t.id(b), acc_a, acc_b, pts_a, pts_b, CASE WHEN n <= 2 THEN now() - interval '10 days' END, now() - interval '40 days'
  FROM (VALUES
    -- Settled before 237.
    (1, 'bob', 'ann', 200, 0,    500, 0),
    (1, 'eve', NULL,  100, NULL, 250, NULL),
    (1, 'lee', 'fay', 100, 0,    500, 0),       -- lee was still here
    (1, 'max', 'cat', 100, 0,    500, 0),       -- and so was max
    (2, 'ann', 'dan', 100, 100,  250, 250),
    (2, 'eve', 'lee', 100, 0,    250, 0),       -- lee had left
    (2, 'max', 'cat', 0,   100,  0,   250),     -- max had left
    -- Played, not settled.
    (3, 'ann', 'bob', NULL, NULL, NULL, NULL),  -- a scored more
    (3, 'cat', 'dan', NULL, NULL, NULL, NULL),  -- level
    (3, 'eve', NULL,  NULL, NULL, NULL, NULL),  -- a bye
    (3, 'fay', 'lee', NULL, NULL, NULL, NULL),  -- b has left
    (4, 'ann', 'bob', NULL, NULL, NULL, NULL),  -- b scored more
    (4, 'max', 'fay', NULL, NULL, NULL, NULL),  -- a has left
    (4, 'cat', 'dan', NULL, NULL, NULL, NULL),  -- neither picked
    (4, 'lee', 'eve', NULL, NULL, NULL, NULL),
    -- In play.
    (5, 'ann', 'cat', NULL, NULL, NULL, NULL),
    (5, 'bob', NULL,  NULL, NULL, NULL, NULL)
  ) AS d(n, a, b, acc_a, acc_b, pts_a, pts_b);

CREATE TABLE t.duels_before AS SELECT * FROM league_duels;

-- 237 must refuse to guess. Give it a pair no duel can have paid, then take it away again.
UPDATE league_duels SET points_b = 100 WHERE matchweek_number = 1 AND entry_a = t.id('bob');
\set refused `[ -n "$MIGRATION" ] && "$PSQL" -qX -v ON_ERROR_STOP=1 -f "$MIGRATION" 2>&1 | grep -c "cannot have been paid"`
CREATE TABLE t.refused AS SELECT :'refused'::text AS times;
UPDATE league_duels SET points_b = 0 WHERE matchweek_number = 1 AND entry_a = t.id('bob');
\o
