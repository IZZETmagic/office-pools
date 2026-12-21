-- =============================================================
-- 221 — A member can pin a pool to the top of their lists
-- =============================================================
-- Pool order and pinning, step 3 (Ryan, 2026-12-20; drafts/2026-12-20_pool_order_and_pins_plan.md).
-- A member pins a pool from its card (long-press in the app and on a phone, ⋯ or right-click on a
-- desktop); pinned pools lead Home and Pools on the website and in the app (lib/pools/poolOrder.ts).
--
--   pool_pins   one row per pinned pool, per member. Written by PUT/DELETE /api/pools/[pool_id]/pin
--               as the service role, after checking the caller is a member of the pool; read by the
--               card read (lib/pools/cardRead.ts) as the service role, for the caller's pools only.
--
-- Its own table rather than a column on pool_members, so a pin is only ever the member's own: nothing
-- about a pool's settings or its admins reaches it.
--
-- RLS on, no policies, nothing granted to anon or authenticated: only the service role reads or
-- writes it (the same shape as 220's tables).
-- =============================================================

create table if not exists public.pool_pins (
  user_id    uuid not null references public.users(user_id) on delete cascade,
  pool_id    uuid not null references public.pools(pool_id) on delete cascade,
  pinned_at  timestamptz not null default now(),
  primary key (user_id, pool_id)
);

comment on table public.pool_pins is
  'Pool order (221): a pool a member has pinned to the top of their lists. Service role only; written '
  'by /api/pools/[pool_id]/pin, read by the card read.';

alter table public.pool_pins enable row level security;
revoke all on public.pool_pins from anon, authenticated;
