-- =============================================================
-- 238: THREE CHIPS
-- =============================================================
-- Showdown members get three chips for each half of the season, one of each, one per matchweek:
--
--   stakes  Double Stakes  win the duel and it pays 1,000; draw or lose it and it pays nothing
--   room    Take the Room  your duel score is the pool's middle score instead of your own picks
--   call    The Call-Out   one match counts double for whichever of the two did better on it
--
-- A chip is played between the reveal and the moment picks lock, and it is final. It comes back, unused,
-- when it could not have done anything: the opponent left, the called match moved or had no result, or
-- the opponent made no picks. Only the duel feels a chip: nobody's own picks, places in the week or
-- season total from picks ever change.
--
-- EVERYTHING HERE IS OFF. A pool has chips from the matchweek in `pools.league_chips_from`, and it is NULL
-- for every pool until 239 gives admins the switch. With it NULL every duel settles exactly as it did.
--
--   1. The switch's three columns, which only the server may write.
--   2. league_duel_chips: every chip ever played.
--   3. What a chip needs to know: the half, the room, what has to come back, the score.
--   4. league_play_duel_chip: the only way a chip is played.
--   5. league_score_duels settles from that same score.         (last defined in 237)
--   6. The Form tab shows that same score during the matches.   (last defined in 237)
--   7. Won Ugly is for your own picks, not the room's.          (last defined in 237)
--   8. A job, every minute: chips that come back.
--
-- NOT APPLIED. Just before applying, md5(prosrc) in production must be
--     league_score_duels   0bc98b0cba865749c5de7874addaf422
--     league_entry_form    64a3fd7271337a7d2d1a093ae53b5359
--     league_trophies_won  f4650281fd239424d77532b4c25db3df
-- Apply it before the website that reads it. The website that is live now does not mind it.
--
-- Tests: bash scripts/sql/showdown/run.sh 237 238
--
-- UNDO: put the website back first, and turn chips off in every pool. Then the steps in
-- scripts/sql/showdown/238_undo.sql, in one transaction. ⚠ It forgets every chip ever played. The points
-- already paid for them stay.
-- =============================================================

BEGIN;

SET LOCAL lock_timeout = '3s';

-- ---------------------------------------------------------------- 1. the switch
ALTER TABLE public.pools
  ADD COLUMN league_chips_from   integer,
  ADD COLUMN league_chips_set_at timestamptz,
  ADD COLUMN league_chips_set_by uuid REFERENCES public.users(user_id) ON DELETE SET NULL,
  ADD CONSTRAINT pools_chips_are_for_showdown
    CHECK (league_chips_from IS NULL OR (league_chips_from >= 1 AND league_mode IS NOT DISTINCT FROM 'showdown'));

COMMENT ON COLUMN public.pools.league_chips_from IS
  'The first matchweek with chips in this Showdown pool. NULL is off. Written by the server only (pools_guard_chips). Migration 238.';
COMMENT ON COLUMN public.pools.league_chips_set_at IS
  'When an admin turned chips on. NULL for a pool that was created with them. Migration 238.';
COMMENT ON COLUMN public.pools.league_chips_set_by IS
  'The admin who turned chips on. Migration 238.';

-- An admin may UPDATE their pool's row directly, so without this they could set the switch past every rule
-- the server checks. Same shape as guard_pool_design (217).
CREATE FUNCTION public.guard_pool_chips()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER          -- current_user must be the caller's role (see 152, 154)
SET search_path = public
AS $fn$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.league_chips_from IS NULL AND NEW.league_chips_set_at IS NULL AND NEW.league_chips_set_by IS NULL THEN
      RETURN NEW;
    END IF;
  ELSIF (NEW.league_chips_from, NEW.league_chips_set_at, NEW.league_chips_set_by)
        IS NOT DISTINCT FROM
        (OLD.league_chips_from, OLD.league_chips_set_at, OLD.league_chips_set_by) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'pools: chips are turned on by the server only' USING ERRCODE = '42501';
END;
$fn$;

COMMENT ON FUNCTION public.guard_pool_chips() IS
  'pools.league_chips_*: never set or changed by an end-user role. Migration 238.';

CREATE TRIGGER pools_guard_chips
  BEFORE INSERT OR UPDATE OF league_chips_from, league_chips_set_at, league_chips_set_by
  ON public.pools
  FOR EACH ROW EXECUTE FUNCTION public.guard_pool_chips();

-- ---------------------------------------------------------------- 2. the chips
CREATE TABLE public.league_duel_chips (
  chip_id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  duel_id          uuid        NOT NULL REFERENCES public.league_duels(duel_id) ON DELETE CASCADE,
  pool_id          uuid        NOT NULL REFERENCES public.pools(pool_id) ON DELETE CASCADE,
  matchweek_number integer     NOT NULL,
  half             smallint    NOT NULL,
  entry_id         uuid        NOT NULL REFERENCES public.pool_entries(entry_id) ON DELETE CASCADE,
  chip             text        NOT NULL,
  fixture_id       uuid        REFERENCES public.league_fixtures(fixture_id) ON DELETE CASCADE,
  played_at        timestamptz NOT NULL DEFAULT now(),
  picks_checked_at timestamptz,
  returned_at      timestamptz,
  returned_reason  text,
  effect           integer,
  effect_entry     uuid        REFERENCES public.pool_entries(entry_id) ON DELETE SET NULL,
  settled_at       timestamptz,
  CONSTRAINT duel_chip_half_ck     CHECK (half IN (1, 2)),
  CONSTRAINT duel_chip_ck          CHECK (chip IN ('stakes', 'room', 'call')),
  CONSTRAINT duel_chip_match_ck    CHECK ((chip = 'call') = (fixture_id IS NOT NULL)),
  CONSTRAINT duel_chip_reason_ck   CHECK (returned_reason IN ('opponent_left', 'match_moved', 'opponent_no_picks', 'no_result')),
  CONSTRAINT duel_chip_returned_ck CHECK ((returned_at IS NULL) = (returned_reason IS NULL)),
  CONSTRAINT duel_chip_settled_ck  CHECK (settled_at IS NULL OR (returned_at IS NULL AND effect IS NOT NULL))
);

COMMENT ON TABLE public.league_duel_chips IS
  'Every Showdown chip played. One that came back keeps its row, with returned_at. Written only by '
  'league_play_duel_chip, league_return_duel_chips and league_score_duels. Migration 238.';
COMMENT ON COLUMN public.league_duel_chips.picks_checked_at IS
  'When it was looked at whether the opponent had made any picks: once, after picks lock. Migration 238.';
COMMENT ON COLUMN public.league_duel_chips.effect IS
  'What it did, kept when the duel settles. stakes: the points paid. room: the score used. call: the bonus points, '
  'which went to effect_entry. Migration 238.';

-- The rules a member could break by tapping twice, on two phones, or together with their opponent.
CREATE UNIQUE INDEX duel_chip_one_a_week     ON public.league_duel_chips (entry_id, matchweek_number) WHERE returned_at IS NULL;
CREATE UNIQUE INDEX duel_chip_one_of_each    ON public.league_duel_chips (entry_id, half, chip)       WHERE returned_at IS NULL;
CREATE UNIQUE INDEX duel_chip_one_call_match ON public.league_duel_chips (duel_id, fixture_id)        WHERE returned_at IS NULL;
CREATE INDEX league_duel_chips_pool_week     ON public.league_duel_chips (pool_id, matchweek_number);

-- Whoever may see the duel may see the chips in it. Nobody writes here but the functions below.
ALTER TABLE public.league_duel_chips ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.league_duel_chips FROM anon, authenticated;
GRANT SELECT ON public.league_duel_chips TO authenticated;
CREATE POLICY "Members see the chips in a duel they can see"
  ON public.league_duel_chips FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.league_duels d WHERE d.duel_id = league_duel_chips.duel_id));

-- Tells the open screens to look again. ⚠ The matchweek and nothing else: a name or a chip in here would
-- reach a member who has not watched that week's walk-out.
CREATE FUNCTION public.broadcast_duel_chip()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  PERFORM realtime.send(jsonb_build_object('matchweek', NEW.matchweek_number), 'duel_chip',
                        'pool:' || NEW.pool_id || ':leaderboard', true);
  RETURN NULL;
END;
$fn$;

CREATE TRIGGER league_duel_chip_played
  AFTER INSERT ON public.league_duel_chips
  FOR EACH ROW EXECUTE FUNCTION public.broadcast_duel_chip();
CREATE TRIGGER league_duel_chip_returned
  AFTER UPDATE OF returned_at ON public.league_duel_chips
  FOR EACH ROW WHEN (OLD.returned_at IS NULL AND NEW.returned_at IS NOT NULL)
  EXECUTE FUNCTION public.broadcast_duel_chip();

-- ---------------------------------------------------------------- 3. what a chip needs to know
CREATE FUNCTION public.league_season_half(p_season_id uuid, p_matchweek integer)
RETURNS smallint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT (CASE WHEN p_matchweek * 2 <= s.matchweek_count THEN 1 ELSE 2 END)::smallint
    FROM league_seasons s
   WHERE s.season_id = p_season_id;
$fn$;

COMMENT ON FUNCTION public.league_season_half(uuid, integer) IS
  'Which half of its season a matchweek is in: 1–19 and 20–38, or 1–17 and 18–34. Migration 238.';

CREATE FUNCTION public.league_room_score(p_pool_id uuid, p_matchweek integer)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  -- ⚠ The same people and the same rounding as league_matchweek_series (124): it is the number members
  -- already see as the pool's middle score. 238_test.sql compares the two.
  SELECT COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY w.pts)::int, 0)
    FROM (SELECT SUM(s.total_points)::int AS pts
            FROM league_match_scores s
            JOIN pool_entries pe ON pe.entry_id = s.entry_id
           WHERE s.pool_id = p_pool_id AND s.matchweek_number = p_matchweek
             AND pe.member_id IS NOT NULL AND pe.retired_at IS NULL
           GROUP BY s.entry_id) w;
$fn$;

COMMENT ON FUNCTION public.league_room_score(uuid, integer) IS
  'The pool''s middle score in a matchweek, which Take the Room plays with. 0 when nobody has scored. Migration 238.';

CREATE FUNCTION public.league_return_duel_chips(p_pool_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_returned integer;
BEGIN
  -- ⚠ The job looks at every pool at once, and must never make a settling matchweek wait for it: each could
  -- hold a chip the other needs, and Postgres would cancel one of them. It gives up at once and is back in a
  -- minute. For one pool this waits its turn.
  IF p_pool_id IS NULL THEN
    PERFORM set_config('lock_timeout', '200ms', true);
  END IF;

  WITH looked_at AS (
    SELECT c.chip_id, now_due.picks AS picks_due,
           CASE WHEN foe.retired_at IS NOT NULL THEN 'opponent_left'
                WHEN f.matchweek_id <> m.matchweek_id THEN 'match_moved'
                WHEN now_due.picks AND c.chip IN ('stakes', 'call')
                     -- Taking the room is playing: it needs no picks.
                     AND NOT EXISTS (SELECT 1 FROM league_duel_chips r
                                      WHERE r.duel_id = c.duel_id AND r.entry_id = foe.entry_id
                                        AND r.chip = 'room' AND r.returned_at IS NULL)
                     AND NOT EXISTS (SELECT 1 FROM league_predictions p
                                       JOIN league_fixtures g ON g.fixture_id = p.fixture_id
                                      WHERE p.entry_id = foe.entry_id AND g.matchweek_id = m.matchweek_id)
                THEN 'opponent_no_picks' END AS reason
      FROM league_duel_chips c
      JOIN league_duels d ON d.duel_id = c.duel_id AND d.settled_at IS NULL
      JOIN pools po ON po.pool_id = c.pool_id
      JOIN league_matchweeks m ON m.season_id = po.league_season_id AND m.matchweek_number = c.matchweek_number
      JOIN pool_entries foe ON foe.entry_id = CASE WHEN c.entry_id = d.entry_a THEN d.entry_b ELSE d.entry_a END
      LEFT JOIN league_fixtures f ON f.fixture_id = c.fixture_id
      -- Ten seconds, because the job and the lock land on the same second and a pick sent just in time may
      -- still be saving.
     CROSS JOIN LATERAL (SELECT c.picks_checked_at IS NULL
                                AND COALESCE(m.lock_at <= now() - interval '10 seconds', false) AS picks) now_due
     WHERE c.returned_at IS NULL AND c.settled_at IS NULL
       AND (p_pool_id IS NULL OR c.pool_id = p_pool_id)
  ),
  -- In one fixed order, so two of these at the same moment cannot block each other.
  held AS (
    SELECT c.chip_id, l.reason, l.picks_due
      FROM league_duel_chips c
      JOIN looked_at l ON l.chip_id = c.chip_id
     WHERE (l.reason IS NOT NULL OR l.picks_due) AND c.returned_at IS NULL AND c.settled_at IS NULL
     ORDER BY c.chip_id
       FOR UPDATE OF c
  ),
  done AS (
    UPDATE league_duel_chips c
       SET returned_at      = CASE WHEN h.reason IS NOT NULL THEN now() END,
           returned_reason  = h.reason,
           picks_checked_at = CASE WHEN h.picks_due THEN now() ELSE c.picks_checked_at END
      FROM held h
     WHERE c.chip_id = h.chip_id
    RETURNING c.returned_at
  )
  SELECT count(*) INTO v_returned FROM done WHERE returned_at IS NOT NULL;
  RETURN v_returned;
EXCEPTION WHEN lock_not_available THEN
  IF p_pool_id IS NULL THEN RETURN 0; END IF;
  RAISE;
END;
$fn$;

COMMENT ON FUNCTION public.league_return_duel_chips(uuid) IS
  'Gives back the chips that cannot do anything: the opponent left, the called match moved to another matchweek, or '
  'the opponent made no picks (asked once, after picks lock). Runs every minute, before a chip is played and before a '
  'duel settles. A called match with no result comes back at settlement instead. Migration 238.';

CREATE FUNCTION public.league_duel_scores(p_pool_id uuid, p_matchweek integer)
RETURNS TABLE (
  duel_id uuid, entry_a uuid, entry_b uuid,
  picks_a integer, room_a integer, call_a integer, score_a integer, effect_a integer, effect_entry_a uuid,
  picks_b integer, room_b integer, call_b integer, score_b integer, effect_b integer, effect_entry_b uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH duels AS (
    SELECT d.duel_id, d.entry_a, d.entry_b, d.accuracy_a, d.accuracy_b, d.settled_at IS NOT NULL AS settled
      FROM league_duels d
     WHERE d.pool_id = p_pool_id AND d.matchweek_number = p_matchweek
  ),
  week AS (
    SELECT s.entry_id, SUM(s.total_points)::int AS pts
      FROM league_match_scores s
     WHERE s.pool_id = p_pool_id AND s.matchweek_number = p_matchweek
     GROUP BY s.entry_id
  ),
  -- What each chip is doing now. Once its duel is settled, what it did.
  chips AS (
    SELECT c.duel_id, c.entry_id, c.chip,
           CASE WHEN d.settled        THEN c.effect
                WHEN c.chip = 'room'  THEN (SELECT league_room_score(p_pool_id, p_matchweek))
                WHEN c.chip = 'call'
                 AND on_it.scores > 0 THEN CASE WHEN on_it.a = on_it.b THEN 0 ELSE GREATEST(on_it.a, on_it.b) END
                END AS effect,
           CASE WHEN d.settled         THEN c.effect_entry
                WHEN on_it.a > on_it.b THEN d.entry_a
                WHEN on_it.b > on_it.a THEN d.entry_b END AS effect_entry
      FROM league_duel_chips c
      JOIN duels d ON d.duel_id = c.duel_id
     CROSS JOIN LATERAL (
        -- A match left blank is worth 0, like a wrong pick.
        SELECT count(*) AS scores,
               COALESCE(max(s.total_points) FILTER (WHERE s.entry_id = d.entry_a), 0) AS a,
               COALESCE(max(s.total_points) FILTER (WHERE s.entry_id = d.entry_b), 0) AS b
          FROM league_match_scores s
         WHERE s.fixture_id = c.fixture_id AND s.entry_id IN (d.entry_a, d.entry_b)) on_it
     WHERE c.pool_id = p_pool_id AND c.matchweek_number = p_matchweek AND c.returned_at IS NULL
  ),
  parts AS (
    SELECT d.duel_id, x.side, d.settled, x.stored,
           COALESCE((SELECT w.pts FROM week w WHERE w.entry_id = x.entry_id), 0) AS picks,
           (SELECT c.effect FROM chips c
             WHERE c.duel_id = d.duel_id AND c.entry_id = x.entry_id AND c.chip = 'room') AS room,
           COALESCE((SELECT SUM(c.effect)::int FROM chips c
                      WHERE c.duel_id = d.duel_id AND c.chip = 'call' AND c.effect_entry = x.entry_id), 0) AS call,
           mine.effect, mine.effect_entry
      FROM duels d
     CROSS JOIN LATERAL (VALUES ('a', d.entry_a, d.accuracy_a), ('b', d.entry_b, d.accuracy_b)) AS x(side, entry_id, stored)
      LEFT JOIN chips mine ON mine.duel_id = d.duel_id AND mine.entry_id = x.entry_id
     WHERE x.entry_id IS NOT NULL
  ),
  sides AS (
    SELECT p.duel_id, p.side, p.room, p.call, p.effect, p.effect_entry,
           -- A settled score stands even when a result is corrected later, so its parts still add up to it.
           CASE WHEN p.settled AND p.room IS NULL THEN p.stored - p.call ELSE p.picks END AS picks,
           CASE WHEN p.settled THEN p.stored ELSE COALESCE(p.room, p.picks) + p.call END AS score
      FROM parts p
  )
  SELECT d.duel_id, d.entry_a, d.entry_b,
         a.picks, a.room, a.call, a.score, a.effect, a.effect_entry,
         b.picks, b.room, b.call, b.score, b.effect, b.effect_entry
    FROM duels d
    JOIN sides a ON a.duel_id = d.duel_id AND a.side = 'a'
    LEFT JOIN sides b ON b.duel_id = d.duel_id AND b.side = 'b';
$fn$;

COMMENT ON FUNCTION public.league_duel_scores(uuid, integer) IS
  'Every duel''s score in a matchweek, with the chips in it and what each part of it is. ⚠ The one place a duel score is '
  'worked out: settlement, the live score and the Form tab all read it. Migration 238.';

-- ---------------------------------------------------------------- 4. playing one
CREATE FUNCTION public.league_play_duel_chip(
  p_duel_id uuid, p_entry_id uuid, p_user_id uuid, p_chip text, p_fixture_number integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_duel    league_duels%ROWTYPE;
  v_pool    record;
  v_week    record;
  v_foe     uuid;
  v_half    smallint;
  v_fixture uuid;
  v_rule    text;
BEGIN
  IF p_chip IS NULL OR p_chip NOT IN ('stakes', 'room', 'call') THEN
    RAISE EXCEPTION 'there is no chip called %', p_chip USING ERRCODE = '22023';
  END IF;

  -- One at a time on a duel. Everything below is read after the wait.
  SELECT * INTO v_duel FROM league_duels WHERE duel_id = p_duel_id FOR NO KEY UPDATE;
  IF NOT FOUND
     OR (p_entry_id = v_duel.entry_a OR p_entry_id = v_duel.entry_b) IS NOT TRUE
     OR NOT EXISTS (SELECT 1 FROM pool_entries e
                      JOIN pool_members pm ON pm.member_id = e.member_id
                     WHERE e.entry_id = p_entry_id AND e.retired_at IS NULL
                       AND pm.pool_id = v_duel.pool_id AND pm.user_id = p_user_id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_your_entry');
  END IF;

  PERFORM league_return_duel_chips(v_duel.pool_id);

  SELECT p.league_season_id AS season_id, p.league_mode AS mode, p.league_chips_from AS chips_from
    INTO v_pool FROM pools p WHERE p.pool_id = v_duel.pool_id;
  SELECT m.matchweek_id, m.lock_at INTO v_week
    FROM league_matchweeks m
   WHERE m.season_id = v_pool.season_id AND m.matchweek_number = v_duel.matchweek_number;

  -- The same play again, because the first answer never arrived. It worked, even if picks have locked since.
  IF EXISTS (SELECT 1 FROM league_duel_chips c
               LEFT JOIN league_fixtures f ON f.fixture_id = c.fixture_id
              WHERE c.duel_id = p_duel_id AND c.entry_id = p_entry_id AND c.chip = p_chip AND c.returned_at IS NULL
                AND (p_chip <> 'call' OR f.fixture_number = p_fixture_number)) THEN
    RETURN jsonb_build_object('ok', true);
  END IF;

  IF v_pool.mode IS DISTINCT FROM 'showdown' OR v_pool.chips_from IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'chips_off');
  END IF;
  IF v_duel.matchweek_number < v_pool.chips_from THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_started');
  END IF;
  IF v_duel.drawn_at IS NULL AND NOT league_duel_is_revealed(v_duel.pool_id, v_duel.matchweek_number) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'sealed');
  END IF;
  -- ⚠ The clock, not now(): now() is when this began, which may be before the wait above.
  IF v_duel.settled_at IS NOT NULL OR COALESCE(v_week.lock_at <= clock_timestamp(), true) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'closed');
  END IF;

  v_foe := CASE WHEN p_entry_id = v_duel.entry_a THEN v_duel.entry_b ELSE v_duel.entry_a END;
  IF NOT EXISTS (SELECT 1 FROM pool_entries e WHERE e.entry_id = v_foe AND e.retired_at IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_opponent');
  END IF;

  v_half := league_season_half(v_pool.season_id, v_duel.matchweek_number);
  IF EXISTS (SELECT 1 FROM league_duel_chips c
              WHERE c.entry_id = p_entry_id AND c.matchweek_number = v_duel.matchweek_number AND c.returned_at IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_played');
  END IF;
  IF EXISTS (SELECT 1 FROM league_duel_chips c
              WHERE c.entry_id = p_entry_id AND c.half = v_half AND c.chip = p_chip AND c.returned_at IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'used_this_half');
  END IF;

  IF p_chip = 'room' AND (SELECT count(DISTINCT e.member_id) FROM pool_entries e
                           WHERE e.pool_id = v_duel.pool_id AND e.member_id IS NOT NULL AND e.retired_at IS NULL) < 4 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'needs_four');
  END IF;

  IF p_chip = 'call' THEN
    IF p_fixture_number IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'pick_a_match');
    END IF;
    SELECT f.fixture_id INTO v_fixture
      FROM league_fixtures f
     WHERE f.matchweek_id = v_week.matchweek_id AND f.fixture_number = p_fixture_number AND f.status = 'scheduled';
    IF v_fixture IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'wrong_match');
    END IF;
    IF EXISTS (SELECT 1 FROM league_duel_chips c
                WHERE c.duel_id = p_duel_id AND c.fixture_id = v_fixture AND c.returned_at IS NULL) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'match_taken');
    END IF;
  END IF;

  BEGIN
    INSERT INTO league_duel_chips (duel_id, pool_id, matchweek_number, half, entry_id, chip, fixture_id)
    VALUES (p_duel_id, v_duel.pool_id, v_duel.matchweek_number, v_half, p_entry_id, p_chip, v_fixture);
  EXCEPTION WHEN unique_violation THEN
    -- The same member in two matchweeks at once: two duels, so the wait above does not cover it.
    GET STACKED DIAGNOSTICS v_rule = CONSTRAINT_NAME;
    RETURN jsonb_build_object('ok', false, 'reason',
      CASE v_rule WHEN 'duel_chip_one_a_week'     THEN 'already_played'
                  WHEN 'duel_chip_one_of_each'    THEN 'used_this_half'
                  WHEN 'duel_chip_one_call_match' THEN 'match_taken' END);
  END;
  RETURN jsonb_build_object('ok', true);
END;
$fn$;

COMMENT ON FUNCTION public.league_play_duel_chip(uuid, uuid, uuid, text, integer) IS
  'Plays a chip, or says why it cannot be: {ok:true} or {ok:false, reason}. ⚠ The only way a chip is played, and the '
  'server must pass the signed-in person as p_user_id. Service role only. Migration 238.';

-- ---------------------------------------------------------------- 5. settling a duel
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

  -- The duels first, then their chips: the same order league_play_duel_chip takes them in, so the two
  -- can wait for each other but never both at once.
  PERFORM 1 FROM league_duels
    WHERE pool_id = p_pool_id AND matchweek_number = p_matchweek_number AND settled_at IS NULL
    ORDER BY duel_id FOR NO KEY UPDATE;
  PERFORM league_return_duel_chips(p_pool_id);

  -- Only now is it certain that a called match will not be played in this matchweek.
  UPDATE league_duel_chips c
     SET returned_at = now(), returned_reason = 'no_result'
    FROM league_fixtures f, league_duels d
   WHERE c.pool_id = p_pool_id AND c.matchweek_number = p_matchweek_number
     AND c.returned_at IS NULL AND c.settled_at IS NULL
     AND d.duel_id = c.duel_id AND d.settled_at IS NULL
     AND f.fixture_id = c.fixture_id AND NOT (f.is_completed AND f.status = 'completed');

  -- The score comes from league_duel_scores, which is also what the screens show during the matches.
  WITH acc AS MATERIALIZED (
    SELECT s.duel_id, s.score_a AS a, s.score_b AS b,
           s.effect_a, s.effect_entry_a, s.effect_b, s.effect_entry_b,
           -- 134. Who is still in the pool. A duel names two entries and
           -- either can have walked away between the draw and the whistle.
           EXISTS (SELECT 1 FROM pool_entries pe
                    WHERE pe.entry_id = s.entry_a AND pe.retired_at IS NOT NULL) AS a_gone,
           EXISTS (SELECT 1 FROM pool_entries pe
                    WHERE pe.entry_id = s.entry_b AND pe.retired_at IS NOT NULL) AS b_gone,
           EXISTS (SELECT 1 FROM league_duel_chips c WHERE c.duel_id = s.duel_id AND c.entry_id = s.entry_a
                      AND c.chip = 'stakes' AND c.returned_at IS NULL) AS stakes_a,
           EXISTS (SELECT 1 FROM league_duel_chips c WHERE c.duel_id = s.duel_id AND c.entry_id = s.entry_b
                      AND c.chip = 'stakes' AND c.returned_at IS NULL) AS stakes_b
      FROM league_duel_scores(p_pool_id, p_matchweek_number) s
      JOIN league_duels d ON d.duel_id = s.duel_id AND d.settled_at IS NULL
  ),
  settled AS (
    UPDATE league_duels d
       SET accuracy_a = acc.a,
           accuracy_b = acc.b,
           -- 500 / 250 / 0: half a perfect matchweek for a win, a quarter for a tie. These are
           -- LEADERBOARD points: league_finalize_ranks below adds them to what your picking scored.
           --
           -- A BYE IS WORTH A TIE (100). No opponent, so no defeat. A RETIRED OPPONENT IS A BYE, NOT A
           -- WIN (134): beating a ghost would be an advantage decided by an admin, not by football. Whoever
           -- left takes 0, and is on no leaderboard.
           --
           -- 238. DOUBLE STAKES pays its caller 1,000 for a win and nothing for a draw or a loss. The
           -- opponent is paid as in any other duel.
           points_a = CASE WHEN acc.a_gone THEN 0
                           WHEN acc.b IS NULL OR acc.b_gone THEN 250
                           WHEN acc.a > acc.b THEN CASE WHEN acc.stakes_a THEN 1000 ELSE 500 END
                           WHEN acc.a = acc.b THEN CASE WHEN acc.stakes_a THEN 0 ELSE 250 END
                           ELSE 0 END,
           points_b = CASE WHEN acc.b IS NULL THEN NULL
                           WHEN acc.b_gone THEN 0
                           WHEN acc.a_gone THEN 250
                           WHEN acc.b > acc.a THEN CASE WHEN acc.stakes_b THEN 1000 ELSE 500 END
                           WHEN acc.a = acc.b THEN CASE WHEN acc.stakes_b THEN 0 ELSE 250 END
                           ELSE 0 END,
           -- 237. Who won, said once, here. Nothing else may work it out from the points.
           result = CASE WHEN acc.b IS NULL OR acc.a_gone OR acc.b_gone THEN 'none'
                         WHEN acc.a > acc.b THEN 'a'
                         WHEN acc.a = acc.b THEN 'draw'
                         ELSE 'b' END,
           settled_at = now()
      FROM acc
     WHERE d.duel_id = acc.duel_id
    RETURNING d.duel_id, d.entry_a, d.points_a, d.points_b
  ),
  -- What each chip did, kept for good: the room moves when somebody leaves, a decided duel does not.
  kept AS (
    UPDATE league_duel_chips c
       SET effect = CASE WHEN c.chip = 'stakes' THEN CASE WHEN c.entry_id = d.entry_a THEN d.points_a ELSE d.points_b END
                         ELSE COALESCE(CASE WHEN c.entry_id = d.entry_a THEN acc.effect_a ELSE acc.effect_b END, 0) END,
           effect_entry = CASE WHEN c.chip = 'call'
                               THEN CASE WHEN c.entry_id = d.entry_a THEN acc.effect_entry_a ELSE acc.effect_entry_b END END,
           settled_at = now()
      FROM settled d JOIN acc ON acc.duel_id = d.duel_id
     WHERE c.duel_id = d.duel_id AND c.returned_at IS NULL
  )
  SELECT count(*) INTO v_settled FROM settled;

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

-- ---------------------------------------------------------------- 6. the Form tab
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
           CASE WHEN d.entry_a = p_entry_id THEN s.score_a ELSE s.score_b END AS my_score,
           CASE WHEN d.entry_a = p_entry_id THEN s.score_b ELSE s.score_a END AS foe_score
      FROM league_duels d
      LEFT JOIN weeks w ON w.n = d.matchweek_number
      -- 238. During the matches, the score with the chips in it, as the Duel tab shows it.
      LEFT JOIN LATERAL (
        SELECT d.accuracy_a AS score_a, d.accuracy_b AS score_b WHERE d.settled_at IS NOT NULL
        UNION ALL
        SELECT x.score_a, x.score_b FROM league_duel_scores(p_pool_id, d.matchweek_number) x
         WHERE d.settled_at IS NULL AND w.n IS NOT NULL AND x.duel_id = d.duel_id
      ) s ON true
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
             'yours', COALESCE(d.my_score, 0),
             'theirs', CASE WHEN d.foe IS NOT NULL THEN COALESCE(d.foe_score, 0) END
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

-- ---------------------------------------------------------------- 7. trophies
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
     -- 238. Not when the room's score won it: their own picks did not.
     WHERE NOT EXISTS (SELECT 1 FROM league_duel_chips c
                        WHERE c.entry_id = d.me AND c.matchweek_number = p_matchweek
                          AND c.chip = 'room' AND c.returned_at IS NULL)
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

-- Supabase opens every new function to everybody. These are for the server.
REVOKE ALL ON FUNCTION
  public.guard_pool_chips(), public.broadcast_duel_chip(),
  public.league_season_half(uuid, integer), public.league_room_score(uuid, integer),
  public.league_return_duel_chips(uuid), public.league_duel_scores(uuid, integer),
  public.league_play_duel_chip(uuid, uuid, uuid, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.league_season_half(uuid, integer), public.league_room_score(uuid, integer),
  public.league_return_duel_chips(uuid), public.league_duel_scores(uuid, integer),
  public.league_play_duel_chip(uuid, uuid, uuid, text, integer)
  TO service_role;

COMMIT;

-- ---------------------------------------------------------------- 8. the job
-- Outside the transaction like 135, 161, 164 and 225. Pure SQL: no HTTP, no secret, and nobody is told anything.
DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job j WHERE j.jobname = 'league-duel-chips') THEN
    PERFORM cron.unschedule('league-duel-chips');
  END IF;
  PERFORM cron.schedule('league-duel-chips', '* * * * *', $job$SELECT public.league_return_duel_chips()$job$);
END
$cron$;

-- =============================================================
-- VERIFY — run after applying.
-- =============================================================
-- 1. Off everywhere, and nothing played. expect: 0, 0.
-- SELECT (SELECT count(*) FROM pools WHERE league_chips_from IS NOT NULL), (SELECT count(*) FROM league_duel_chips);
--
-- 2. Only the service role (and the owner). expect: eight rows, no anon, no authenticated.
-- SELECT proname, proacl FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname IN
--   ('league_season_half', 'league_room_score', 'league_return_duel_chips', 'league_duel_scores', 'league_play_duel_chip',
--    'league_score_duels', 'league_entry_form', 'league_trophies_won');
--
-- 3. Every settled duel still reads back as it was stored. expect: 0.
-- SELECT count(*) FROM (SELECT DISTINCT pool_id, matchweek_number FROM league_duels WHERE settled_at IS NOT NULL) w
--   CROSS JOIN LATERAL league_duel_scores(w.pool_id, w.matchweek_number) s
--   JOIN league_duels d ON d.duel_id = s.duel_id AND d.settled_at IS NOT NULL
--  WHERE (s.score_a, s.score_b) IS DISTINCT FROM (d.accuracy_a, d.accuracy_b);
