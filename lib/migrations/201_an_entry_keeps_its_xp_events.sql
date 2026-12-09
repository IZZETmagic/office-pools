-- =============================================================
-- 201 — AN ENTRY KEEPS ITS XP EVENTS
-- =============================================================
-- Step 2 of "stop the app's per-entry Activity calls" (recommendation 5 of the
-- data doc; plan in drafts/2026-12-09_activity_without_per_entry_calls_plan.md).
--
-- The app's Activity feed shows a "+XP" row for every match an entry scored
-- on, one for every bonus (streaks, contrarian calls…) and one for every badge
-- that pays XP. It built them on the phone from one `/analytics` call per
-- entry — about 12–15 reads and a full XP calculation each, at every Activity
-- load: the busiest app route (450 calls in ~36 h, 1.2 s typical).
--
-- The scoring path already computes exactly those events for every entry when
-- it stores the entry's XP (lib/analytics/entryAnalytics.ts →
-- computeFullXPBreakdown), and threw them away. This column keeps them, so
-- `/activity` can serve the rows from what is stored, and the app stops asking.
--
-- Shape (written by computePoolEntryAnalytics, read by lib/activity/xpRows.ts):
--   { "match": [{ "n": <match_number>, "xp": <multiplied xp>, "tier": "<tier>" }],
--     "bonus": [{ "type": "...", "label": "...", "xp": <xp>, "n": <match_number|null> }] }
-- Only events that paid XP (> 0) are kept. About 2 kB for a full World Cup
-- entry; NULL until the entry is next scored or backfilled.
--
-- ⚠ APPLY THIS BEFORE THE CODE THAT WRITES IT DEPLOYS. The writers upsert the
-- whole analytics row; PostgREST rejects an upsert naming a column it does not
-- know, and the XP columns would stop updating with it.
--
-- The pool page's stats reader (readEntryStats) names its columns and does not
-- read this one, so pool pages do not grow.
--
-- Rollback: alter table public.entry_xp_state drop column xp_events;
--   (Nothing else depends on it; the app falls back to its old path when the
--   feed carries no XP rows.)
-- =============================================================

-- A nullable column with no default is a catalogue change only (no rewrite),
-- but it still takes a brief exclusive lock: give up rather than queue.
set local lock_timeout = '3s';

alter table public.entry_xp_state
  add column if not exists xp_events jsonb;

comment on column public.entry_xp_state.xp_events is
  'The XP events behind total_xp — per-match XP and bonus events that paid XP — as computed by computeFullXPBreakdown when the entry was last scored. Served by /api/users/:id/activity as the Activity feed''s XP rows (migration 201).';
