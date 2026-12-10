-- =============================================================
-- 206 — A MEMBER CHANGE GOES OUT ON THE POOL CHANNEL
-- =============================================================
-- Item 7 of drafts/2026-12-09_finishing_the_open_recommendations_plan.md:
-- members, Needs-you items and matches leave the change feed.
--
-- The app's pool screen and its member list each held a change-feed listener
-- on `pool_members` for their pool. The table takes about ten updates for
-- every join (55,673 updates against 5,644 inserts since the last reset), and
-- nearly all of them are read markers: opening Banter writes `last_read_at`.
-- So every time one member read the chat, every co-member's app with that pool
-- open reloaded the whole pool screen and the member list.
--
-- From now on a JOIN, a LEAVE, or a change a member list shows (role, paid
-- status, payment details) is sent to the pool's private `pool:{id}` channel as
-- `member_change`:
--
--     { "op": "INSERT" | "UPDATE" | "DELETE", "user_id": <uuid> }
--
-- ⚠ Read markers (`last_read_at`) and the how-to-play flag do NOT fire it:
-- the trigger's WHEN clause compares only the columns a member list shows.
--
-- ⚠ THE MESSAGE CARRIES NO MEMBER DATA, only who changed. Every member of the
-- pool can join `pool:{id}`, and payment notes are for admins, so clients
-- reload through their normal reads, which apply the normal access rules.
--
-- Who may receive it is 022's rule, unchanged: members of that pool.
--
-- What it does NOT change: the change feed. `pool_members` stays in the
-- `supabase_realtime` publication until migration 207, after the app update
-- that stops listening there.
--
-- Rollback (instant, no data touched):
--   drop trigger if exists broadcast_pool_member_change_trigger on public.pool_members;
--   drop trigger if exists broadcast_pool_member_join_leave_trigger on public.pool_members;
--   drop function if exists public.broadcast_pool_member_change();
--
-- Idempotent.
-- =============================================================

create or replace function public.broadcast_pool_member_change()
returns trigger
security definer
set search_path = ''
language plpgsql
as $$
declare
  v_pool_id uuid;
  v_user_id uuid;
begin
  if (tg_op = 'DELETE') then
    v_pool_id := old.pool_id;
    v_user_id := old.user_id;
  else
    v_pool_id := new.pool_id;
    v_user_id := new.user_id;
  end if;

  perform realtime.send(
    jsonb_build_object('op', tg_op, 'user_id', v_user_id),
    'member_change',
    'pool:' || v_pool_id::text,
    true
  );
  return null;
end;
$$;

comment on function public.broadcast_pool_member_change() is
  '206: sends a join, leave, or role/paid change to the private pool:{id} channel as member_change {op, user_id}. No member data in the message. Read markers do not fire it.';

-- A trigger function is never called directly; nobody needs to execute it.
revoke all on function public.broadcast_pool_member_change() from public, anon, authenticated;

drop trigger if exists broadcast_pool_member_join_leave_trigger on public.pool_members;
create trigger broadcast_pool_member_join_leave_trigger
after insert or delete on public.pool_members
for each row execute function public.broadcast_pool_member_change();

drop trigger if exists broadcast_pool_member_change_trigger on public.pool_members;
create trigger broadcast_pool_member_change_trigger
after update on public.pool_members
for each row
when (
  (old.role, old.entry_fee_paid, old.payment_method, old.payment_notes, old.user_id, old.pool_id)
  is distinct from
  (new.role, new.entry_fee_paid, new.payment_method, new.payment_notes, new.user_id, new.pool_id)
)
execute function public.broadcast_pool_member_change();

-- =============================================================
-- VERIFY (read-only):
--   select tgname, tgfoid::regproc from pg_trigger
--    where tgrelid = 'public.pool_members'::regclass and not tgisinternal;
--   -- after a real join or leave:
--   select topic, event, payload, inserted_at from realtime.messages
--    where event = 'member_change' order by inserted_at desc limit 5;
-- =============================================================
