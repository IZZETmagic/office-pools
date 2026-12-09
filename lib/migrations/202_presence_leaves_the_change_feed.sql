-- =============================================================
-- 202 — PRESENCE LEAVES THE CHANGE FEED
-- =============================================================
-- Step 2 of recommendation 6 of the data doc (presence), which is also step 2
-- of recommendation 2 (trim the change feeds). Plan:
-- drafts/2026-12-09_presence_off_the_change_feed_plan.md.
--
-- Every signed-in website tab and foregrounded app writes a `user_presence`
-- heartbeat every 25 seconds. The heartbeats are cheap (111 minutes, 0.46% of
-- all database time since April) and stay. What cost was the website's
-- change-feed listener on the table: while `user_presence` is in the
-- `supabase_realtime` publication, Realtime decodes every heartbeat into JSON
-- and checks it against every subscriber's access rules. Change-feed decoding
-- is 5,933 minutes (24.3%) of all database time since April, and on
-- 2 September presence was 64% of every write to a published table.
--
-- The website stopped listening in the commit before this one (ae425546):
-- dots now move on its 10-second read. The app never listened.
--
-- ⚠ APPLY ONLY AFTER that website change is live. A tab still running the old
-- website would get a subscription error. The block below refuses to run while
-- Realtime holds any subscription to user_presence.
--
-- What it does NOT change: the heartbeats, the 10-second read, the typing
-- indicator (Realtime Presence on pool-typing-{id}, no table), broadcasts, and
-- the five tables that still have listeners: pool_members, matches,
-- user_pending_actions, pool_messages, pool_pinned_messages (steps 3 and 4 of
-- the change-feed item). user_presence already logs the default (primary key)
-- replica identity, so nothing to reset.
--
-- Rollback (instant, no data touched):
--   alter publication supabase_realtime add table public.user_presence;
--
-- Idempotent.
-- =============================================================

do $$
declare
  listeners int;
begin
  select count(*) into listeners
  from realtime.subscription
  where entity = 'public.user_presence'::regclass;
  if listeners > 0 then
    raise exception '202: % change-feed subscription(s) to user_presence still open; wait for old website tabs to close, then run again', listeners;
  end if;

  if exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime'
               and schemaname = 'public' and tablename = 'user_presence') then
    alter publication supabase_realtime drop table public.user_presence;
  end if;
end
$$;
