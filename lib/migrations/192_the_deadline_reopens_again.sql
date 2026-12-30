-- =============================================================
-- 192 — THE DEADLINE REOPENS, AGAIN
-- =============================================================
-- ✅ APPLIED to production 2026-12-30 (UTC). Live body after: b854a5ce… / 2074,
-- as computed below. VERIFY step 2 held; no pool row changed.
--
-- Found 2026-10-15 by reading pg_proc.prosrc in production, and re-read
-- 2026-10-17 before this file was written.
--
-- ## What production does today
--
-- trg_league_mode_immutable refuses ANY change to pools.league_table_lock_at
-- once it is set:
--
--   league_table_lock_at is fixed at pool creation (% -> %). It is the
--   deadline members were shown.
--
-- That is 077's rule, word for word. 104 → 107 → 110 → 114 replaced it with
-- "any FUTURE instant, at any time, including after it has passed". 114 was
-- Ryan's call (2026-08-29), and the whole admin deadline feature is built on it.
--
-- ## How it got there
--
-- 143 (the pool says when it starts, commit e821490f, applied 2026-09-12
-- 14:45 UTC as version 20260912144529) folded the new league_start_matchweek
-- guard into this trigger. Folding it in was correct: a third trigger on
-- `pools` is the thing its header warns against. But it rebuilt the function
-- from 077's ORIGINAL text, and its header says why:
--
--   "league_table_lock_at already carries the admin's date and is already
--    immutable."
--
-- That had not been true since 104. CREATE OR REPLACE swaps the whole body, so
-- 104–114 were undone with no error and nothing in the diff to review. 114's
-- own header had warned of exactly this:
--
--   "a CREATE OR REPLACE that dropped a clause by accident would silently undo
--    an earlier migration rather than fail"
--
-- 143 did not touch the function's COMMENT, and the COMMENT still describes
-- 114's rule, as does the column comment on league_table_lock_at. Anyone
-- reading either was told the move is allowed. Only prosrc shows what runs.
--
-- ## What that broke
--
-- PATCH app/api/pools/[pool_id]/table-deadline/route.ts is how an admin moves
-- the deadline. Web SettingsTab calls it, and so does mobile SettingsTab through
-- updateTableDeadline in mobile/lib/api.ts. Its UPDATE raises, the route returns
-- 409 with the trigger's sentence, and it returns BEFORE notifyTableDeadlineMoved,
-- so `table_deadline_moved` has not been able to fire since 2026-09-12. The
-- admin sees:
--
--   web     "league_table_lock_at is fixed at pool creation (…). It is the
--            deadline members were shown. Your other settings were saved."
--   mobile  "Couldn't move the deadline", then the same sentence
--
-- Nothing is corrupted. The trigger refused, so no deadline moved without the
-- pool being told. What was lost is the straggler rescue. On 2026-10-17 there
-- are 4 live Table pools, all past their deadlines, plus 1 archived. Every live
-- one is exactly the case 114 exists for, and none could be reopened.
--
-- ## What this does
--
-- The UNION of 114 and 143, and nothing else:
--
--   · league_mode is immutable                          (077, unchanged)
--   · league_table_lock_at follows 114 exactly:
--       moves to any FUTURE instant, passed or not      (104, 114)
--       never into the past                              (104)
--       a move re-arms the reminder                      (107)
--   · league_start_matchweek is immutable               (143, unchanged)
--
-- Every RAISE message is restated byte for byte from the migration that
-- introduced it. The route and both SettingsTabs show them to the admin
-- unchanged.
--
-- ## What is NOT changing
--
--   · 114's disclosed harm stands as 114 wrote it. Reopening a passed deadline
--     re-hides every table (110), and the admin is told so on the dialog they
--     press. Read 114's header before touching that copy.
--   · no reveal stamp (110 stands), and 109's freeze stays gone
--   · the trigger itself: 077's definition, recreated unchanged by 143
--   · the column comments, which already describe the rule this restores
--   · table_locked (191, lib/league/tableLocked.ts) copes with either rule. Its
--     dedup key carries the lock instant and its composer re-reads the column,
--     so a table that is reopened and then locks again is a new notice, not a
--     duplicate.
--
-- ## Did 143 revert anything else?
--
-- No. 143 rebuilt one other function and one trigger. Checked 2026-10-17:
--
--   league_generate_duel_schedule
--     143's body is 118's plus one DECLARE, one conjunct and one result key
--     (checked by diff). Nothing between 118 and 143 redefined it: 083, 095,
--     100, 117 and 118 all come first. 164 then replaced it, and production runs
--     164 with its comments stripped. Live is 15c5cf38e11791f18b5e949305d8c4da /
--     5072, which equals 164's body minus its whole-line comments. 164 reads the
--     start through league_showdown_first_matchweek (165; live
--     13a858b482e8b69490820901d3e5ca44 / 394, also equal to 165's stripped
--     body), so 143's floor survives.
--     ⚠ That function's COMMENT still says "Migrations 117 + 118". It is stale
--     but harmless, and out of scope here.
--
--   trg_league_mode_immutable
--     dropped and recreated with 077's definition, unchanged:
--     BEFORE UPDATE ON public.pools FOR EACH ROW.
--
-- ## So it cannot happen a third time
--
-- lib/league/__tests__/tableDeadlineMoves.test.ts now finds the LATEST
-- migration that defines this function and asserts every rule above is in it.
-- Before, it asserted 104/107/109/110/114 one file at a time, which is why 143
-- passed: each of those files was still true, and none of them was the one
-- production ran.
--
-- =============================================================
-- BEFORE YOU RUN THIS — the function is REPLACED
-- =============================================================
--   SELECT md5(prosrc), length(prosrc),
--          md5(btrim(regexp_replace(regexp_replace(prosrc, '--[^\n]*', '', 'g'), '\s+', ' ', 'g'))) AS norm
--     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
--    WHERE n.nspname = 'public' AND p.proname = 'enforce_league_mode_immutable';
--
-- Read 2026-10-15 and again 2026-10-17. Both match 143's file:
--   f23788469e80c6b2c6d17852ede0f063 / 1600   norm af5aae1adb9bea8c279ad125f6697510
-- If you see anything else, it has changed since. Stop and read it first.
--
-- AFTER, computed from this file by applying it to an embedded Postgres
-- (PGlite 16.4) on 2026-10-17. The same harness gave 143's file exactly the
-- production pair above, so the two sides are comparable:
--   b854a5ce4fe1498fe4f133fa14657492 / 2074   norm bf3afaa7c3e51b6639b7e7b89a1e8382
-- The raw pair holds if the apply path keeps comments, as 143's did. The norm
-- md5 holds either way.
--
-- The same run, against VERIFY step 2 below:
--   143's body  fails at case a, with production's own sentence
--   114's body  fails at case f (no start-matchweek guard)
--   this body   all 7 cases hold
-- =============================================================

CREATE OR REPLACE FUNCTION public.enforce_league_mode_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  -- 077, unchanged.
  IF OLD.league_mode IS NOT NULL
     AND NEW.league_mode IS DISTINCT FROM OLD.league_mode THEN
    RAISE EXCEPTION
      'league_mode is fixed at pool creation (% -> %). Changing mode mid-season strands every prediction already made — twenty club positions and 380 fixture picks do not convert into one another.',
      OLD.league_mode, NEW.league_mode;
  END IF;

  -- 114, restored. The deadline moves to any FUTURE instant, including after
  -- it has passed, which is the straggler rescue. 143 replaced this block with
  -- 077's freeze. See this file's header.
  IF OLD.league_table_lock_at IS NOT NULL
     AND NEW.league_table_lock_at IS DISTINCT FROM OLD.league_table_lock_at THEN

    -- FROM 104, and the only constraint on the move. A reopen landing in the
    -- past would reopen writes and re-reveal in the same instant. NULL is let
    -- through, as 104 let it through.
    IF NEW.league_table_lock_at IS NOT NULL AND NEW.league_table_lock_at <= now() THEN
      RAISE EXCEPTION
        'a table deadline cannot be set in the past (%). It must be a future instant that members can still work to.',
        NEW.league_table_lock_at;
    END IF;

    -- FROM 107. A new deadline is a new window and earns its own reminder.
    NEW.table_deadline_reminder_sent_at := NULL;
  END IF;

  -- 143, unchanged. Moving it LATER abandons picks already filed for the weeks
  -- in between. Moving it EARLIER invites members into weeks they were never
  -- asked about, and in Last Man Standing into a week they can be eliminated in
  -- without ever having seen a picker. Guarded on OLD being non-NULL, so 165's
  -- backfill can still stamp a start onto a pool that has none.
  IF OLD.league_start_matchweek IS NOT NULL
     AND NEW.league_start_matchweek IS DISTINCT FROM OLD.league_start_matchweek THEN
    RAISE EXCEPTION
      'league_start_matchweek is fixed at pool creation (% -> %). It is the matchweek members were told the pool begins.',
      OLD.league_start_matchweek, NEW.league_start_matchweek;
  END IF;

  RETURN NEW;
END;
$fn$;

COMMENT ON FUNCTION public.enforce_league_mode_immutable() IS
  'Migrations 077 + 104 + 107 + 114 + 143, re-joined by 192. league_mode and league_start_matchweek are immutable once set. league_table_lock_at may be moved to any FUTURE instant at any time, including after it has passed (114, the straggler rescue), and moving it clears table_deadline_reminder_sent_at (107). Reopening a passed deadline re-hides every table, because visibility is now() >= lock_at with no stamp (110), and the admin is told so before confirming. ⚠ 143 rebuilt this from 077 and silently restored the freeze until 192: whoever replaces this function next must restate EVERY rule here.';


-- =============================================================
-- VERIFY
-- =============================================================
-- 1. The body. Every rule is present and the freeze is gone:
--
--   SELECT prosrc LIKE '%league_table_lock_at is fixed%'           AS frozen,
--          prosrc LIKE '%It cannot be reopened%'                   AS frozen_109,
--          prosrc LIKE '%cannot be set in the past%'               AS past_guarded,
--          prosrc LIKE '%table_deadline_reminder_sent_at := NULL%' AS reminder_rearmed,
--          prosrc LIKE '%league_mode is fixed%'                    AS mode_guarded,
--          prosrc LIKE '%league_start_matchweek is fixed%'         AS start_guarded
--     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
--    WHERE n.nspname = 'public' AND p.proname = 'enforce_league_mode_immutable';
--   -- expect  f | f | t | t | t | t
--
-- 2. The behaviour, WITHOUT touching a pool. The live function is attached to a
--    temp table that carries only the columns it reads, and the whole thing is
--    rolled back. Nothing on public.pools is read or written. Run it as one
--    script. It ends with NOTICE "192 verify: 7 cases hold", or it stops at the
--    first case that does not hold.
--
--   BEGIN;
--
--   CREATE TEMP TABLE t192 (
--     id                              int PRIMARY KEY,
--     pool_name                       text,
--     league_mode                     text,
--     league_table_lock_at            timestamptz,
--     table_deadline_reminder_sent_at timestamptz,
--     league_start_matchweek          int
--   ) ON COMMIT DROP;
--
--   CREATE TRIGGER t192_guard BEFORE UPDATE ON t192
--     FOR EACH ROW EXECUTE FUNCTION public.enforce_league_mode_immutable();
--
--   INSERT INTO t192 VALUES
--     (1, 'passed', 'table', now() - interval '30 days', now() - interval '31 days', NULL),
--     (2, 'open',   'table', now() + interval '3 days',  now() - interval '1 day',   NULL),
--     (3, 'lms',    'last_man_standing', NULL, NULL, 5),
--     (4, 'duel',   'showdown',          NULL, NULL, NULL);
--
--   DO $v$
--   DECLARE
--     v_row t192%ROWTYPE;
--     v_msg text;
--   BEGIN
--     -- a. THE STRAGGLER RESCUE. A passed deadline moves to the future, and the
--     --    reminder is re-armed. 143's body fails here.
--     UPDATE t192 SET league_table_lock_at = now() + interval '2 days'
--      WHERE id = 1 RETURNING * INTO v_row;
--     ASSERT v_row.table_deadline_reminder_sent_at IS NULL, 'a: reminder not re-armed';
--
--     -- b. An open deadline moves EARLIER, still in the future.
--     UPDATE t192 SET league_table_lock_at = now() + interval '1 day'
--      WHERE id = 2 RETURNING * INTO v_row;
--     ASSERT v_row.table_deadline_reminder_sent_at IS NULL, 'b: reminder not re-armed';
--
--     -- c. Never into the past.
--     BEGIN
--       UPDATE t192 SET league_table_lock_at = now() - interval '1 minute' WHERE id = 2;
--       RAISE EXCEPTION 'c: a past deadline was accepted';
--     EXCEPTION WHEN raise_exception THEN
--       GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
--       ASSERT v_msg LIKE 'a table deadline cannot be set in the past%', 'c: ' || v_msg;
--     END;
--
--     -- d. An update that leaves the deadline alone leaves the reminder alone.
--     UPDATE t192 SET league_table_lock_at = now() + interval '1 day',
--                     table_deadline_reminder_sent_at = now() WHERE id = 2;
--     UPDATE t192 SET pool_name = 'renamed' WHERE id = 2 RETURNING * INTO v_row;
--     ASSERT v_row.table_deadline_reminder_sent_at IS NOT NULL, 'd: reminder cleared by a rename';
--
--     -- e. league_mode is still immutable.
--     BEGIN
--       UPDATE t192 SET league_mode = 'pickem' WHERE id = 3;
--       RAISE EXCEPTION 'e: a mode change was accepted';
--     EXCEPTION WHEN raise_exception THEN
--       GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
--       ASSERT v_msg LIKE 'league_mode is fixed at pool creation%', 'e: ' || v_msg;
--     END;
--
--     -- f. league_start_matchweek is still immutable once set.
--     BEGIN
--       UPDATE t192 SET league_start_matchweek = 6 WHERE id = 3;
--       RAISE EXCEPTION 'f: a start-matchweek change was accepted';
--     EXCEPTION WHEN raise_exception THEN
--       GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
--       ASSERT v_msg LIKE 'league_start_matchweek is fixed at pool creation%', 'f: ' || v_msg;
--     END;
--
--     -- g. ...but can be stamped onto a pool that has none (165's backfill).
--     UPDATE t192 SET league_start_matchweek = 6 WHERE id = 4 RETURNING * INTO v_row;
--     ASSERT v_row.league_start_matchweek = 6, 'g: a first start could not be stamped';
--
--     RAISE NOTICE '192 verify: 7 cases hold';
--   END
--   $v$;
--
--   ROLLBACK;
--
-- 3. ⚠ NOT by moving a real pool's deadline. That emails and pushes the whole
--    pool (table_deadline_moved) and re-hides every table in it. The first move
--    a real admin makes is the end-to-end check: PATCH /table-deadline returns
--    200 with announced: true instead of 409.
-- =============================================================
