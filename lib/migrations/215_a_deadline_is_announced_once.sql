-- =============================================================
-- 215 — A MOVED DEADLINE IS ANNOUNCED ONCE
-- =============================================================
-- Fix 4 of drafts/2026-12-15_four_orange_fixes_plan.md (the second full review,
-- finding R1-03 in drafts/2026-12-13_full_code_review.md).
--
-- `/api/notifications/deadline-changed` emails and pushes every member that a
-- World Cup–style pool's deadline moved. It checked only that the caller is the
-- pool's admin: the date came from the request body and was never compared with
-- the pool, and nothing stopped the same call being repeated. So any admin could
-- send every member "Deadline Changed" again and again, with any date.
--
-- This column is the record the route needs to announce each deadline ONCE:
-- the deadline members were last told about. The route reads the pool's STORED
-- `prediction_deadline`, sends only when it differs from this value, and claims
-- the announcement first with a compare-and-set on this column, so two calls at
-- once send at most once. NULL means "never announced".
--
-- Nothing reads it but that route. No backfill: every existing pool starts NULL,
-- and on 2026-12-15 no World Cup pool has a future deadline, so none can be
-- announced until an admin actually moves one.
-- =============================================================

ALTER TABLE public.pools
  ADD COLUMN IF NOT EXISTS prediction_deadline_announced timestamptz;

COMMENT ON COLUMN public.pools.prediction_deadline_announced IS
  'The prediction_deadline members were last told about by /api/notifications/deadline-changed (215). NULL = never announced. Written only by that route, by compare-and-set.';

-- DOWN (not run): ALTER TABLE public.pools DROP COLUMN prediction_deadline_announced;
-- — after the route stops reading it.
