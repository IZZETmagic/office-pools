-- =============================================================
-- 208 — ENTRIES ARE COUNTED BY POOL, IN ONE READ
-- =============================================================
-- Item 9, step 2 of drafts/2026-12-09_finishing_the_open_recommendations_plan.md
-- (recommendation 8 of "SportPool data from database to screen").
--
-- Pool cards need two facts per pool: how many entries it has (the "of Y" in
-- "Rank X of Y") and whether anything has been scored yet (the gate the Rank
-- tile sits behind). Until now:
--   * website Home and Pools counted entries with one query PER POOL, each
--     joining pool_entries -> pool_members to filter by pool;
--   * both read the scoring gate as one row per scoring entry, across every
--     pool the member is in (up to 203 rows today; PostgREST stops at 1,000
--     without an error, so a member of enough large pools would see a scored
--     pool's rank hidden);
--   * the app's Home route asked the gate once per pool.
--
-- `pool_entries.pool_id` was added in migration 056 (soft-deleted entries). It is filled
-- from the membership on insert (`fill_pool_entry_identity`), and on
-- 2026-12-10 all 5,063 entries matched their member's pool (0 null, 0
-- mismatches). So both facts are one grouped read by pool_id.
--
-- `pool_entry_facts(pool_ids)` returns, for each pool that has entries:
--     pool_id, entry_count, has_scoring
-- A pool with no entries returns no row; callers default to 0 / false, which
-- is what the old count and gate returned.
--
-- ⚠ SAME ROWS AS THE OLD JOIN. The old reads inner-joined pool_members, which
-- drops a DETACHED entry (member_id IS NULL: left or removed). So this filters
-- `member_id IS NOT NULL` and nothing else. A retired entry that is still a
-- member was counted before and is counted now (none exist on 2026-12-10).
--
-- ⚠ SECURITY INVOKER, on purpose. Called with a signed-in user's client, the
-- normal access rule on pool_entries decides which entries are counted, exactly
-- as it did for the old query. Called with the service role (the app's Home
-- route), it sees every row, as the old admin query did. No rule is
-- re-implemented here.
--
-- The index: pool_entries had no general index on pool_id (only two partial
-- ones, for retired and detached entries). A small table (5,063 rows), so a
-- plain CREATE INDEX holds its lock for milliseconds.
--
-- Rollback (no data touched):
--   drop function if exists public.pool_entry_facts(uuid[]);
--   drop index if exists public.pool_entries_pool_id_idx;
--
-- Idempotent.
-- =============================================================

create index if not exists pool_entries_pool_id_idx
  on public.pool_entries (pool_id);

create or replace function public.pool_entry_facts(p_pool_ids uuid[])
returns table (pool_id uuid, entry_count integer, has_scoring boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.pool_id,
    count(*)::integer as entry_count,
    coalesce(bool_or(e.scored_total_points > 0), false) as has_scoring
  from public.pool_entries e
  where e.pool_id = any(p_pool_ids)
    and e.member_id is not null
  group by e.pool_id
$$;

comment on function public.pool_entry_facts(uuid[]) is
  'Per pool: attached entry count and whether any entry has scored_total_points > 0. '
  'Security invoker: the caller''s access rules decide which entries count. Migration 208.';

revoke all on function public.pool_entry_facts(uuid[]) from public;
revoke all on function public.pool_entry_facts(uuid[]) from anon;
grant execute on function public.pool_entry_facts(uuid[]) to authenticated;
grant execute on function public.pool_entry_facts(uuid[]) to service_role;
