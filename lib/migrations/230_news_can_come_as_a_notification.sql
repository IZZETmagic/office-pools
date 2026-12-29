-- =============================================================
-- 230 — News from SportPool can come as a phone notification, if a member asks for it
-- =============================================================
-- Staff portal, Broadcast (Ryan, 2026-12-29: "I want the phone notifications").
--
-- 179 made News email only, because phones had no switch for it: "a NEWS kind with push would be a
-- push no switch could stop". This adds the switch, so that rule goes.
--
-- ⚠ OFF UNTIL SWITCHED ON, unlike every other push switch. Apple (4.5.4) wants people to have chosen
--   promotional notifications. No row means off too: lib/push/categories.ts holds the same default.
--
--   site_pushes   one row per notification sent to everyone who asked, from /staff. The id is the
--                 one-time key, as in site_emails (229): written BEFORE anything goes. `sent_at` stays
--                 empty when the sending didn't finish. A message sent more than one way has the SAME
--                 id and created_at in each table. Who got it is in notification_deliveries.
-- =============================================================

alter table public.push_notification_preferences add column if not exists news boolean not null default false;

alter table public.notification_types drop constraint if exists notification_types_news_is_email_only;

insert into public.notification_types
  (type_key, category, modes, channels, is_transactional, expires, expiry_window, status, disclosure_sentence)
values
-- registry rows: begin
  ('sportpool_news_push', 'NEWS', null, '{push}', false, 'never', null, 'live', 'If you switch this on, now and then we''ll send you a notification about SportPool itself: something new, or a problem we''re fixing.')
-- registry rows: end
on conflict (type_key) do update set
  category = excluded.category,
  modes = excluded.modes,
  channels = excluded.channels,
  is_transactional = excluded.is_transactional,
  expires = excluded.expires,
  expiry_window = excluded.expiry_window,
  status = excluded.status,
  disclosure_sentence = excluded.disclosure_sentence;

create table if not exists public.site_pushes (
  id              uuid primary key,
  title           text not null check (char_length(btrim(title)) between 1 and 60),
  body            text not null check (char_length(btrim(body)) between 1 and 140),
  link_path       text check (link_path ~ '^/([^/\\[:cntrl:][:space:]][^\\[:cntrl:][:space:]]*)?$' and char_length(link_path) <= 300),
  created_at      timestamptz not null default now(),
  created_by      uuid not null references public.staff(account_id),
  recipient_count int not null check (recipient_count >= 0),
  phone_count     int check (phone_count >= 0),
  sent_at         timestamptz
);
comment on table public.site_pushes is
  'Staff portal (230): each phone notification sent to everyone who switched News on. The id is its one-time key. Service role only.';
create index if not exists site_pushes_created_idx on public.site_pushes (created_at desc);

alter table public.site_pushes enable row level security;
revoke all on public.site_pushes from public, anon, authenticated, service_role;
-- Delete: a notification that certainly never went gives its key back.
grant select, insert, update, delete on public.site_pushes to service_role;
