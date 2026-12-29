-- =============================================================
-- 231 — Finance: what SportPool makes and what it costs
-- =============================================================
-- Staff portal, step 4 (Ryan, 2026-12-28 and 2026-12-29; drafts/2026-12-28_staff_portal_plan.md).
-- The same page Bermuda Arrivals has: groups of lines, month by month.
--
--   finance_groups    money in, taken off sales, or a cost.
--   finance_lines     one row on the page. `source` = where its amounts come from: a kind of sale we
--                     record ourselves, or 'entries' (what staff type in).
--   finance_bills     a subscription: it counts itself every month or year until it stops.
--   finance_entries   paid once. `months` = how many months it paid for: API-Football is bought one or
--                     three months at a time, so it isn't a subscription and isn't one month's cost.
--   finance_actuals   the real amount for a month on a line we work out. It replaces ours.
--   finance_files     invoices, in the private `finance` bucket. Kept on record when taken off.
--
-- Money is whole cents. `usd_cents` is what it came to in US dollars, typed in when the bill was in
-- another currency (Bermuda dollars are the same). The sums are in lib/staff/finance.ts.
--
-- All of it: RLS on, no policies, nothing for anon or authenticated. The portal's server reads and
-- writes it as the service role, after lib/staff/gate.ts has checked for a super admin. The bucket has
-- no storage policy, so nobody else can read, list or add to it.
--
-- ⚠ No amounts are written in this file: the repository is public. The costs already recorded are
-- copied from subscription_periods (009), which is left as it is.
-- =============================================================

create table if not exists public.finance_groups (
  key        text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  kind       text not null check (kind in ('sales', 'off', 'cost')),
  sort       int  not null,
  created_by uuid references public.staff(account_id),
  created_at timestamptz not null default now()
);

create table if not exists public.finance_lines (
  id         uuid primary key default gen_random_uuid(),
  group_key  text not null references public.finance_groups(key),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  source     text not null default 'entries'
             check (source in ('plus', 'max', 'ultra', 'refunds', 'chargebacks', 'paddle_fee', 'entries')),
  sort       int  not null default 1000,
  removed_at timestamptz,
  created_by uuid references public.staff(account_id),
  created_at timestamptz not null default now()
);
create unique index if not exists finance_lines_source_once on public.finance_lines (source) where source <> 'entries';
create index if not exists finance_lines_group_idx on public.finance_lines (group_key, sort);

create table if not exists public.finance_bills (
  id           uuid primary key default gen_random_uuid(),
  line_id      uuid not null references public.finance_lines(id),
  what         text check (char_length(what) <= 160),
  amount_cents int  not null check (amount_cents between 1 and 99999999),
  currency     text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  usd_cents    int  not null check (usd_cents between 1 and 99999999),
  every        text not null check (every in ('month', 'year')),
  starts_on    date not null,
  -- The day it stopped: nothing is counted on or after it
  ends_on      date,
  created_by   uuid references public.staff(account_id),
  created_at   timestamptz not null default now(),
  check (ends_on > starts_on),
  check (currency not in ('USD', 'BMD') or usd_cents = amount_cents)
);
create index if not exists finance_bills_line_idx on public.finance_bills (line_id);

create table if not exists public.finance_entries (
  id           uuid primary key default gen_random_uuid(),
  line_id      uuid not null references public.finance_lines(id),
  on_date      date not null,
  months       int  not null default 1 check (months between 1 and 12),
  amount_cents int  not null check (amount_cents between 1 and 99999999),
  currency     text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  usd_cents    int  not null check (usd_cents between 1 and 99999999),
  what         text check (char_length(what) <= 160),
  campaign     text check (char_length(campaign) <= 80),
  created_by   uuid references public.staff(account_id),
  created_at   timestamptz not null default now(),
  check (currency not in ('USD', 'BMD') or usd_cents = amount_cents)
);
create index if not exists finance_entries_line_idx on public.finance_entries (line_id, on_date desc);

create table if not exists public.finance_actuals (
  id           uuid primary key default gen_random_uuid(),
  line_id      uuid not null references public.finance_lines(id),
  month        date not null check (extract(day from month) = 1),
  -- 0 is allowed: a month that really came to nothing
  amount_cents int  not null check (amount_cents between 0 and 99999999),
  currency     text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  usd_cents    int  not null check (usd_cents between 0 and 99999999),
  what         text check (char_length(what) <= 160),
  created_by   uuid references public.staff(account_id),
  created_at   timestamptz not null default now(),
  constraint finance_actuals_one_a_month unique (line_id, month),
  check (currency not in ('USD', 'BMD') or usd_cents = amount_cents)
);

create table if not exists public.finance_files (
  id         uuid primary key,
  path       text not null unique,
  name       text not null check (char_length(name) between 1 and 200),
  type       text not null check (type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  entry_id   uuid references public.finance_entries(id) on delete set null,
  bill_id    uuid references public.finance_bills(id)   on delete set null,
  actual_id  uuid references public.finance_actuals(id) on delete set null,
  -- A subscription's invoice: the month it's for
  for_month  date check (extract(day from for_month) = 1),
  removed_at timestamptz,
  created_by uuid references public.staff(account_id),
  created_at timestamptz not null default now(),
  check (num_nonnulls(entry_id, bill_id, actual_id) <= 1)
);
create unique index if not exists finance_files_entry_once  on public.finance_files (entry_id)  where entry_id  is not null and removed_at is null;
create unique index if not exists finance_files_actual_once on public.finance_files (actual_id) where actual_id is not null and removed_at is null;
create index if not exists finance_files_bill_idx on public.finance_files (bill_id) where bill_id is not null;

comment on table public.finance_groups  is 'Staff portal (231): the groups on the Finance page. Service role only.';
comment on table public.finance_lines   is 'Staff portal (231): the lines on the Finance page. Removed ones are kept. Service role only.';
comment on table public.finance_bills   is 'Staff portal (231): what we pay every month or year. Service role only.';
comment on table public.finance_entries is 'Staff portal (231): paid once, and for how many months. Service role only.';
comment on table public.finance_actuals is 'Staff portal (231): the real amount for a month on a line we work out. Service role only.';
comment on table public.finance_files   is 'Staff portal (231): invoices in the private finance bucket. Service role only.';

alter table public.finance_groups  enable row level security;
alter table public.finance_lines   enable row level security;
alter table public.finance_bills   enable row level security;
alter table public.finance_entries enable row level security;
alter table public.finance_actuals enable row level security;
alter table public.finance_files   enable row level security;

revoke all on public.finance_groups, public.finance_lines, public.finance_bills, public.finance_entries,
  public.finance_actuals, public.finance_files from public, anon, authenticated, service_role;
-- Lines and files are taken off, never deleted
grant select, insert, delete         on public.finance_groups  to service_role;
grant select, insert, update, delete on public.finance_lines, public.finance_bills, public.finance_entries, public.finance_actuals to service_role;
grant select, insert, update         on public.finance_files   to service_role;

-- What pools were sold for, by tier and month (Bermuda time). ⚠ LIVE PURCHASES ONLY: sandbox ones sit in
-- the same table. A refunded one counts for nothing until refunds are recorded with their day.
-- `others`: sales in another currency, which aren't in `cents`.
create or replace function public.staff_finance_sales()
returns table (source text, month date, cents bigint, others bigint)
language sql
stable
set search_path = ''
as $$
  select p.tier,
         date_trunc('month', p.purchased_at at time zone 'Atlantic/Bermuda')::date,
         coalesce(sum(p.amount_cents) filter (where p.currency_code in ('USD', 'BMD')), 0)::bigint,
         count(*) filter (where p.currency_code not in ('USD', 'BMD'))
  from public.pool_purchases p
  where p.environment = 'live' and p.status = 'completed'
  group by 1, 2
$$;
revoke all on function public.staff_finance_sales() from public, anon, authenticated;
grant execute on function public.staff_finance_sales() to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finance', 'finance', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

insert into public.finance_groups (key, name, kind, sort) values
  ('sales',     'Sales',             'sales', 10),
  ('off',       'Taken off sales',   'off',   20),
  ('running',   'Running SportPool', 'cost',  30),
  ('business',  'The business',      'cost',  40),
  ('marketing', 'Marketing',         'cost',  50)
on conflict (key) do nothing;

-- Once only: run again, this adds nothing
do $$
begin
  if exists (select 1 from public.finance_lines) then return; end if;

  insert into public.finance_lines (group_key, name, source, sort) values
    ('sales',    'Pool Plus',                 'plus',        10),
    ('sales',    'Pool Max',                  'max',         20),
    ('sales',    'Pool Ultra',                'ultra',       30),
    ('off',      'Refunds',                   'refunds',     10),
    ('off',      'Chargebacks',               'chargebacks', 20),
    ('off',      'Paddle’s fee',              'paddle_fee',  30),
    ('running',  'Supabase · database',       'entries',     10),
    ('running',  'API-Football · match data', 'entries',     20),
    ('running',  'Resend · emails',           'entries',     30),
    ('running',  'Vercel · website',          'entries',     40),
    ('running',  'Expo · app builds',         'entries',     50),
    ('running',  'Zoho · support email',      'entries',     60),
    ('business', 'Hugeicons · icons',         'entries',     10),
    ('business', 'Apple Developer',           'entries',     20),
    ('business', 'Google Play',               'entries',     30);

  -- The costs already recorded. One with a name we don't know gets a line of its own, so none is lost.
  insert into public.finance_lines (group_key, name, sort)
  select 'running', left(btrim(s.provider), 80), 100
  from public.subscription_periods s
  where s.monthly_cost_cents > 0
    and not exists (
      select 1 from public.finance_lines l
      where l.source = 'entries' and starts_with(lower(btrim(s.provider)), lower(split_part(l.name, ' ', 1))))
  group by 2;

  insert into public.finance_bills (line_id, what, amount_cents, currency, usd_cents, every, starts_on, ends_on)
  select l.id, left(nullif(btrim(s.plan_name), ''), 160), s.monthly_cost_cents, upper(s.currency), s.monthly_cost_cents, 'month', s.start_date, s.ended_at
  from public.subscription_periods s
  cross join lateral (
    select f.id from public.finance_lines f
    where f.source = 'entries' and starts_with(lower(btrim(s.provider)), lower(split_part(f.name, ' ', 1)))
    order by f.sort limit 1) l
  where s.monthly_cost_cents > 0 and (s.ended_at is null or s.ended_at > s.start_date);
end;
$$;
