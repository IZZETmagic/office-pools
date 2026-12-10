-- =============================================================
-- 204 — A PIN CHANGE GOES OUT ON THE POOL CHANNEL
-- =============================================================
-- Item 6 of drafts/2026-12-09_finishing_the_open_recommendations_plan.md:
-- chat leaves the change feed. Ryan chose option (a): the website and the app
-- hear about chat on each pool's existing private `pool:{id}` channel, which
-- 022 already fills with every message and reaction.
--
-- The one chat table nothing sends on that channel is `pool_pinned_messages`.
-- The website's pinned card heard about pins through the change feed. From now
-- on, every pin, edit and unpin is also sent to `pool:{id}` as `pin_change`:
--
--     { "op": "INSERT" | "UPDATE" | "DELETE", "record": <the row> }
--
-- For a DELETE the record is the row as it was. Who may receive it is 022's
-- rule, unchanged: members of that pool.
--
-- What it does NOT change: the change feed. pool_messages and
-- pool_pinned_messages stay in the `supabase_realtime` publication until
-- migration 205, which runs only once the website and most app launches have
-- stopped listening there.
--
-- Size: the table has never held a row (0 on 2026-12-10), so this sends
-- nothing until somebody pins.
--
-- Rollback (instant, no data touched):
--   drop trigger if exists broadcast_pool_pin_trigger on public.pool_pinned_messages;
--   drop function if exists public.broadcast_pool_pin();
--
-- Idempotent.
-- =============================================================

create or replace function public.broadcast_pool_pin()
returns trigger
security definer
set search_path = ''
language plpgsql
as $$
declare
  v_record jsonb;
  v_pool_id uuid;
begin
  if (tg_op = 'DELETE') then
    v_record := to_jsonb(old);
    v_pool_id := old.pool_id;
  else
    v_record := to_jsonb(new);
    v_pool_id := new.pool_id;
  end if;

  perform realtime.send(
    jsonb_build_object('op', tg_op, 'record', v_record),
    'pin_change',
    'pool:' || v_pool_id::text,
    true
  );
  return null;
end;
$$;

comment on function public.broadcast_pool_pin() is
  '204: sends every pin, edit and unpin to the private pool:{id} channel as pin_change {op, record}, so the pinned card listens there instead of on the change feed.';

-- A trigger function is never called directly; nobody needs to execute it.
revoke all on function public.broadcast_pool_pin() from public, anon, authenticated;

drop trigger if exists broadcast_pool_pin_trigger on public.pool_pinned_messages;
create trigger broadcast_pool_pin_trigger
after insert or update or delete on public.pool_pinned_messages
for each row execute function public.broadcast_pool_pin();

-- =============================================================
-- VERIFY (read-only):
--   select tgname, tgfoid::regproc from pg_trigger
--    where tgrelid = 'public.pool_pinned_messages'::regclass and not tgisinternal;
--   -- after a real pin:
--   select topic, event, payload->>'op', inserted_at from realtime.messages
--    where event = 'pin_change' order by inserted_at desc limit 5;
-- =============================================================
