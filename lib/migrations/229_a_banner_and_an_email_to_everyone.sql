-- =============================================================
-- 229 — A banner at the top of Home, and an email to everyone, from /staff
-- =============================================================
-- Staff portal, step 3 (drafts/2026-12-28_staff_portal_plan.md).
--
--   site_banners       one message at the top of Home, between two times. Two can never overlap: the
--                      database refuses it (site_banners_one_at_a_time).
--   site_banner_views  one row per member per banner: when they first saw it, and if they closed it.
--                      Goes with the member when they delete their account.
--   site_emails        one row per email sent to everyone from /staff. The id is the one-time key: the
--                      row is written BEFORE the email goes, so the same message can't go twice.
--                      `sent_at` stays empty when nobody can say whether it went.
--
-- A message sent both ways has the SAME id and `created_at` in site_banners and site_emails.
--
-- ⚠ `sent_announcements` and `broadcast_log` can't hold these: their `sent_by` points at `users`, and
--   a member of staff isn't one. No email addresses are kept here, only how many.
--
-- All three: RLS on, no policies, nothing granted to anon or authenticated. Members reach their
-- banner through /api/me/banner; staff through /staff/api after the gate.
-- =============================================================

create table if not exists public.site_banners (
  id          uuid primary key,
  title       text not null check (char_length(btrim(title)) between 1 and 60),
  body        text not null check (char_length(btrim(body)) between 1 and 140),
  link_label  text check (char_length(btrim(link_label)) between 1 and 24),
  -- A page on sportpool.io, never another site: "//other.com" and "/\other.com" are other sites.
  link_path   text check (link_path ~ '^/([^/\\[:cntrl:][:space:]][^\\[:cntrl:][:space:]]*)?$' and char_length(link_path) <= 300),
  tone        text not null default 'news' check (tone in ('news', 'problem')),
  shows_from  timestamptz not null default now(),
  shows_until timestamptz not null,
  created_at  timestamptz not null default now(),
  created_by  uuid not null references public.staff(account_id),
  ended_at    timestamptz,
  ended_by    uuid references public.staff(account_id),
  check (shows_until > shows_from),
  check ((link_label is null) = (link_path is null)),
  constraint site_banners_one_at_a_time
    exclude using gist (tstzrange(shows_from, shows_until) with &&) where (ended_at is null)
);
comment on table public.site_banners is
  'Staff portal (229): the message at the top of Home. Never two at once. Service role only.';
create index if not exists site_banners_created_idx on public.site_banners (created_at desc);

create table if not exists public.site_banner_views (
  banner_id uuid not null references public.site_banners(id) on delete cascade,
  user_id   uuid not null references public.users(user_id) on delete cascade,
  seen_at   timestamptz not null default now(),
  closed_at timestamptz,
  primary key (banner_id, user_id)
);
comment on table public.site_banner_views is
  'Staff portal (229): who has seen a Home banner, and who closed it. Service role only.';
create index if not exists site_banner_views_user_idx on public.site_banner_views (user_id);

create table if not exists public.site_emails (
  id              uuid primary key,
  title           text not null check (char_length(btrim(title)) between 1 and 60),
  body            text not null check (char_length(btrim(body)) between 1 and 140),
  link_label      text check (char_length(btrim(link_label)) between 1 and 24),
  link_path       text check (link_path ~ '^/([^/\\[:cntrl:][:space:]][^\\[:cntrl:][:space:]]*)?$' and char_length(link_path) <= 300),
  created_at      timestamptz not null default now(),
  created_by      uuid not null references public.staff(account_id),
  recipient_count int not null check (recipient_count >= 0),
  broadcast_id    text,
  sent_at         timestamptz,
  check ((link_label is null) = (link_path is null))
);
comment on table public.site_emails is
  'Staff portal (229): each email sent to everyone. The id is its one-time key. Service role only.';
create index if not exists site_emails_created_idx on public.site_emails (created_at desc);

alter table public.site_banners      enable row level security;
alter table public.site_banner_views enable row level security;
alter table public.site_emails       enable row level security;

revoke all on public.site_banners, public.site_banner_views, public.site_emails from public, anon, authenticated, service_role;
grant select, insert, update         on public.site_banners      to service_role;
grant select, insert, update         on public.site_banner_views to service_role;
-- Delete: an email that certainly never went gives its key back.
grant select, insert, update, delete on public.site_emails       to service_role;

-- Puts a banner up, or books it. Whatever is showing when it starts stops then; anything booked
-- inside its time is called off. All in one go, so there is never a gap or a clash.
create or replace function public.staff_put_banner(
  p_id uuid, p_staff uuid, p_title text, p_body text, p_link_label text, p_link_path text,
  p_tone text, p_from timestamptz, p_until timestamptz, p_at timestamptz
) returns void
language plpgsql
set search_path = ''
as $$
declare
  starts timestamptz := greatest(coalesce(p_from, now()), now());
begin
  perform pg_advisory_xact_lock(hashtext('site_banners'));
  update public.site_banners b set shows_until = starts
   where b.ended_at is null and b.shows_from < starts and b.shows_until > starts;
  update public.site_banners b set ended_at = now(), ended_by = p_staff
   where b.ended_at is null and b.shows_from >= starts and b.shows_from < p_until;
  insert into public.site_banners (id, title, body, link_label, link_path, tone, shows_from, shows_until, created_at, created_by)
  values (p_id, p_title, p_body, p_link_label, p_link_path, p_tone, starts, p_until, p_at, p_staff);
end;
$$;
revoke all on function public.staff_put_banner(uuid, uuid, text, text, text, text, text, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.staff_put_banner(uuid, uuid, text, text, text, text, text, timestamptz, timestamptz, timestamptz) to service_role;

-- How many members saw each banner, and how many closed it.
create or replace function public.staff_banner_reach(p_ids uuid[])
returns table (banner_id uuid, seen bigint, closed bigint)
language sql
stable
set search_path = ''
as $$
  select v.banner_id, count(*), count(v.closed_at)
    from public.site_banner_views v
   where v.banner_id = any (p_ids)
   group by v.banner_id
$$;
revoke all on function public.staff_banner_reach(uuid[]) from public, anon, authenticated;
grant execute on function public.staff_banner_reach(uuid[]) to service_role;
