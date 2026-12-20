-- =============================================================
-- 219 — A member's answer to "This pool has a public page" is theirs, given through the server
-- =============================================================
-- Found by 218's own proof (2026-12-20, rolled back, as non-super users): a pool admin COULD set
-- pool_members.public_page_seen_at on their members. 151's guard returns early for a pool admin —
-- "role and fees" — without limiting the columns, so any column added since is theirs to write. An
-- admin turning on a public page could have marked every member as answered, and nobody would be
-- told their name is on it: the one thing 218 exists to guarantee.
--
-- Fix: one check, before the admin pass-through — nobody but the server (and a super admin, who may
-- change anything) changes public_page_seen_at. The member answers through
-- POST /api/pools/[pool_id]/public-page, which runs as the service role.
--
-- ⚠ Replaces guard_pool_member_privileges from its LIVE text (pg_get_functiondef, 2026-12-20, prosrc
-- md5 5afee759aec31b425d1af24f02254bab), which matches 151 — the only file that defines it. Nothing
-- else in it changes.
-- =============================================================

create or replace function public.guard_pool_member_privileges()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  -- ⭐ auth.uid() is NULL for the service role, for migrations and for the SQL editor — trusted
  -- server-side contexts. A super admin may change anything too.
  if auth.uid() is null or public.is_super_admin() then
    return new;
  end if;

  -- Nobody else moves a membership between pools or people, or rewrites when it began.
  if new.member_id is distinct from old.member_id
     or new.pool_id  is distinct from old.pool_id
     or new.user_id  is distinct from old.user_id
     or new.joined_at is distinct from old.joined_at
  then
    raise exception 'pool_members: % may not change a membership''s member_id, pool_id, user_id or joined_at',
      auth.uid()
      using errcode = '42501';
  end if;

  -- ⬅ 219. The answer to "This pool has a public page" is the member's, given through the server —
  -- never set by a pool admin (who could otherwise mark every member as told).
  if new.public_page_seen_at is distinct from old.public_page_seen_at then
    raise exception 'pool_members: % may not change public_page_seen_at; it is set by the server',
      auth.uid()
      using errcode = '42501';
  end if;

  -- A pool admin manages their own pool's members: role and fees. The RLS policy "Pool admins can
  -- update members" already limits them to rows of pools they administer; this re-checks it so
  -- the trigger does not depend on which policy let the row through.
  if public.is_pool_admin(old.pool_id) then
    return new;
  end if;

  -- Everyone else is a member editing their own row: only their own reading state may change.
  if (to_jsonb(new) - array['has_seen_how_to_play', 'last_read_at'])
     is distinct from
     (to_jsonb(old) - array['has_seen_how_to_play', 'last_read_at'])
  then
    raise exception 'pool_members: % may only change has_seen_how_to_play and last_read_at on their own membership',
      auth.uid()
      using errcode = '42501';
  end if;

  return new;
end;
$function$;
