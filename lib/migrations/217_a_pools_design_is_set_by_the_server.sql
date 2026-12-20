-- =====================================================================================================
-- 217 · A pool's design is set by the server
-- =====================================================================================================
-- Customize Design, step 1 (drafts/2026-12-20_customize_design_plan.md). Pool admins are about to
-- design their own pool — logo or emoji, banner name, colours, a landing page and its web address —
-- through `/api/pools/[pool_id]/design`, which checks every value and writes with the service role.
--
-- ⚠ THE GAP THIS CLOSES, which is live before it: nothing in the database stopped a pool admin writing
-- the design columns. The pools UPDATE policies (044) carry no column limit, and the Settings tabs on
-- the website and in the app update `pools` straight from the client. So a pool admin could set a
-- `brand_slug` — and with it a public page at /play/<slug> — or any colour, with no check at all. The
-- INSERT policy only checks `admin_user_id` (see 154), so a pool could also be CREATED with a design.
--
-- Three parts:
--   1. Record the design columns and the unique address index. Both were made in the dashboard and
--      are in no migration; `if not exists` makes this a no-op on production and a faithful schema
--      anywhere else.
--   2. Two switches for the landing page: on/off, and whether the pool's description shows under its
--      title. Defaults keep today's behaviour (the one live landing page stays on; no description).
--   3. The guard, in the shape of 154's `guard_pool_crew_id`: an end-user role (`authenticated`,
--      `anon`) may not set any design column on INSERT, nor change one on UPDATE. Everything else —
--      the service role behind the API routes, a security-definer function, the dashboard — passes.
--      UPDATE compares old and new, so the Settings tab saving the whole row unchanged still works.
--
-- Rollback (the columns can stay; nothing reads the two new ones yet):
--   drop trigger pools_guard_design on public.pools;
--   drop function public.guard_pool_design();
--
-- Proof: scripts/verify-pool-design-guard.sql, run as a NON-super pool admin, rolls itself back.
-- =====================================================================================================

-- ── 1. what is already there ────────────────────────────────────────────────────────────────────
alter table public.pools
  add column if not exists brand_name        text,
  add column if not exists brand_slug        text,
  add column if not exists brand_emoji       text,
  add column if not exists brand_color       text,
  add column if not exists brand_accent      text,
  add column if not exists brand_logo_url    text,
  add column if not exists brand_landing_url text,
  add column if not exists brand_prize_1st   text,
  add column if not exists brand_prize_2nd   text,
  add column if not exists brand_prize_3rd   text;

create unique index if not exists pools_brand_slug_unique
  on public.pools (brand_slug) where brand_slug is not null;

-- ── 2. the landing page's two switches ──────────────────────────────────────────────────────────
alter table public.pools
  add column if not exists brand_landing_on       boolean not null default true,
  add column if not exists brand_show_description boolean not null default false;

comment on column public.pools.brand_landing_on is
  'Customize Design: the admin''s on/off for /play/<brand_slug>. A completed pool''s page is off regardless (217).';
comment on column public.pools.brand_show_description is
  'Customize Design: show the pool''s description under the landing page''s title (217).';

-- ── 3. the guard ────────────────────────────────────────────────────────────────────────────────
create or replace function public.guard_pool_design()
returns trigger
language plpgsql
security invoker          -- current_user must be the caller's role (see 152, 154)
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.brand_name is not null or new.brand_slug is not null or new.brand_emoji is not null
       or new.brand_color is not null or new.brand_accent is not null or new.brand_logo_url is not null
       or new.brand_landing_url is not null or new.brand_prize_1st is not null
       or new.brand_prize_2nd is not null or new.brand_prize_3rd is not null
       or new.brand_landing_on is distinct from true or new.brand_show_description is distinct from false
    then
      raise exception 'pools: a pool''s design is set by the server only' using errcode = '42501';
    end if;
    return new;
  end if;

  if (new.brand_name, new.brand_slug, new.brand_emoji, new.brand_color, new.brand_accent,
      new.brand_logo_url, new.brand_landing_url, new.brand_prize_1st, new.brand_prize_2nd,
      new.brand_prize_3rd, new.brand_landing_on, new.brand_show_description)
     is distinct from
     (old.brand_name, old.brand_slug, old.brand_emoji, old.brand_color, old.brand_accent,
      old.brand_logo_url, old.brand_landing_url, old.brand_prize_1st, old.brand_prize_2nd,
      old.brand_prize_3rd, old.brand_landing_on, old.brand_show_description)
  then
    raise exception 'pools: a pool''s design is set by the server only' using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function public.guard_pool_design() is
  'pools.brand_*: never set or changed by an end-user role; the server (service role) writes them '
  'after /api/pools/[pool_id]/design has checked them. See 217.';

drop trigger if exists pools_guard_design on public.pools;
create trigger pools_guard_design
  before insert or update of
    brand_name, brand_slug, brand_emoji, brand_color, brand_accent, brand_logo_url, brand_landing_url,
    brand_prize_1st, brand_prize_2nd, brand_prize_3rd, brand_landing_on, brand_show_description
  on public.pools
  for each row
  execute function public.guard_pool_design();
