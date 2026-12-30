-- 239's undo. A pool that has chips keeps them, and 238 still plays and settles them.
-- The two notices are retired, not deleted: one already sent keeps its row, which names its kind.
\o /dev/null
BEGIN;
SET LOCAL lock_timeout = '3s';
DROP FUNCTION public.league_set_pool_chips(uuid, boolean, uuid);
DROP FUNCTION public.league_pool_chips(uuid);
UPDATE public.notification_types SET status = 'retired' WHERE type_key IN ('chips_on', 'chips_off');
COMMIT;

SELECT t.eq('after the undo a pool with chips still has them', (SELECT league_chips_from::text FROM pools WHERE pool_id = t.id('on')), '20');
SELECT t.eq('and they can be played', t.play('on', 'a', 'stakes'), 'ok');
SELECT t.done();
