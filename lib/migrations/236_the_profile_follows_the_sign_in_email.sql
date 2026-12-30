-- 236: changing your email changes it everywhere
--
-- A member's email is stored twice: auth.users, which signs them in, and users.email, which every notice
-- goes to. Changing it on the Account page only ever changed the first. The sign-in address is the real
-- one; the website's job (lib/account/emailChanges.ts) makes the profile follow it, through these.
--
-- 1. member_email_changes()   accounts where the two differ. `taken`: another profile has the new address.
-- 2. follow_member_email()    moves one profile, and remembers the old address in the same step.
-- 3. old_member_emails        old addresses still to come off the mailing list. Emptied as they do.
-- 4. Members can't write the email on their own profile: nothing had confirmed it was theirs.
--
-- APPLIED to production 2026-12-30.
--
-- Service role only. Changes nobody's address by itself. Safe to run twice, and before the website.
--
-- UNDO: run guard_users_privilege_columns() below without its email line, then
--   drop function public.member_email_changes(), public.follow_member_email(uuid, text, text);
--   drop table public.old_member_emails;

set local lock_timeout = '3s';

create table if not exists public.old_member_emails (
  email text primary key,
  since timestamptz not null default now()
);
comment on table public.old_member_emails is 'Old addresses still to come off the mailing list (236). Service role only.';
alter table public.old_member_emails enable row level security;
revoke all on public.old_member_emails from public, anon, authenticated, service_role;
grant select, delete on public.old_member_emails to service_role;

create or replace function public.member_email_changes()
returns table (user_id uuid, username text, full_name text, old_email text, new_email text, taken boolean)
language sql
volatile
security definer
set search_path = ''
as $$
  select u.user_id, u.username::text, u.full_name::text, u.email::text, a.email::text,
    exists (select 1 from public.users o where o.user_id <> u.user_id and lower(o.email) = lower(a.email))
  from public.users u
  join auth.users a on a.id = u.auth_user_id
  where a.email <> '' and a.deleted_at is null and a.email::text <> u.email::text
  -- One that keeps failing mustn't hold up the rest
  order by random()
$$;

-- False when the member, or their address, changed since the list was read.
create or replace function public.follow_member_email(p_user uuid, p_old text, p_new text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.users u set email = p_new
  where u.user_id = p_user and u.email::text = p_old
    and exists (select 1 from auth.users a where a.id = u.auth_user_id and a.email::text = p_new);
  if not found then
    return false;
  end if;
  -- Back to an address they left a moment ago: it stays on the list
  delete from public.old_member_emails o where lower(o.email) = lower(p_new);
  if lower(p_old) <> lower(p_new) then
    insert into public.old_member_emails (email) values (p_old) on conflict do nothing;
  end if;
  return true;
end;
$$;

revoke all on function public.member_email_changes(), public.follow_member_email(uuid, text, text) from public, anon, authenticated;
grant execute on function public.member_email_changes(), public.follow_member_email(uuid, text, text) to service_role;

-- From the live function (md5 ac397510332d799bcbb7e0168e4b49d2, 517 characters, 30 Dec 2026), plus email.
create or replace function public.guard_users_privilege_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.is_super_admin is distinct from old.is_super_admin
     or new.auth_user_id  is distinct from old.auth_user_id
     or new.user_id       is distinct from old.user_id
     or new.created_at    is distinct from old.created_at
     or new.email         is distinct from old.email
  then
    if auth.uid() is not null and not public.is_super_admin() then
      raise exception
        'users: % may not change is_super_admin, auth_user_id, user_id, created_at or email',
        auth.uid()
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$function$;
