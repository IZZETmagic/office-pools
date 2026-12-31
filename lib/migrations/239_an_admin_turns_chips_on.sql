-- =============================================================
-- 239: AN ADMIN TURNS CHIPS ON
-- =============================================================
-- 238 built the three chips and left them off everywhere. This is the switch.
--
-- An admin turns chips on in the pool's Settings. They start at the first matchweek whose duels nobody has
-- been shown, so no member's rules change after they have met their opponent. They can be turned off again
-- until that draw opens; after it they stay for the season, because some members will have used theirs.
-- Every other member is told each time, by push and email.
--
--   1. league_pool_chips      what the Settings card shows
--   2. league_set_pool_chips  the only way the switch is turned
--   3. The two notices, chips_on and chips_off
--
-- A pool created from now on has chips from its first matchweek. The create route writes that, not this file.
--
-- APPLIED 2026-12-31. Order: this, then the website, then the app update. Nothing changes for anybody until the
-- website is out: no pool is turned on here. It replaces no function that is already live.
--
-- Tests: bash scripts/sql/showdown/run.sh 237 238 239
--
-- UNDO: put the website back first, then scripts/sql/showdown/239_undo.sql. A pool that has chips keeps them.
-- =============================================================

BEGIN;

SET LOCAL lock_timeout = '3s';

COMMENT ON COLUMN public.pools.league_chips_set_at IS
  'When an admin last turned chips on or off. NULL for a pool that was created with them and never touched. Migrations 238, 239.';
COMMENT ON COLUMN public.pools.league_chips_set_by IS
  'The admin who last turned chips on or off. Migrations 238, 239.';

-- ---------------------------------------------------------------- 1. where the switch stands
CREATE FUNCTION public.league_pool_chips(p_pool_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH pool AS (
    SELECT p.pool_id, p.league_season_id, p.league_chips_from AS chips_from,
           COALESCE(p.league_chips_set_at, p.created_at) AS since
      FROM pools p
     WHERE p.pool_id = p_pool_id AND p.league_mode = 'showdown'
  ),
  weeks AS MATERIALIZED (
    SELECT m.matchweek_number AS n, m.lock_at, league_duel_is_revealed(pool.pool_id, m.matchweek_number) AS revealed
      FROM pool
      JOIN league_matchweeks m ON m.season_id = pool.league_season_id
     WHERE league_showdown_plays_matchweek(pool.pool_id, m.matchweek_number)
  )
  SELECT jsonb_build_object(
    'from', (SELECT chips_from FROM pool),
    -- A chips matchweek has been drawn since the switch was set. ⚠ Only one that locked after that: matchweeks
    -- are not always played in number order, and one long over is no reason to stop an admin changing their mind.
    'locked', EXISTS (SELECT 1 FROM weeks w, pool
                       WHERE w.n >= pool.chips_from AND w.revealed AND COALESCE(w.lock_at > pool.since, true)),
    -- ⚠ Above every matchweek already drawn and still to be played, not just the first sealed one: chips count
    -- from a number, so a lower one would also switch them on in a duel somebody has already been shown.
    'next', (SELECT w.n FROM weeks w
              WHERE NOT w.revealed AND w.lock_at IS NOT NULL
                AND w.n > COALESCE((SELECT max(x.n) FROM weeks x WHERE x.revealed AND x.lock_at > now()), 0)
              ORDER BY w.lock_at, w.n
              LIMIT 1));
$fn$;

COMMENT ON FUNCTION public.league_pool_chips(uuid) IS
  'Where a Showdown pool''s chips switch stands: {from, locked, next}. from: the first matchweek with chips, null when '
  'off. locked: that draw has opened, so it can no longer be turned off. next: the matchweek they would start at if '
  'turned on now, null when none is left. Service role only. Migration 239.';

-- ---------------------------------------------------------------- 2. turning it
CREATE FUNCTION public.league_set_pool_chips(p_pool_id uuid, p_on boolean, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_pool  record;
  v_state jsonb;
  v_from  integer;
  v_at    timestamptz;
BEGIN
  IF p_on IS NULL THEN
    RAISE EXCEPTION 'on or off?' USING ERRCODE = '22004';
  END IF;

  -- One admin at a time. Everything below is read after the wait.
  SELECT p.league_mode AS mode, p.archived_at, p.league_chips_from AS chips_from,
         p.league_chips_set_at AS set_at, p.league_chips_set_by AS set_by
    INTO v_pool FROM pools p WHERE p.pool_id = p_pool_id FOR NO KEY UPDATE;
  IF NOT FOUND OR v_pool.mode IS DISTINCT FROM 'showdown' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_showdown');
  END IF;
  IF v_pool.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'archived');
  END IF;

  -- Already so: a second tap, or another admin got there first. It answers with that change, so that the caller
  -- can finish telling members about it.
  IF p_on = (v_pool.chips_from IS NOT NULL) THEN
    RETURN jsonb_build_object('ok', true, 'from', v_pool.chips_from, 'changed', false,
                              'set_at', v_pool.set_at, 'set_by', v_pool.set_by);
  END IF;

  v_state := league_pool_chips(p_pool_id);
  IF p_on THEN
    v_from := (v_state->>'next')::integer;
    IF v_from IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'no_matchweek_left');
    END IF;
  ELSIF (v_state->>'locked')::boolean THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'started');
  END IF;

  -- ⚠ The clock, not now(): two changes in one transaction are two moments, and each notice is keyed to its own.
  UPDATE pools
     SET league_chips_from = v_from, league_chips_set_at = clock_timestamp(), league_chips_set_by = p_user_id
   WHERE pool_id = p_pool_id
  RETURNING league_chips_set_at INTO v_at;
  RETURN jsonb_build_object('ok', true, 'from', v_from, 'changed', true, 'set_at', v_at, 'set_by', p_user_id);
END;
$fn$;

COMMENT ON FUNCTION public.league_set_pool_chips(uuid, boolean, uuid) IS
  'Turns a Showdown pool''s chips on or off: {ok:true, from, changed, set_at, set_by} or {ok:false, reason}, where '
  'reason is started, no_matchweek_left, not_showdown or archived. Asking for what is already so is ok, with changed '
  'false and the change that made it so. '
  '⚠ It does not check who is asking: the route must have proved p_user_id is an admin of the pool. Service role only. '
  'Migration 239.';

-- Supabase opens every new function to everybody. These are for the server.
REVOKE ALL ON FUNCTION public.league_pool_chips(uuid), public.league_set_pool_chips(uuid, boolean, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.league_pool_chips(uuid), public.league_set_pool_chips(uuid, boolean, uuid)
  TO service_role;

-- ---------------------------------------------------------------- 3. the two notices
-- Under the same switch as "Table deadline moved": both say the rules of a pool you are in have changed.
INSERT INTO public.notification_types
  (type_key, category, modes, channels, is_transactional, expires, expiry_window, status, disclosure_sentence)
VALUES
-- registry rows: begin
  ('chips_on', 'PREDICTIONS', '{showdown}', '{email,push}', false, 'after_window', '48 hours', 'live', 'When an admin turns on chips in one of your Showdown pools, we tell you, because the rules of your duels change.'),
  ('chips_off', 'PREDICTIONS', '{showdown}', '{email,push}', false, 'after_window', '48 hours', 'live', 'If an admin turns chips off again before they start, we tell you that too.')
-- registry rows: end
ON CONFLICT (type_key) DO UPDATE SET
  category = excluded.category,
  modes = excluded.modes,
  channels = excluded.channels,
  is_transactional = excluded.is_transactional,
  expires = excluded.expires,
  expiry_window = excluded.expiry_window,
  status = excluded.status,
  disclosure_sentence = excluded.disclosure_sentence;

COMMIT;

-- =============================================================
-- VERIFY — run after applying.
-- =============================================================
-- 1. Still off everywhere. expect: 0.
-- SELECT count(*) FROM pools WHERE league_chips_from IS NOT NULL;
--
-- 2. What every running Showdown pool would start at, and none of them locked. Reads only.
-- SELECT p.pool_id, league_pool_chips(p.pool_id) FROM pools p WHERE p.league_mode = 'showdown' AND p.archived_at IS NULL;
--
-- 3. Only the service role (and the owner). expect: two rows, no anon, no authenticated.
-- SELECT proname, proacl FROM pg_proc WHERE proname IN ('league_pool_chips', 'league_set_pool_chips');
--
-- 4. Both notices. expect: two rows, live.
-- SELECT type_key, status, channels FROM notification_types WHERE type_key IN ('chips_on', 'chips_off');
