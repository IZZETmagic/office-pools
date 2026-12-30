-- 238: the three chips. Runs on top of 237 and its rows.
\o /dev/null

-- ---------------------------------------------------------------- without chips, nothing moves
CREATE TABLE t.settled_by_237 AS SELECT * FROM league_duels WHERE settled_at IS NOT NULL AND matchweek_number IN (3, 4);
UPDATE league_duels SET accuracy_a = NULL, accuracy_b = NULL, points_a = NULL, points_b = NULL, result = NULL, settled_at = NULL
 WHERE matchweek_number IN (3, 4);
SELECT league_score_duels(t.id('pool'), 3);
SELECT league_score_duels(t.id('pool'), 4);
SELECT t.eq('without chips every duel settles as it did', count(*)::text, '0')
  FROM league_duels d JOIN t.settled_by_237 b USING (duel_id)
 WHERE to_jsonb(d) - 'settled_at' <> to_jsonb(b) - 'settled_at';
SELECT t.eq('and there were some', (count(*) > 5)::text, 'true') FROM t.settled_by_237;

-- ---------------------------------------------------------------- the season these pools play
INSERT INTO league_seasons VALUES (t.id('s2'), 20, 38), (t.id('s34'), 18, 34);
SELECT t.eq('halves of ' || n, string_agg(league_season_half(t.id(s), w)::text, ' ' ORDER BY w), want)
  FROM (VALUES ('38', 's2', 1, '1 1 2 2'), ('34', 's34', 1, '1 1 2 2')) v(n, s, x, want),
       LATERAL (SELECT unnest(CASE n WHEN '38' THEN ARRAY[1, 19, 20, 38] ELSE ARRAY[1, 17, 18, 34] END) AS w) g GROUP BY n, want;

INSERT INTO league_matchweeks (matchweek_id, season_id, matchweek_number, first_kickoff_at, lock_at, ranks_snapshot_at)
SELECT t.id('s2mw' || n), t.id('s2'), n, k, k - interval '1 hour', CASE WHEN n < 19 THEN k + interval '1 day' END
  FROM (VALUES (10, -70), (11, -63), (12, -56), (19, -1), (20, 2), (21, 9), (22, 16), (25, 40)) v(n, days),
       LATERAL (SELECT now() + days * interval '1 day') x(k);
INSERT INTO league_fixtures (fixture_id, season_id, matchweek_id, fixture_number, home_club_id, away_club_id, kickoff_at,
                             home_goals, away_goals, status, is_completed)
SELECT t.id('s2game' || m.matchweek_number || g), t.id('s2'), m.matchweek_id, m.matchweek_number * 10 + g, t.id('club1'), t.id('club2'),
       m.first_kickoff_at, CASE WHEN m.matchweek_number < 19 THEN 1 END, CASE WHEN m.matchweek_number < 19 THEN 0 END,
       CASE WHEN m.matchweek_number < 19 THEN 'completed' ELSE 'scheduled' END, m.matchweek_number < 19
  FROM league_matchweeks m, generate_series(1, 7) g WHERE m.season_id = t.id('s2');
-- Matches 1 to 5 are played for points. 6 will be moved to another week, 7 will never get a result.

-- ---------------------------------------------------------------- tools
CREATE FUNCTION t.pool(k text, members int DEFAULT 6, depth text DEFAULT 'results', starts int DEFAULT 1) RETURNS void LANGUAGE plpgsql AS $$
DECLARE w text;
BEGIN
  INSERT INTO pools (pool_id, created_at, league_season_id, league_depth, league_mode, league_start_matchweek, league_chips_from)
  VALUES (t.id(k), now() - interval '90 days', t.id('s2'), depth, 'showdown', 1, starts);
  FOREACH w IN ARRAY (ARRAY['a','b','1','2','3','4'])[1:members] LOOP
    INSERT INTO users (user_id, auth_user_id, username) VALUES (t.id('user ' || k || '/' || w), t.id('auth ' || k || '/' || w), k || '/' || w);
    INSERT INTO pool_members VALUES (t.id('member ' || k || '/' || w), t.id(k), t.id('user ' || k || '/' || w));
    INSERT INTO pool_entries (entry_id, member_id, entry_name, created_at, pool_id, user_id)
    VALUES (t.id(k || '/' || w), t.id('member ' || k || '/' || w), w, now() - interval '90 days', t.id(k), t.id('user ' || k || '/' || w));
  END LOOP;
END $$;
CREATE FUNCTION t.meet(k text, n int DEFAULT 20, b text DEFAULT 'b', drawn boolean DEFAULT true) RETURNS void LANGUAGE sql AS $$
  INSERT INTO league_duels (duel_id, pool_id, matchweek_number, entry_a, entry_b, drawn_at)
  VALUES (t.id(k || '#' || n), t.id(k), n, t.id(k || '/a'), t.id(k || '/' || b), CASE WHEN drawn THEN now() - interval '1 hour' END) $$;
CREATE FUNCTION t.play(k text, who text, c text, game int DEFAULT NULL, n int DEFAULT 20, as_user text DEFAULT NULL) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN r->>'ok' = 'true' THEN 'ok' ELSE r->>'reason' END
    FROM league_play_duel_chip(t.id(k || '#' || n), t.id(k || '/' || who), t.id('user ' || k || '/' || coalesce(as_user, who)), c, game) r $$;
CREATE FUNCTION t.pick(k text, who text, pts int[], n int DEFAULT 20) RETURNS void LANGUAGE sql AS $$
  INSERT INTO league_predictions (entry_id, fixture_id, predicted_outcome)
  SELECT t.id(k || '/' || who), t.id('s2game' || n || g), 'home' FROM generate_subscripts(pts, 1) g WHERE pts[g] IS NOT NULL $$;
CREATE FUNCTION t.earn(k text, who text, pts int[], n int DEFAULT 20) RETURNS void LANGUAGE sql AS $$
  INSERT INTO league_match_scores (entry_id, fixture_id, pool_id, matchweek_number, score_type, total_points, predicted_outcome)
  SELECT t.id(k || '/' || who), t.id('s2game' || n || g), t.id(k), n, CASE WHEN pts[g] > 0 THEN 'winner' ELSE 'miss' END, pts[g], 'home'
    FROM generate_subscripts(pts, 1) g WHERE pts[g] IS NOT NULL $$;
CREATE FUNCTION t.chips(k text, n int DEFAULT 20) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(concat_ws(':', e.entry_name, c.chip, c.returned_reason, c.effect::text,
                              (SELECT x.entry_name FROM pool_entries x WHERE x.entry_id = c.effect_entry)), ' ' ORDER BY e.entry_name, c.played_at)
    FROM league_duel_chips c JOIN pool_entries e USING (entry_id) WHERE c.duel_id = t.id(k || '#' || n) $$;
CREATE FUNCTION t.live(k text, n int DEFAULT 20) RETURNS text LANGUAGE sql AS $$
  SELECT score_a || '-' || coalesce(score_b::text, 'null') FROM league_duel_scores(t.id(k), n) WHERE duel_id = t.id(k || '#' || n) $$;
CREATE FUNCTION t.paid(k text, n int DEFAULT 20) RETURNS text LANGUAGE sql AS $$
  SELECT format('%s-%s pays %s/%s, %s', accuracy_a, accuracy_b, points_a, points_b, result) FROM league_duels WHERE duel_id = t.id(k || '#' || n) $$;

-- ---------------------------------------------------------------- what each chip does to a duel
CREATE TABLE t.cases (k text PRIMARY KEY, a_chip text, a_game int, b_chip text, b_game int, a int[], b int[], paid text, chips text, depth text DEFAULT 'results');
INSERT INTO t.cases (k, a_chip, a_game, b_chip, b_game, a, b, paid, chips) VALUES
  ('no chips',              NULL, NULL, NULL, NULL,          '{100,100,100,0,0}', '{100,100,0,0,0}', '300-200 pays 500/0, a', NULL),
  ('stakes, won',           'stakes', NULL, NULL, NULL,      '{100,100,100,0,0}', '{100,100,0,0,0}', '300-200 pays 1000/0, a', 'a:stakes:1000'),
  ('stakes, drawn',         'stakes', NULL, NULL, NULL,      '{100,100,100,0,0}', '{0,0,100,100,100}', '300-300 pays 0/250, draw', 'a:stakes:0'),
  ('stakes, lost',          'stakes', NULL, NULL, NULL,      '{100,100,0,0,0}', '{100,100,100,0,0}', '200-300 pays 0/500, b', 'a:stakes:0'),
  ('both stakes',           'stakes', NULL, 'stakes', NULL,  '{100,100,0,0,0}', '{100,100,100,0,0}', '200-300 pays 0/1000, b', 'a:stakes:0 b:stakes:1000'),
  ('room',                  'room', NULL, NULL, NULL,        '{100,0,0,0,0}', '{100,100,0,0,0}', '250-200 pays 500/0, a', 'a:room:250'),
  ('room, no picks',        'room', NULL, NULL, NULL,        NULL, '{100,100,0,0,0}', '250-200 pays 500/0, a', 'a:room:250'),
  ('both room',             'room', NULL, 'room', NULL,      '{100,0,0,0,0}', '{100,100,100,100,0}', '250-250 pays 250/250, draw', 'a:room:250 b:room:250'),
  ('call, theirs to win',   'call', 1, NULL, NULL,           '{100,0,100,100,0}', '{0,100,100,100,50}', '400-350 pays 500/0, a', 'a:call:100:a'),
  ('call, it went wrong',   'call', 1, NULL, NULL,           '{0,100,100,100,0}', '{100,100,50,0,0}', '300-350 pays 0/500, b', 'a:call:100:b'),
  ('call, level on it',     'call', 1, NULL, NULL,           '{100,100,100,0,0}', '{100,100,0,0,0}', '300-200 pays 500/0, a', 'a:call:0'),
  ('call, both wrong',      'call', 5, NULL, NULL,           '{100,100,100,0,0}', '{100,100,0,0,0}', '300-200 pays 500/0, a', 'a:call:0'),
  ('call, left blank',      'call', 1, NULL, NULL,           '{NULL,100,100,100,0}', '{100,100,0,0,0}', '300-300 pays 250/250, draw', 'a:call:100:b'),
  ('room against a call',   'room', NULL, 'call', 1,         '{0,100,0,0,0}', '{100,100,0,0,0}', '250-300 pays 0/500, b', 'a:room:250 b:call:100:b'),
  ('a call against room',   'call', 1, 'room', NULL,         '{100,100,0,0,0}', '{0,0,0,0,0}', '300-250 pays 500/0, a', 'a:call:100:a b:room:250'),
  ('both call',             'call', 1, 'call', 2,            '{100,0,100,0,0}', '{0,50,100,0,0}', '300-200 pays 500/0, a', 'a:call:100:a b:call:50:b'),
  ('stakes against a call', 'stakes', NULL, 'call', 1,       '{0,100,100,100,0}', '{100,100,0,0,0}', '300-300 pays 0/250, draw', 'a:stakes:0 b:call:100:b');
INSERT INTO t.cases VALUES ('call, exact scores',    'call', 1, NULL, NULL,           '{100,50,0,0,0}', '{50,50,100,0,0}', '250-200 pays 500/0, a', 'a:call:100:a', 'scores');
SELECT t.pool(k, 6, depth), t.meet(k) FROM t.cases;
SELECT t.eq(k || ': a plays', t.play(k, 'a', a_chip, 200 + a_game), 'ok') FROM t.cases WHERE a_chip IS NOT NULL;
SELECT t.eq(k || ': b plays', t.play(k, 'b', b_chip, 200 + b_game), 'ok') FROM t.cases WHERE b_chip IS NOT NULL;
SELECT t.pick(k, 'a', a), t.pick(k, 'b', b), t.pick(k, '1', '{100,100,50,0,0}') FROM t.cases;

-- Won with your worst picks. In one pool the picks won it, in the other the room did.
SELECT t.pool(k), t.meet(k), t.earn(k, 'a', '{100,100,0,0,0}', n) FROM unnest(ARRAY['ugly', 'ugly room']) k, unnest(ARRAY[10, 11, 12]) n WHERE n = 10;
SELECT t.earn(k, 'a', '{100,100,0,0,0}', n) FROM unnest(ARRAY['ugly', 'ugly room']) k, unnest(ARRAY[11, 12]) n;
SELECT t.eq('ugly room: a plays', t.play('ugly room', 'a', 'room'), 'ok');
SELECT t.pick(k, w, '{100,0,0,0,0}') FROM unnest(ARRAY['ugly', 'ugly room']) k, unnest(ARRAY['a', 'b']) w;

-- ---------------------------------------------------------------- every refusal
SELECT t.pool('r'), t.pool('off', 6, 'results', NULL), t.pool('later', 6, 'results', 21), t.pool('three', 3), t.pool('bye'), t.pool('gone');
SELECT t.meet(k) FROM unnest(ARRAY['r', 'off', 'later', 'three', 'gone']) k;
INSERT INTO league_duels (duel_id, pool_id, matchweek_number, entry_a, drawn_at) VALUES (t.id('bye#20'), t.id('bye'), 20, t.id('bye/a'), now());
UPDATE pool_entries SET retired_at = now() WHERE entry_id = t.id('gone/b');
SELECT t.meet('r', 19), t.meet('r', 21), t.meet('r', 25, 'b', false);

SELECT t.eq('somebody else''s entry',        t.play('r', 'a', 'stakes', NULL, 20, 'b'), 'not_your_entry');
SELECT t.eq('an entry not in the duel',      t.play('r', '1', 'stakes'), 'not_your_entry');
SELECT t.eq('a duel that does not exist',    t.play('r', 'a', 'stakes', NULL, 33), 'not_your_entry');
SELECT t.eq('somebody who has left',         t.play('gone', 'b', 'stakes'), 'not_your_entry');
SELECT t.eq('a pool without chips',          t.play('off', 'a', 'stakes'), 'chips_off');
SELECT t.eq('chips start next week',         t.play('later', 'a', 'stakes'), 'not_started');
SELECT t.eq('not revealed yet',              t.play('r', 'a', 'stakes', NULL, 25), 'sealed');
SELECT t.eq('picks are locked',              t.play('r', 'a', 'stakes', NULL, 19), 'closed');
SELECT t.eq('no opponent',                   t.play('bye', 'a', 'stakes'), 'no_opponent');
SELECT t.eq('an opponent who left',          t.play('gone', 'a', 'stakes'), 'no_opponent');
SELECT t.eq('the room needs four',           t.play('three', 'a', 'room'), 'needs_four');
SELECT t.eq('but the others do not',         t.play('three', 'a', 'stakes'), 'ok');
SELECT t.eq('a call needs a match',          t.play('r', 'a', 'call'), 'pick_a_match');
SELECT t.eq('a match from another week',     t.play('r', 'a', 'call', 211), 'wrong_match');
SELECT t.eq('a match that does not exist',   t.play('r', 'a', 'call', 999), 'wrong_match');
SELECT t.eq('none of those left a chip',     t.chips('r'), NULL);
SELECT t.eq('a calls a match',               t.play('r', 'a', 'call', 201), 'ok');
SELECT t.eq('b cannot call the same one',    t.play('r', 'b', 'call', 201), 'match_taken');
SELECT t.eq('b can call another',            t.play('r', 'b', 'call', 202), 'ok');
SELECT t.eq('a second chip that week',       t.play('r', 'a', 'stakes'), 'already_played');
SELECT t.eq('the same chip, another match',  t.play('r', 'a', 'call', 203), 'already_played');
SELECT t.eq('the same play again is fine',   t.play('r', 'a', 'call', 201), 'ok');
SELECT t.eq('and is still one chip each',    t.chips('r'), 'a:call b:call');
SELECT t.eq('the same chip twice in a half, with last week undecided', t.play('r', 'a', 'call', 211, 21), 'used_this_half');
SELECT t.eq('another chip, with last week undecided', t.play('r', 'a', 'stakes', NULL, 21), 'ok');
UPDATE pool_entries SET retired_at = now() WHERE entry_id IN (t.id('later/3'), t.id('later/4'), t.id('later/2'));
UPDATE pools SET league_chips_from = 20 WHERE pool_id = t.id('later');
SELECT t.eq('somebody who left is not one of the four', t.play('later', 'a', 'room'), 'needs_four');
CREATE FUNCTION t.err(q text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; RETURN 'allowed'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE; END $$;
SELECT t.eq('a chip that does not exist', t.err($$SELECT t.play('later', 'a', 'gauntlet')$$), '22023');

-- ---------------------------------------------------------------- chips that come back
CREATE TABLE t.back (k text PRIMARY KEY, chip text, game int, foe_chip text, foe_game int, foe_picks boolean, want text);
INSERT INTO t.back VALUES
  ('left, stakes', 'stakes', NULL, NULL, NULL, true, 'a:stakes:opponent_left'),
  ('left, room',   'room',   NULL, NULL, NULL, true, 'a:room:opponent_left'),
  ('left, call',   'call',   1,    NULL, NULL, true, 'a:call:opponent_left'),
  ('blank, stakes', 'stakes', NULL, NULL, NULL, false, 'a:stakes:opponent_no_picks'),
  ('blank, room',   'room',   NULL, NULL, NULL, false, 'a:room'),
  ('blank, call',   'call',   1,    NULL, NULL, false, 'a:call:opponent_no_picks'),
  ('blank but room, stakes', 'stakes', NULL, 'room', NULL, false, 'a:stakes b:room'),
  ('blank but room, call',   'call',   1,    'room', NULL, false, 'a:call b:room'),
  ('blank with stakes, stakes', 'stakes', NULL, 'stakes', NULL, false, 'a:stakes:opponent_no_picks b:stakes'),
  ('picked, stakes', 'stakes', NULL, NULL, NULL, true, 'a:stakes'),
  ('moved', 'call', 6, NULL, NULL, true, 'a:call:match_moved'),
  ('no result', 'call', 7, NULL, NULL, true, 'a:call');
SELECT t.pool(k), t.meet(k), t.meet(k, 21) FROM t.back;
SELECT t.eq(k || ': played', t.play(k, 'a', chip, 200 + game), 'ok') FROM t.back;
SELECT t.eq(k || ': b too', t.play(k, 'b', foe_chip, 200 + foe_game), 'ok') FROM t.back WHERE foe_chip IS NOT NULL;
SELECT t.pick(k, 'a', '{100,100,0,0,0}') FROM t.back;
SELECT t.pick(k, 'b', '{100,0,0,0,0}') FROM t.back WHERE foe_picks;

SELECT t.eq('nothing comes back for no picks while they can still be made', league_return_duel_chips()::text, '0');
UPDATE pool_entries SET retired_at = now() WHERE entry_id IN (SELECT t.id(k || '/b') FROM t.back WHERE k LIKE 'left%');
UPDATE league_fixtures SET matchweek_id = t.id('s2mw22') WHERE fixture_id = t.id('s2game206');
-- A matchweek is settling and holds one of these chips. The job must not wait for it: it might hold one the
-- settling needs next, and Postgres would cancel one of the two.
\! "$PSQL" -qXAt -c "BEGIN" -c "SELECT 1 FROM league_duel_chips WHERE duel_id = t.id('left, room#20') FOR UPDATE" -c "SELECT pg_sleep(1.2)" -c "COMMIT" >/dev/null & sleep 0.2; "$PSQL" -qXAt -c "SELECT league_return_duel_chips() || CASE WHEN clock_timestamp() - now() < interval '0.7 seconds' THEN ' at once' ELSE ' after waiting' END" > "$PGHOST/job"; wait
\set job `cat "$PGHOST/job"`
SELECT t.eq('the job gives way to a matchweek that is settling', :'job', '0 at once');
SELECT t.eq('three opponents left and a match moved', league_return_duel_chips()::text, '4');
SELECT t.eq('nothing comes back twice', league_return_duel_chips()::text, '0');
SELECT t.eq('a match that moved: call another the same week', t.play('moved', 'a', 'call', 201), 'ok');
UPDATE t.back SET want = 'a:call:match_moved a:call' WHERE k = 'moved';
SELECT t.eq('a match no longer in the week', t.play('later', 'a', 'call', 206), 'wrong_match');
UPDATE league_fixtures SET status = 'postponed' WHERE fixture_id = t.id('s2game205');
SELECT t.eq('a match that is off', t.play('later', 'a', 'call', 205), 'wrong_match');
UPDATE league_fixtures SET status = 'scheduled' WHERE fixture_id = t.id('s2game205');

-- ---------------------------------------------------------------- two people, or two phones, at once
SELECT t.pool(k) FROM unnest(ARRAY['race', 'race two', 'race three', 'race four', 'race late']) k;
SELECT t.meet(k) FROM unnest(ARRAY['race', 'race two', 'race three', 'race four']) k;
SELECT t.meet('race four', 21);
INSERT INTO league_matchweeks (matchweek_id, season_id, matchweek_number, first_kickoff_at, lock_at)
VALUES (t.id('s2mw23'), t.id('s2'), 23, now() + interval '1 hour', clock_timestamp() + interval '1 hour');
SELECT t.meet('race late', 23);
-- The first holds its play for a moment before saving it. The second arrives while it does.
\! both() { "$PSQL" -qXAt -c "BEGIN" -c "SELECT $1" -c "SELECT pg_sleep(0.6)" -c "COMMIT" | tr -d '\n' > "$PGHOST/$3.1" & sleep 0.2; "$PSQL" -qXAt -c "SELECT $2" > "$PGHOST/$3.2"; wait; }; both "t.play('race','a','call',201)" "t.play('race','b','call',201)" match & both "t.play('race two','a','stakes')" "t.play('race two','a','room')" chip & both "t.play('race three','a','stakes')" "t.play('race three','a','stakes')" same & both "t.play('race four','a','stakes')" "t.play('race four','a','stakes',NULL,21)" half & wait
\set match `cat "$PGHOST/match.1"; echo " then $(cat "$PGHOST/match.2")"`
\set chip `cat "$PGHOST/chip.1"; echo " then $(cat "$PGHOST/chip.2")"`
\set same `cat "$PGHOST/same.1"; echo " then $(cat "$PGHOST/same.2")"`
\set half `cat "$PGHOST/half.1"; echo " then $(cat "$PGHOST/half.2")"`
SELECT t.eq('both call the same match at once', :'match', 'ok then match_taken');
SELECT t.eq('two different chips at once', :'chip', 'ok then already_played');
SELECT t.eq('the winner is the first', t.chips('race two'), 'a:stakes');
SELECT t.eq('the same play sent twice', :'same', 'ok then ok');
SELECT t.eq('is one chip', t.chips('race three'), 'a:stakes');
SELECT t.eq('the same chip in two weeks at once', :'half', 'ok then used_this_half');
-- Picks lock while a play is waiting its turn.
UPDATE league_matchweeks SET lock_at = clock_timestamp() + interval '0.5 seconds' WHERE matchweek_id = t.id('s2mw23');
\! "$PSQL" -qXAt -c "BEGIN" -c "SELECT 1 FROM league_duels WHERE duel_id = t.id('race late#23') FOR UPDATE" -c "SELECT pg_sleep(0.8)" -c "COMMIT" >/dev/null & sleep 0.1; "$PSQL" -qXAt -c "SELECT t.play('race late','a','stakes',NULL,23)" > "$PGHOST/late"; wait
\set late `cat "$PGHOST/late"`
SELECT t.eq('picks lock while a play waits its turn', :'late', 'closed');
SELECT t.eq('and nothing was used', t.chips('race late', 23), NULL);

-- ---------------------------------------------------------------- who may see and touch them
GRANT USAGE ON SCHEMA t TO anon, authenticated;
SET ROLE authenticated;
SELECT set_config('test.uid', md5('auth both call/1'), false);
SELECT count(*) AS seen FROM league_duel_chips \gset
SELECT md5('auth off/1') AS outsider \gset
SELECT set_config('test.uid', :'outsider', false);
SELECT count(*) AS outside FROM league_duel_chips \gset
SELECT t.err($$UPDATE league_duel_chips SET chip = 'room'$$) AS upd, t.err($$DELETE FROM league_duel_chips$$) AS del,
       t.err($$INSERT INTO league_duel_chips (duel_id) VALUES (gen_random_uuid())$$) AS ins,
       t.err($$UPDATE pools SET league_chips_from = 1$$) AS switch, t.err($$UPDATE pools SET league_chips_from = league_chips_from$$) AS same \gset
SELECT t.err($$INSERT INTO pools (league_mode, league_chips_from) VALUES ('showdown', 1)$$) AS newpool,
       t.err($$INSERT INTO pools (league_mode) VALUES ('showdown')$$) AS plainpool \gset
RESET ROLE;
SET ROLE anon;
SELECT t.err($$SELECT * FROM league_duel_chips$$) AS anon \gset
RESET ROLE;
SELECT t.eq('a member of the pool sees its chips', :'seen', '2');
SELECT t.eq('nobody else does', :'outside', '0');
SELECT t.eq('signed out, not even the table', :'anon', '42501');
SELECT t.eq('members cannot change, delete or add one', concat_ws(' ', :'upd', :'del', :'ins'), '42501 42501 42501');
SELECT t.eq('an admin cannot set the switch directly', :'switch', '42501');
SELECT t.eq('nor create a pool with it', :'newpool', '42501');
SELECT t.eq('saving a pool without touching it is fine', :'same', 'allowed');
SELECT t.eq('and so is an ordinary new pool', :'plainpool', 'allowed');
DELETE FROM pools WHERE league_season_id IS NULL;
SELECT t.eq('only the server can call the new functions', coalesce(string_agg(r || ' ' || p.oid::regprocedure, ', '), 'none'), 'none')
  FROM unnest(ARRAY['anon', 'authenticated']) r, pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND has_function_privilege(r, p.oid, 'execute')
   AND p.proname IN ('league_season_half', 'league_room_score', 'league_return_duel_chips', 'league_duel_scores',
                     'league_play_duel_chip', 'league_score_duels', 'league_entry_form', 'league_trophies_won');
SELECT t.eq('and it can call all of them', count(*)::text, '8') FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND has_function_privilege('service_role', p.oid, 'execute')
   AND p.proname IN ('league_season_half', 'league_room_score', 'league_return_duel_chips', 'league_duel_scores',
                     'league_play_duel_chip', 'league_score_duels', 'league_entry_form', 'league_trophies_won');
SELECT t.eq('chips are for Showdown', t.err($$UPDATE pools SET league_mode = 'pickem' WHERE pool_id = md5('r')::uuid$$), '23514');
SELECT t.eq('nor for a pool with no game', t.err($$INSERT INTO pools (league_chips_from) VALUES (1)$$), '23514');

-- What the open screens are told: which week, and nothing about whom or what.
SELECT t.eq('a play and a return are both told', string_agg(event || ' ' || payload::text || ' ' || private, ', '),
            'duel_chip {"matchweek": 20} true, duel_chip {"matchweek": 20} true')
  FROM realtime.sent WHERE topic = 'pool:' || t.id('left, room') || ':leaderboard';
SELECT t.eq('the job runs every minute', schedule || ' ' || command, '* * * * * SELECT public.league_return_duel_chips()')
  FROM cron.job WHERE jobname = 'league-duel-chips';

-- ---------------------------------------------------------------- picks lock, and the matches start
SELECT t.pick('r', w, '{100,0,0,0,0}') FROM unnest(ARRAY['a', 'b']) w;
UPDATE league_matchweeks SET lock_at = now() - interval '2 seconds' WHERE matchweek_id = t.id('s2mw20');
SELECT t.eq('nothing comes back in the first seconds: a pick may still be saving', league_return_duel_chips()::text, '0');
UPDATE league_matchweeks SET lock_at = now() - interval '90 minutes', first_kickoff_at = now() - interval '30 minutes' WHERE matchweek_id = t.id('s2mw20');
SELECT t.eq('then what had no picks against it does', (league_return_duel_chips() >= 3)::text, 'true');
SELECT t.eq(k || ': comes back or not', t.chips(k), want) FROM t.back;
SELECT t.eq('a play after picks lock', t.play('later', 'a', 'stakes'), 'closed');
SELECT t.eq('leaves nothing', t.chips('later'), NULL);
SELECT t.eq('but one that had already worked still says so', t.play('r', 'a', 'call', 201), 'ok');
DELETE FROM league_predictions WHERE entry_id = t.id('picked, stakes/b');
SELECT league_return_duel_chips();
SELECT t.eq('whether they picked is asked once', t.chips('picked, stakes'), 'a:stakes');

UPDATE league_fixtures SET status = 'live', home_goals = 1, away_goals = 0 WHERE matchweek_id = t.id('s2mw20') AND fixture_number < 206;
SELECT t.eq('a call before its match has points', concat_ws(' ', score_a, coalesce(effect_a::text, 'null')), '0 null')
  FROM league_duel_scores(t.id('call, theirs to win'), 20);
SELECT t.earn(k, 'a', a), t.earn(k, 'b', b) FROM t.cases;
SELECT t.earn(k, w, '{100,100,50,0,0}') FROM t.cases, unnest(ARRAY['1', '2', '3', '4']) w;
SELECT t.earn(k, 'a', '{100,0,0,0,0}'), t.earn(k, 'b', '{0,50,0,0,0}') FROM unnest(ARRAY['ugly', 'ugly room']) k;
SELECT t.earn(k, w, '{100,100,50,0,0}') FROM unnest(ARRAY['ugly', 'ugly room']) k, unnest(ARRAY['1', '2', '3', '4']) w;
SELECT t.earn(k, 'a', '{100,100,0,0,0}') FROM t.back;
SELECT t.earn(k, 'b', '{100,0,0,0,0}') FROM t.back WHERE foe_picks AND k NOT LIKE 'left%';
CREATE TABLE t.scores_before AS SELECT md5(string_agg(s::text, ',' ORDER BY s::text)) FROM league_match_scores s;

SELECT t.eq('the room is the median members already see, every pool and week', count(*)::text, '0')
  FROM pools p, LATERAL league_matchweek_series(p.pool_id, NULL) m
 WHERE league_room_score(p.pool_id, m.matchweek_number) IS DISTINCT FROM m.median_points;
SELECT t.eq('and nothing when nobody picked', league_room_score(t.id('off'), 20)::text, '0');

CREATE TABLE t.during AS SELECT k, t.live(k) AS score FROM (SELECT k FROM t.cases UNION ALL SELECT k FROM t.back) x;
CREATE FUNCTION t.parts(k text) RETURNS text LANGUAGE sql AS $$
  SELECT format('a %s %s %s, b %s %s %s', picks_a, coalesce(room_a::text, '-'), call_a, picks_b, coalesce(room_b::text, '-'), call_b)
    FROM league_duel_scores(t.id(k), 20) $$;
SELECT t.eq('the parts: room against a call', t.parts('room against a call'), 'a 100 250 0, b 200 - 100');
SELECT t.eq('the parts: both call', t.parts('both call'), 'a 200 - 100, b 150 - 50');
SELECT t.eq('while it is on, a call says what it is worth and to whom',
            (SELECT concat_ws(' ', effect_a, effect_entry_a = entry_a) FROM league_duel_scores(t.id('call, theirs to win'), 20)), '100 t');
SELECT t.eq('and a Double Stakes says nothing yet', (SELECT effect_a::text FROM league_duel_scores(t.id('stakes, won'), 20)), NULL);

-- The Form tab, during the matches.
CREATE FUNCTION t.form2(k text, who text) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws(' ', w->'duel'->>'result', w->'duel'->>'yours', w->'duel'->>'theirs')
    FROM jsonb_array_elements(league_entry_form(t.id(k), t.id(k || '/' || who))->'weeks') w WHERE (w->>'matchweek')::int = 20 $$;
SELECT t.eq('Form: the duel score while it is on', t.form2('room against a call', 'a'), 'live 250 300');
SELECT t.eq('Form: and for the other side', t.form2('room against a call', 'b'), 'live 300 250');
SELECT t.eq('Form: picks, when nobody played a chip', t.form2('no chips', 'a'), 'live 300 200');

-- ---------------------------------------------------------------- full time
UPDATE league_fixtures SET status = 'completed', is_completed = true WHERE matchweek_id = t.id('s2mw20') AND fixture_number < 206;
SELECT league_score_duels(t.id(k), 20) FROM (SELECT k FROM t.cases UNION ALL SELECT k FROM t.back UNION ALL VALUES ('ugly'), ('ugly room')) x(k);
SELECT t.eq(k, t.paid(k), paid) FROM t.cases;
SELECT t.eq(k || ': what each chip did', t.chips(k), chips) FROM t.cases;
SELECT t.eq('the score during the matches is the score that settles', coalesce(string_agg(d.k || ' ' || d.score, ', '), 'every one'), 'every one')
  FROM t.during d WHERE d.score <> (SELECT accuracy_a || '-' || accuracy_b FROM league_duels WHERE duel_id = t.id(d.k || '#20'));
SELECT t.eq('and the settled one is read back the same', coalesce(string_agg(d.k || ' ' || t.live(d.k), ', '), 'every one'), 'every one')
  FROM t.during d WHERE d.score <> t.live(d.k);
SELECT t.eq('its parts too', t.parts('room against a call'), 'a 100 250 0, b 200 - 100');
SELECT t.eq('Form: settled', t.form2('stakes, drawn', 'a'), 'tied 300 300');
SELECT t.eq('a called match with no result comes back when the week ends', t.chips('no result'), 'a:call:no_result');
SELECT t.eq('and pays as if it was never played', t.paid('no result'), '200-100 pays 500/0, a');
SELECT t.eq('an opponent with no picks: pays as if it was never played', t.paid('blank, stakes'), '200-0 pays 500/0, a');
SELECT t.eq('an opponent who left: a bye', t.paid('left, stakes'), '200-0 pays 250/0, none');
SELECT t.eq('the leaderboard adds up what was paid', duel_points::text, '1000') FROM league_entry_totals WHERE entry_id = t.id('stakes, won/a');
SELECT t.eq('nobody''s own picks were touched', (SELECT md5(string_agg(s::text, ',' ORDER BY s::text)) FROM league_match_scores s), md5) FROM t.scores_before;

CREATE TABLE t.first_time AS SELECT duel_id, to_jsonb(d) AS row FROM league_duels d WHERE settled_at IS NOT NULL;
CREATE TABLE t.first_chips AS SELECT chip_id, to_jsonb(c) AS row FROM league_duel_chips c;
SELECT league_score_duels(t.id(k), 20) FROM t.cases;
SELECT t.eq('settling again changes no duel', count(*)::text, '0') FROM league_duels d JOIN t.first_time f USING (duel_id) WHERE to_jsonb(d) <> f.row;
SELECT t.eq('and no chip', count(*)::text, '0') FROM league_duel_chips c JOIN t.first_chips f USING (chip_id) WHERE to_jsonb(c) <> f.row;
UPDATE pool_entries SET retired_at = now() WHERE entry_id IN (SELECT t.id('room/' || w) FROM unnest(ARRAY['1', '2', '3', '4']) w);
SELECT t.eq('people leaving moves the room', league_room_score(t.id('room'), 20)::text, '150');
SELECT t.eq('but not a duel already decided on it', t.live('room') || ', ' || (SELECT room_a FROM league_duel_scores(t.id('room'), 20)), '250-200, 250');

-- A chip that came back can be used again in the same half.
SELECT t.eq('back from no picks, used again', t.play('blank, stakes', 'a', 'stakes', NULL, 21), 'ok');
SELECT t.eq('back from no result, used again', t.play('no result', 'a', 'call', 211, 21), 'ok');
SELECT t.eq('one that was used stays used', t.play('picked, stakes', 'a', 'stakes', NULL, 21), 'used_this_half');

-- Trophies. Won Ugly is for winning with your worst picks, not with the room's.
CREATE FUNCTION t.trophies2(k text) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(trophy, ', ' ORDER BY trophy), 'none') FROM league_trophies_won(t.id(k), 20) WHERE entry_id = t.id(k || '/a') AND trophy = 'won_ugly' $$;
SELECT t.eq('both won', t.paid('ugly') || ' | ' || t.paid('ugly room'), '100-50 pays 500/0, a | 250-50 pays 500/0, a');
SELECT t.eq('Won Ugly for the picks', t.trophies2('ugly'), 'won_ugly');
SELECT t.eq('not for the room', t.trophies2('ugly room'), 'none');

SELECT t.done();
