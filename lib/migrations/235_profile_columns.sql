-- 235: members read each other's names and avatars; everything else on a profile is the server's.
--
-- `users` rows stay visible: pools, picks and Banter all find people through them. What each role may
-- read is now a list of columns, so a column added later starts hidden until it's granted here.
-- Writes are unchanged. Needs 729abf8b live first (the website stopped reading email as the member).
--
-- UNDO: grant select on public.users to anon, authenticated;
begin;

revoke select on public.users from public, anon, authenticated;

-- user_id, auth_user_id and is_super_admin are what the access rules look people up by.
grant select (
  user_id, auth_user_id, username, full_name, avatar_url, avatar_colour, avatar_build,
  created_at, hide_name_on_public_pages, is_super_admin
) on public.users to authenticated;

-- Signed out: only what "is this username taken?" and the access rules need.
grant select (user_id, auth_user_id, username, is_super_admin) on public.users to anon;

commit;
