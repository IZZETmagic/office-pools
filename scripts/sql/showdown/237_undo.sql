-- 237's undo as its header says it, then a matchweek finishing afterwards.
-- The column goes first, and everything in one transaction: while its rule is still on the table the old
-- league_score_duels cannot settle a duel, and the match that finishes the week would not score at all.
\getenv old OLD_FUNCTIONS
BEGIN;
SET LOCAL lock_timeout = '3s';
ALTER TABLE public.league_duels DROP COLUMN result;
\i :old
COMMIT;

UPDATE league_duels SET settled_at = NULL, points_a = NULL, points_b = NULL WHERE matchweek_number = 3;
SELECT t.eq('after the undo a week still settles', (SELECT (league_score_duels(t.id('pool'), 3)->>'settled')::int > 0)::text, 'true');
SELECT t.eq('and pays what it paid', (SELECT points_a || ' / ' || points_b FROM league_duels WHERE matchweek_number = 3 AND entry_a = t.id('ann')), '500 / 0');
SELECT t.done();
