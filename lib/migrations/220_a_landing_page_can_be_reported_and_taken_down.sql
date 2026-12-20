-- =============================================================
-- 220 — A landing page can be reported, and taken down
-- =============================================================
-- Customize Design step 9 (Ryan, 2026-12-20: "Start Step 9"). Before any pool admin can turn a
-- public page on, anyone who lands on one can report it, and a super admin can take it down.
--
--   landing_reports    one row per report from "Report this page" (no sign-in needed). Written by
--                      POST /api/play/[slug]/report as the service role, which rate-limits on
--                      `reporter_key` — an HMAC of the reporter's address, never the address itself.
--                      Read and resolved in Super Admin → Customize Design, through the server.
--   landing_takedowns  a page a super admin has taken down: visitors see "This page isn't
--                      available"; the pool itself carries on. Its own table, NOT a pools column:
--                      a pool admin can update their pool's row (RLS), so a column there would need
--                      217's guard widened, or an admin could undo their own take-down.
--
-- Both tables: RLS on, no policies, nothing granted to anon or authenticated. Only the service role
-- reads or writes them.
-- =============================================================

create table if not exists public.landing_reports (
  report_id         uuid primary key default gen_random_uuid(),
  pool_id           uuid not null references public.pools(pool_id) on delete cascade,
  -- The address as reported: it can change later, the report shouldn't.
  slug              text not null,
  reason            text not null check (reason in ('impersonation', 'offensive', 'scam', 'other')),
  details           text check (char_length(details) <= 500),
  -- Signed in when they reported, or NULL. Never required.
  reporter_user_id  uuid references public.users(user_id) on delete set null,
  -- HMAC of the reporter's address, for rate limiting only.
  reporter_key      text not null,
  status            text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolved_by       uuid references public.users(user_id) on delete set null,
  resolved_at       timestamptz,
  created_at        timestamptz not null default now()
);

comment on table public.landing_reports is
  'Customize Design (220): "Report this page" on a landing page. Service role only; resolved in Super Admin.';

create index if not exists landing_reports_open_idx
  on public.landing_reports (pool_id, created_at desc) where status = 'open';
create index if not exists landing_reports_reporter_idx
  on public.landing_reports (reporter_key, created_at desc);

alter table public.landing_reports enable row level security;
revoke all on public.landing_reports from anon, authenticated;

create table if not exists public.landing_takedowns (
  pool_id        uuid primary key references public.pools(pool_id) on delete cascade,
  taken_down_at  timestamptz not null default now(),
  taken_down_by  uuid references public.users(user_id) on delete set null
);

comment on table public.landing_takedowns is
  'Customize Design (220): a landing page a super admin has taken down. Its page and TV board show '
  '"This page isn''t available". Service role only.';

alter table public.landing_takedowns enable row level security;
revoke all on public.landing_takedowns from anon, authenticated;
