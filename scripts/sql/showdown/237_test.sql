-- 237: a duel stores who won. The rows are in 237_before.sql.
\o /dev/null

CREATE FUNCTION t.duel(n int, a text) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws(' / ', coalesce(d.points_a::text, 'null'), coalesce(d.points_b::text, 'null'), coalesce(d.result, 'null'))
    FROM league_duels d WHERE d.matchweek_number = n AND d.entry_a = t.id(a) $$;
CREATE FUNCTION t.form(who text, n int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT w->'duel' FROM jsonb_array_elements(league_entry_form(t.id('pool'), t.id(who))->'weeks') w
   WHERE (w->>'matchweek')::int = n $$;
CREATE FUNCTION t.duel_trophies(who text, n int) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(trophy, ', ' ORDER BY trophy), 'none') FROM league_trophies_won(t.id('pool'), n)
   WHERE entry_id = t.id(who)
     AND trophy IN ('unbeaten', 'invincible', 'payback', 'won_ugly', 'giant_slayer', 'knockout', 'clean_sweep') $$;

-- Duels settled before 237.
SELECT t.eq('already settled, a won',         t.duel(1, 'bob'), '500 / 0 / a');
SELECT t.eq('already settled, level',         t.duel(2, 'ann'), '250 / 250 / draw');
SELECT t.eq('already settled, a bye',         t.duel(1, 'eve'), '250 / null / none');
SELECT t.eq('already settled, b had left',    t.duel(2, 'eve'), '250 / 0 / none');
SELECT t.eq('already settled, a had left',    t.duel(2, 'max'), '0 / 250 / none');
SELECT t.eq('a win stands when the winner leaves later', t.duel(1, 'lee'), '500 / 0 / a');
SELECT t.eq('not settled, so no result',      t.duel(3, 'ann'), 'null / null / null');
SELECT t.eq('nothing else about any duel changed', count(*)::text, '0')
  FROM league_duels d JOIN t.duels_before b USING (duel_id)
 WHERE to_jsonb(d) - 'result' <> to_jsonb(b);
SELECT t.eq('a pair nobody could have been paid stops the migration', (SELECT times FROM t.refused), '1');

-- Duels settled by the new function.
SELECT league_score_duels(t.id('pool'), 3);
SELECT league_score_duels(t.id('pool'), 4);
SELECT t.eq('a scored more',                  t.duel(3, 'ann'), '500 / 0 / a');
SELECT t.eq('b scored more',                  t.duel(4, 'ann'), '0 / 500 / b');
SELECT t.eq('level',                          t.duel(3, 'cat'), '250 / 250 / draw');
SELECT t.eq('level at nothing',               t.duel(4, 'cat'), '250 / 250 / draw');
SELECT t.eq('a bye',                          t.duel(3, 'eve'), '250 / null / none');
SELECT t.eq('b has left',                     t.duel(3, 'fay'), '250 / 0 / none');
SELECT t.eq('a has left',                     t.duel(4, 'max'), '0 / 250 / none');
SELECT t.eq('the leaderboard adds up the stored points', duel_points::text, '750')
  FROM league_entry_totals WHERE entry_id = t.id('ann');
SELECT t.eq('settling again changes nothing', (league_score_duels(t.id('pool'), 3)->>'settled'), '0');

-- The Form tab.
SELECT t.eq('Form: won',                      t.form('ann', 3)->>'result', 'won');
SELECT t.eq('Form: lost',                     t.form('bob', 3)->>'result', 'lost');
SELECT t.eq('Form: won as the second name',   t.form('bob', 4)->>'result', 'won');
SELECT t.eq('Form: tied',                     t.form('dan', 3)->>'result', 'tied');
SELECT t.eq('Form: a bye',                    t.form('eve', 3)->>'result', 'bye');
SELECT t.eq('Form: still in play',            t.form('ann', 5)->>'result', 'live');
SELECT t.eq('Form: names the opponent',       t.form('ann', 3)->>'opponent', 'bob');
SELECT t.eq('Form: the opponent left, so it is a bye', t.form('fay', 3)->>'result', 'bye');
SELECT t.eq('Form: a bye names nobody',       t.form('fay', 3)->>'opponent', NULL);
SELECT t.eq('Form: a bye has no score against', t.form('fay', 3)->>'theirs', NULL);

-- Trophies. In matchweek 1 ann lost to bob, fay to lee and cat to max, so beating them now is Payback.
SELECT t.eq('Trophies: beating who beat you', t.duel_trophies('ann', 3), 'payback');
SELECT t.eq('Trophies: nothing for an opponent who left', t.duel_trophies('fay', 3), 'none');
SELECT t.eq('Trophies: nor when it was settled before', t.duel_trophies('cat', 2), 'none');
SELECT t.eq('Trophies: nothing for the one who left', t.duel_trophies('lee', 3), 'none');

-- What the table now refuses.
CREATE FUNCTION t.refuses(q text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; RETURN 'allowed'; EXCEPTION WHEN check_violation THEN RETURN 'refused'; END $$;
SELECT t.eq('a result that does not exist',   t.refuses($$UPDATE league_duels SET result = 'c' WHERE matchweek_number = 3$$), 'refused');
SELECT t.eq('settled without a result',       t.refuses($$UPDATE league_duels SET result = NULL WHERE matchweek_number = 3$$), 'refused');
SELECT t.eq('a result before it is settled',  t.refuses($$UPDATE league_duels SET result = 'a' WHERE matchweek_number = 5$$), 'refused');

-- Who may call them is as it was.
SELECT t.eq('members cannot call the three functions', count(*)::text, '0')
  FROM unnest(ARRAY['anon', 'authenticated']) r,
       unnest(ARRAY['league_score_duels(uuid,integer)', 'league_entry_form(uuid,uuid)', 'league_trophies_won(uuid,integer)']) f
 WHERE has_function_privilege(r, f, 'execute');

SELECT t.done();
