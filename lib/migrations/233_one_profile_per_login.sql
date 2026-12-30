-- 233 — one profile per login, made only by sign-up
--
-- The rule "Users can insert own profile" let any signed-in member add a SECOND users row for their own
-- login, with is_super_admin = true: 145's guard runs on UPDATE only, and auth_user_id was not unique.
-- is_super_admin() then answered yes. Found 2026-12-29 while mapping the super admin powers; no login had
-- two profiles that day. Nothing of ours inserts a profile as a member: sign-up is handle_new_user(),
-- SECURITY DEFINER and owned by postgres, so neither the rule nor the right below applies to it.
--
-- Undo:
--   grant insert on public.users to anon, authenticated;
--   create policy "Users can insert own profile" on public.users for insert to authenticated
--     with check (auth_user_id = (select auth.uid()));
--   drop index public.users_one_per_login;
--   alter table public.admin_audit_log drop column by_staff;

set local lock_timeout = '3s';

drop policy if exists "Users can insert own profile" on public.users;
revoke insert on public.users from anon, authenticated;
create unique index if not exists users_one_per_login on public.users (auth_user_id) where auth_user_id is not null;

-- Who was staff when they did it. The Activity log reads the performer's is_super_admin today, which is
-- about to be switched off for everyone.
alter table public.admin_audit_log add column if not exists by_staff boolean not null default false;
update public.admin_audit_log l set by_staff = true
  from public.users u where u.user_id = l.performed_by and u.is_super_admin and not l.by_staff;
