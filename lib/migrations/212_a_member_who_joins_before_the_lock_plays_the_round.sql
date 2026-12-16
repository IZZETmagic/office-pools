-- =============================================================
-- 212 — A MEMBER WHO JOINS BEFORE THE LOCK PLAYS THE ROUND
-- =============================================================
-- Fix 5 of drafts/2026-12-15_five_red_fixes_plan.md (the second full review,
-- finding R4-02 in drafts/2026-12-13_full_code_review.md).
--
-- THE RULE (Ryan, 2026-12-15)
-- ---------------------------
-- "A late joiner enters the NEXT round, never the one running" stands, and
-- "running" now has a precise meaning: the round's FIRST matchweek has LOCKED
-- (`league_matchweeks.lock_at`, one hour before that matchweek's first kickoff
-- — the same moment picks close). Join before that lock and you are in the
-- round and can pick. Join after it and you wait for the next round. Before
-- the lock nobody has spent a club, so there is no advantage to protect.
--
-- WHAT WAS WRONG
-- --------------
-- `league_lms_open_round` (087) writes the survivor list ONCE, when the round
-- opens — for round 1, the moment the pool is created. Nothing ran on join.
-- So anyone joining between the pool's creation and the first lock was out of
-- round 1 with no way in. Worse, `enforce_lms_pick_before_lock` only refused an
-- entry whose survivor row said "eliminated"; an entry with NO row passed, so:
--   * the website showed the newcomer the club grid and "Locked in";
--   * the trigger stored the pick;
--   * `league_lms_settle` judges survivors only, so the pick was never judged.
-- 68CH7AS2 (created 2026-09-12; MW5 locked 2026-09-18 18:00): two members
-- joined on 09-16 and 09-17, picked, and were never in round 1. The repair of
-- that pool is a separate, data-only step (its own yes), not this migration.
--
-- WHAT THIS DOES
-- --------------
-- 1. `lms_entry_joins_open_round` — AFTER INSERT on `pool_entries`. If the
--    entry's pool is Last Man Standing, has an open round, and that round's
--    first matchweek has not locked, the entry joins the round's survivors.
--    A database trigger, so it covers every door: website join, app join, an
--    admin adding an entry, a second entry. `ON CONFLICT DO NOTHING` makes it
--    safe beside `league_lms_open_round`, which may insert the same row.
--    A NULL `lock_at` counts as not locked, exactly as the pick trigger treats
--    it, so the two can never disagree about whether a round is still open.
-- 2. `enforce_lms_pick_before_lock` — rebuilt from its LIVE source
--    (md5 0e741d2223c4f4ff93be5d5493c48cf9, last written by 103) with one
--    change: an entry with NO survivor row in the round is refused, silently,
--    like "already out". The write path reads back and explains.
--    The trigger still fires only on INSERT and on UPDATE OF club_id,
--    matchweek_number, so the settle step's own write of `result`,
--    `settled_at` and `fixture_id` is untouched (the 088 lesson).
--
-- Neither function sends anything: no notice, email or push is queued here.
-- =============================================================

BEGIN;

-- 1. Joining before the first lock puts you in the round -----------------------
CREATE OR REPLACE FUNCTION public.lms_entry_joins_open_round()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_pool    uuid;
  v_mode    text;
  v_season  uuid;
  v_round   uuid;
  v_first   integer;
  v_lock    timestamptz;
BEGIN
  IF NEW.retired_at IS NOT NULL THEN
    RETURN NULL;
  END IF;

  -- pool_id is filled by trg_fill_pool_entry_identity (BEFORE INSERT); the
  -- membership is the fallback, and the authority if the two ever differ.
  SELECT pm.pool_id INTO v_pool FROM pool_members pm WHERE pm.member_id = NEW.member_id;
  v_pool := COALESCE(v_pool, NEW.pool_id);
  IF v_pool IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT p.league_mode, p.league_season_id INTO v_mode, v_season
    FROM pools p WHERE p.pool_id = v_pool;
  IF v_mode IS DISTINCT FROM 'last_man_standing' OR v_season IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT r.round_id, r.first_matchweek INTO v_round, v_first
    FROM league_lms_rounds r
   WHERE r.pool_id = v_pool AND r.last_matchweek IS NULL;
  IF v_round IS NULL THEN
    RETURN NULL;   -- no open round yet: league_lms_open_round will take everyone
  END IF;

  SELECT mw.lock_at INTO v_lock
    FROM league_matchweeks mw
   WHERE mw.season_id = v_season AND mw.matchweek_number = v_first;

  -- Same test as the pick trigger: locked means lock_at has passed.
  IF v_lock IS NOT NULL AND v_lock <= now() THEN
    RETURN NULL;   -- the round is running: this entry waits for the next one
  END IF;

  INSERT INTO league_lms_survivors (round_id, entry_id)
  VALUES (v_round, NEW.entry_id)
  ON CONFLICT DO NOTHING;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.lms_entry_joins_open_round() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_lms_entry_joins_open_round ON public.pool_entries;
CREATE TRIGGER trg_lms_entry_joins_open_round
  AFTER INSERT ON public.pool_entries
  FOR EACH ROW EXECUTE FUNCTION public.lms_entry_joins_open_round();

-- 2. No pick from an entry that is not in the round -----------------------------
CREATE OR REPLACE FUNCTION public.enforce_lms_pick_before_lock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_season   uuid;
  v_lock     timestamptz;
  v_open_id  uuid;
  v_open     integer;
  v_out      integer;
  v_club_ok  boolean;
  v_plays    boolean;
BEGIN
  SELECT po.league_season_id
    INTO v_season
    FROM league_lms_rounds r
    JOIN pools po ON po.pool_id = r.pool_id
   WHERE r.round_id = NEW.round_id;

  IF v_season IS NULL THEN
    RETURN NULL;
  END IF;

  -- Matchweek level, NOT fixture level. This is the difference between a
  -- Saturday picker and a Sunday picker who has already seen Saturday.
  SELECT mw.lock_at INTO v_lock
    FROM league_matchweeks mw
   WHERE mw.season_id = v_season AND mw.matchweek_number = NEW.matchweek_number;

  IF v_lock IS NOT NULL AND v_lock <= now() THEN
    RETURN NULL;
  END IF;

  -- Only the open matchweek accepts a pick, matching migration 058. Working
  -- ahead would let somebody bank twenty clubs before a ball is kicked.
  -- Via the shared function, for the reason in the header.
  v_open_id := league_open_matchweek(v_season);
  SELECT m.matchweek_number INTO v_open
    FROM league_matchweeks m WHERE m.matchweek_id = v_open_id;

  IF v_open IS NULL OR NEW.matchweek_number <> v_open THEN
    RETURN NULL;
  END IF;

  -- ⚠ 212 — NOT IN THIS ROUND. No survivor row means the entry joined after the
  -- round's first lock and waits for the next round (Ryan, 2026-12-15). Before
  -- 212 this fell through, so a newcomer's pick was stored and never judged.
  -- Somebody already knocked out cannot keep picking either. Silent, like the
  -- rest: the write path reads back and explains.
  SELECT s.eliminated_matchweek INTO v_out
    FROM league_lms_survivors s
   WHERE s.round_id = NEW.round_id AND s.entry_id = NEW.entry_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF v_out IS NOT NULL THEN
    RETURN NULL;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM league_clubs lc WHERE lc.club_id = NEW.club_id AND lc.season_id = v_season
  ) INTO v_club_ok;
  IF NOT v_club_ok THEN
    RAISE EXCEPTION 'club % is not in this pool''s season (%)', NEW.club_id, v_season;
  END IF;

  -- ⚠ NEW — the club must actually have a fixture this matchweek. See header.
  SELECT EXISTS (
    SELECT 1
      FROM league_fixtures f
      JOIN league_matchweeks mw ON mw.matchweek_id = f.matchweek_id
     WHERE f.season_id = v_season
       AND mw.matchweek_number = NEW.matchweek_number
       AND (f.home_club_id = NEW.club_id OR f.away_club_id = NEW.club_id)
  ) INTO v_plays;
  IF NOT v_plays THEN
    RETURN NULL;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

COMMIT;

-- =============================================================
-- DOWN (not run)
-- =============================================================
-- DROP TRIGGER IF EXISTS trg_lms_entry_joins_open_round ON public.pool_entries;
-- DROP FUNCTION IF EXISTS public.lms_entry_joins_open_round();
-- …and re-run enforce_lms_pick_before_lock from 103 (the version above minus the
-- `IF NOT FOUND THEN RETURN NULL; END IF;` block).
