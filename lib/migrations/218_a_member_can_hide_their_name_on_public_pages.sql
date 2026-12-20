-- =============================================================
-- 218 — A member can hide their name on public pages, and is told once when one turns on
-- =============================================================
-- Customize Design step 7, piece 4 (Ryan, 2026-12-20: "Yes, build it"). A pool's landing page and
-- its TV board show members' names to anyone with the link. Decided 20 Dec: the names are the ones
-- members play under (never an email); members are told once when a page turns on; and each can
-- hide theirs on public pages, which shows their initials instead.
--
--   users.hide_name_on_public_pages   the member's own switch (Profile → Account, web and app).
--                                     One switch for every public page. Writable by its owner: the
--                                     users guard (guard_users_privilege_columns) is a deny-list
--                                     of privilege columns, and this is not one.
--   pool_members.public_page_seen_at  when the member answered "This pool has a public page" in
--                                     Activity → Needs you. NULL = not yet. Written by the server
--                                     only: 151's guard is an allow-list, so a member can't set it
--                                     from the client, and the answer route runs as the service role.
--   public_page_on                    the push that goes with it, once per pool per member (the
--                                     outbox's dedup key makes it once; no stamp on pools, so 217's
--                                     design guard is untouched).
--
-- Disclosure gate: "When one of your pools gets a public page, we tell you once, because your name
-- shows on it, and you can show your initials instead." — the mechanism, in one sentence.
-- =============================================================

alter table public.users
  add column if not exists hide_name_on_public_pages boolean not null default false;

comment on column public.users.hide_name_on_public_pages is
  'Customize Design (218): show this member''s initials, not their name, on public pages (/play, /tv).';

alter table public.pool_members
  add column if not exists public_page_seen_at timestamptz;

comment on column public.pool_members.public_page_seen_at is
  'Customize Design (218): when this member answered "This pool has a public page" in Activity. Server-written.';

insert into public.notification_types
  (type_key, category, modes, channels, is_transactional, expires, expiry_window, status, disclosure_sentence)
values
-- registry rows: begin
  ('public_page_on', 'POOL_ACTIVITY', null, '{push}', false, 'never', null, 'live', 'When one of your pools gets a public page, we tell you once, because your name shows on it, and you can show your initials instead.')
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
