-- =============================================================
-- 214 — A LAST MAN STANDING PICK STAYS WHAT IT WAS ONCE ITS WEEK LOCKS
-- =============================================================
-- Fix 2 of drafts/2026-12-15_four_orange_fixes_plan.md (the second full review,
-- finding R4-04 in drafts/2026-12-13_full_code_review.md).
--
-- WHAT WAS WRONG
-- --------------
-- `league_lms_picks` had one member write policy, "Users can write own picks",
-- `FOR ALL` — insert, update AND DELETE — with no lock condition. The lock lives
-- in `enforce_lms_pick_before_lock`, which fires only on INSERT and on
-- UPDATE OF club_id, matchweek_number (088 narrowed it so the engine's own result
-- write would not be eaten). So a member's own session could, through PostgREST:
--   * DELETE a past pick — which frees that club to be used again in the round
--     (the club-once-per-round rule is a unique index over the picks that exist);
--   * write `result`, `settled_at` or `fixture_id` on their own pick. The screens
--     treat a stored `fixture_id` as "settled — this is the record"
--     (lib/league/lms.ts), so a member could dress a pick up as survived.
-- No member flow needs either: the only member write in the code is the upsert in
-- `saveLmsPick`; nothing deletes a pick; only the settle step writes the result.
--
-- WHAT THIS DOES
-- --------------
-- 1. The FOR ALL policy becomes an INSERT policy and an UPDATE policy with the
--    SAME condition (own entry, pool not archived, entry not retired). There is
--    no DELETE policy, so a member cannot delete a pick at all. Changing your mind
--    before the lock is the upsert, which needs exactly INSERT + UPDATE (and the
--    existing "Users can view own picks" for the conflict row).
-- 2. `guard_lms_pick_result_columns` — BEFORE INSERT OR UPDATE, SECURITY INVOKER
--    so `current_user` is the caller (the guard_pool_entry_writes pattern). For an
--    end-user role (`authenticated`, `anon`): on INSERT the three engine columns
--    start NULL; on UPDATE they keep their old values. The settle functions are
--    SECURITY DEFINER and run as their owner, so their writes pass untouched, as
--    do the service role, migrations and scripts.
--
-- Members notice nothing: picking, and changing a pick before the lock, work as
-- before. Nothing here sends a notice.
-- =============================================================

BEGIN;

-- 1. No delete, and the same condition for insert and update --------------------
DROP POLICY IF EXISTS "Users can write own picks" ON public.league_lms_picks;

CREATE POLICY "Users can add own picks" ON public.league_lms_picks
  FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1
      FROM pool_entries pe
      JOIN pool_members pm ON pe.member_id = pm.member_id
      JOIN users u         ON pm.user_id   = u.user_id
      JOIN pools po        ON po.pool_id   = pm.pool_id
     WHERE pe.entry_id = league_lms_picks.entry_id
       AND u.auth_user_id = (SELECT auth.uid())
       AND po.archived_at IS NULL
       AND pe.retired_at IS NULL));

CREATE POLICY "Users can change own picks" ON public.league_lms_picks
  FOR UPDATE
  USING (EXISTS (
    SELECT 1
      FROM pool_entries pe
      JOIN pool_members pm ON pe.member_id = pm.member_id
      JOIN users u         ON pm.user_id   = u.user_id
      JOIN pools po        ON po.pool_id   = pm.pool_id
     WHERE pe.entry_id = league_lms_picks.entry_id
       AND u.auth_user_id = (SELECT auth.uid())
       AND po.archived_at IS NULL
       AND pe.retired_at IS NULL))
  WITH CHECK (EXISTS (
    SELECT 1
      FROM pool_entries pe
      JOIN pool_members pm ON pe.member_id = pm.member_id
      JOIN users u         ON pm.user_id   = u.user_id
      JOIN pools po        ON po.pool_id   = pm.pool_id
     WHERE pe.entry_id = league_lms_picks.entry_id
       AND u.auth_user_id = (SELECT auth.uid())
       AND po.archived_at IS NULL
       AND pe.retired_at IS NULL));

-- 2. Only the engine writes the result ------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_lms_pick_result_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  -- Trusted: anything not running as an end-user role — the settle functions
  -- (SECURITY DEFINER, so current_user is their owner), the service role,
  -- migrations and scripts.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.result     := NULL;
    NEW.settled_at := NULL;
    NEW.fixture_id := NULL;
  ELSE
    NEW.result     := OLD.result;
    NEW.settled_at := OLD.settled_at;
    NEW.fixture_id := OLD.fixture_id;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_lms_pick_result_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_lms_pick_result_columns ON public.league_lms_picks;
CREATE TRIGGER trg_guard_lms_pick_result_columns
  BEFORE INSERT OR UPDATE ON public.league_lms_picks
  FOR EACH ROW EXECUTE FUNCTION public.guard_lms_pick_result_columns();

COMMIT;

-- =============================================================
-- DOWN (not run)
-- =============================================================
-- DROP TRIGGER IF EXISTS trg_guard_lms_pick_result_columns ON public.league_lms_picks;
-- DROP FUNCTION IF EXISTS public.guard_lms_pick_result_columns();
-- DROP POLICY IF EXISTS "Users can add own picks" ON public.league_lms_picks;
-- DROP POLICY IF EXISTS "Users can change own picks" ON public.league_lms_picks;
-- …and the 086 "Users can write own picks" FOR ALL policy — which is the bug.
