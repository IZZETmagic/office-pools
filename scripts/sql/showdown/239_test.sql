-- 239: an admin turns chips on. Runs on top of 238 and its rows: a season where matchweek 19 has locked and
-- 20, 21, 22 and 25 are still to come (23 is over too).
\o /dev/null
-- 238's test played matchweek 20. These pools have not met in it yet.
UPDATE league_matchweeks SET first_kickoff_at = now() + interval '3 days', lock_at = now() + interval '71 hours'
 WHERE matchweek_id = t.id('s2mw20');

CREATE FUNCTION t.set_chips(k text, turn_on boolean, who text DEFAULT 'a') RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN r->>'ok' = 'true' THEN concat_ws(' ', 'ok', coalesce(r->>'from', 'off'), CASE WHEN r->>'changed' = 'true' THEN 'changed' ELSE 'same' END)
              ELSE r->>'reason' END
    FROM league_set_pool_chips(t.id(k), turn_on, t.id('user ' || k || '/' || who)) r $$;
CREATE FUNCTION t.now_chips(k text) RETURNS text LANGUAGE sql AS $$
  SELECT format('from %s, %s, next %s', coalesce(r->>'from', '-'), CASE WHEN (r->>'locked')::boolean THEN 'locked' ELSE 'open' END, coalesce(r->>'next', '-'))
    FROM league_pool_chips(t.id(k)) r $$;

-- ---------------------------------------------------------------- on, off, on again
SELECT t.pool(k, 6, 'results', NULL) FROM unnest(ARRAY['on', 'met', 'order', 'over', 'quiz', 'filed']) k;
SELECT t.eq('off, and what it would start at', t.now_chips('on'), 'from -, open, next 20');
SELECT t.eq('turning off what is off', t.set_chips('on', false), 'ok off same');
SELECT t.eq('and nothing is written down', (SELECT league_chips_set_at::text FROM pools WHERE pool_id = t.id('on')), NULL);
SELECT t.eq('on, from the first matchweek still sealed', t.set_chips('on', true), 'ok 20 changed');
SELECT t.eq('says so', t.now_chips('on'), 'from 20, open, next 20');
SELECT t.eq('who and when is written down', (SELECT (league_chips_set_by = t.id('user on/a') AND league_chips_set_at IS NOT NULL)::text FROM pools WHERE pool_id = t.id('on')), 'true');
SELECT league_chips_set_at AS first_time FROM pools WHERE pool_id = t.id('on') \gset
SELECT t.eq('turning on what is on', t.set_chips('on', true, 'b'), 'ok 20 same');
SELECT t.eq('changes nothing', (SELECT (league_chips_set_by = t.id('user on/a') AND league_chips_set_at = :'first_time')::text FROM pools WHERE pool_id = t.id('on')), 'true');
SELECT t.eq('off again before it starts', t.set_chips('on', false, 'b'), 'ok off changed');
SELECT t.eq('who and when is written down for that too', (SELECT (league_chips_set_by = t.id('user on/b') AND league_chips_set_at > :'first_time')::text FROM pools WHERE pool_id = t.id('on')), 'true');
SELECT t.eq('and on again', t.set_chips('on', true), 'ok 20 changed');
SELECT t.eq('the answer carries the moment, which its notice is keyed to',
            (league_set_pool_chips(t.id('on'), true, t.id('user on/a'))->>'set_at')::timestamptz::text,
            (SELECT league_chips_set_at::text FROM pools WHERE pool_id = t.id('on')));

-- ---------------------------------------------------------------- once a chips matchweek has been drawn
SELECT t.meet('on', 20);
SELECT t.eq('the draw opened: on for the season', t.now_chips('on'), 'from 20, locked, next 21');
SELECT t.eq('and it cannot be turned off', t.set_chips('on', false), 'started');
SELECT t.eq('nothing moved', t.now_chips('on'), 'from 20, locked, next 21');
SELECT t.eq('turning on what is on is still fine', t.set_chips('on', true), 'ok 20 same');

-- ---------------------------------------------------------------- nobody's rules change after they have met their opponent
SELECT t.meet('met', 20);
SELECT t.eq('the drawn matchweek is not the first', t.set_chips('met', true), 'ok 21 changed');
SELECT t.eq('and does not count as started', t.now_chips('met'), 'from 21, open, next 21');
SELECT t.play('met', 'a', 'stakes') AS early \gset
SELECT t.eq('no chip on the one already drawn', :'early', 'not_started');

-- Matchweeks are not always played in the order of their numbers.
SELECT t.meet('order', 22);
SELECT t.eq('a later number already drawn', t.set_chips('order', true), 'ok 25 changed');
INSERT INTO league_matchweeks (matchweek_id, season_id, matchweek_number, first_kickoff_at, lock_at, ranks_snapshot_at)
VALUES (t.id('s2mw30'), t.id('s2'), 30, now() - interval '40 days', now() - interval '40 days 1 hour', now() - interval '39 days');
SELECT t.pool('early', 6, 'results', NULL);
SELECT t.eq('a later number already played is no reason to wait', t.set_chips('early', true), 'ok 20 changed');
SELECT t.eq('nor to call it started', t.now_chips('early'), 'from 20, open, next 20');

-- ---------------------------------------------------------------- when it cannot be turned on
SELECT t.meet('over', n) FROM unnest(ARRAY[20, 21, 22, 25]) n;
SELECT t.eq('no matchweek left', t.now_chips('over') || ' | ' || t.set_chips('over', true), 'from -, open, next - | no_matchweek_left');
UPDATE pools SET league_mode = 'pickem' WHERE pool_id = t.id('quiz');
SELECT t.eq('only Showdown has chips', t.now_chips('quiz') || ' | ' || t.set_chips('quiz', true), 'from -, open, next - | not_showdown');
SELECT t.eq('nor does a pool that does not exist', league_set_pool_chips(gen_random_uuid(), true, t.id('user on/a'))->>'reason', 'not_showdown');
UPDATE pools SET archived_at = now() WHERE pool_id = t.id('filed');
SELECT t.eq('nor an archived one', t.set_chips('filed', true), 'archived');
SELECT t.eq('on or off, not neither', t.err($$SELECT league_set_pool_chips(t.id('met'), NULL, t.id('user met/a'))$$), '22004');

-- ---------------------------------------------------------------- a pool created with chips
SELECT t.pool('new', 6, 'results', 20);
UPDATE pools SET created_at = now(), league_start_matchweek = 20 WHERE pool_id = t.id('new');
SELECT t.eq('is on from its first matchweek', t.now_chips('new'), 'from 20, open, next 20');
SELECT t.eq('and can be turned off before it', t.set_chips('new', false), 'ok off changed');
SELECT t.eq('on again', t.set_chips('new', true), 'ok 20 changed');
UPDATE pools SET league_chips_set_at = NULL WHERE pool_id = t.id('new');
SELECT t.meet('new', 20);
SELECT t.eq('until its first draw opens', t.set_chips('new', false), 'started');

-- ---------------------------------------------------------------- two admins at once
SELECT t.pool('both', 6, 'results', NULL);
\! "$PSQL" -qXAt -c "BEGIN" -c "SELECT t.set_chips('both', true, 'a')" -c "SELECT pg_sleep(0.6)" -c "COMMIT" | tr -d '\n' > "$PGHOST/set.1" & sleep 0.2; "$PSQL" -qXAt -c "SELECT t.set_chips('both', true, 'b')" > "$PGHOST/set.2"; wait
\set both `cat "$PGHOST/set.1"; echo " then $(cat "$PGHOST/set.2")"`
SELECT t.eq('two admins at once: one change', :'both', 'ok 20 changed then ok 20 same');
SELECT t.eq('and the second hears whose change it was', league_set_pool_chips(t.id('both'), true, t.id('user both/b'))->>'set_by', t.id('user both/a')::text);
SELECT t.eq('a change is the caller''s own', league_set_pool_chips(t.id('both'), false, t.id('user both/b'))->>'set_by', t.id('user both/b')::text);

-- ---------------------------------------------------------------- who may do it
SET ROLE authenticated;
SELECT t.err($$SELECT league_set_pool_chips(t.id('met'), true, t.id('user met/a'))$$) AS setting, t.err($$SELECT league_pool_chips(t.id('met'))$$) AS reading,
       t.err($$UPDATE pools SET league_chips_from = 21$$) AS directly \gset
RESET ROLE;
SELECT t.eq('an admin''s own login cannot do any of it', concat_ws(' ', :'setting', :'reading', :'directly'), '42501 42501 42501');
SELECT t.eq('the server can', count(*)::text, '2') FROM pg_proc p
 WHERE p.proname IN ('league_pool_chips', 'league_set_pool_chips') AND has_function_privilege('service_role', p.oid, 'execute')
   AND NOT has_function_privilege('anon', p.oid, 'execute');

-- ---------------------------------------------------------------- the two notices
SELECT t.eq('both are registered', string_agg(concat_ws(' ', type_key, category, modes, channels, status), ' | ' ORDER BY type_key DESC),
            'chips_on PREDICTIONS {showdown} {email,push} live | chips_off PREDICTIONS {showdown} {email,push} live')
  FROM notification_types WHERE type_key LIKE 'chips%';

SELECT t.done();
