-- 238's undo, then a matchweek finishing afterwards. All in one transaction: the old league_score_duels does
-- not know the chips table, and the new one cannot work without it.
\getenv old FUNCTIONS_237
SELECT cron.unschedule('league-duel-chips');
BEGIN;
SET LOCAL lock_timeout = '3s';
\i :old
DROP FUNCTION public.league_play_duel_chip(uuid, uuid, uuid, text, integer);
DROP FUNCTION public.league_duel_scores(uuid, integer);
DROP FUNCTION public.league_return_duel_chips(uuid);
DROP FUNCTION public.league_room_score(uuid, integer);
DROP FUNCTION public.league_season_half(uuid, integer);
DROP TABLE public.league_duel_chips;
DROP FUNCTION public.broadcast_duel_chip();
DROP TRIGGER pools_guard_chips ON public.pools;
DROP FUNCTION public.guard_pool_chips();
ALTER TABLE public.pools
  DROP CONSTRAINT pools_chips_are_for_showdown,
  DROP COLUMN league_chips_from, DROP COLUMN league_chips_set_at, DROP COLUMN league_chips_set_by;
COMMIT;

UPDATE league_duels SET settled_at = NULL, points_a = NULL, points_b = NULL, result = NULL WHERE matchweek_number = 3;
SELECT t.eq('after the undo a week still settles', (SELECT (league_score_duels(t.id('pool'), 3)->>'settled')::int > 0)::text, 'true');
SELECT t.eq('and pays what it paid', (SELECT points_a || ' / ' || points_b FROM league_duels WHERE matchweek_number = 3 AND entry_a = t.id('ann')), '500 / 0');
SELECT t.eq('and still says who won', (SELECT result FROM league_duels WHERE matchweek_number = 3 AND entry_a = t.id('ann')), 'a');
SELECT t.done();
