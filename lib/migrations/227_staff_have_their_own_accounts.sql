-- =============================================================
-- 227 — Staff have their own accounts
-- =============================================================
-- Staff portal, step 1 (Ryan, 2026-12-28; drafts/2026-12-28_staff_portal_plan.md). sportpool.io/staff
-- replaces /admin/super. Its staff are Supabase Auth accounts of their own, on an @sportpool.io address,
-- marked app_metadata.staff when they're made. They are not players and have no public.users row.
--
--   staff         who works here. Rows are never deleted: someone who leaves is switched off, so the log
--                 keeps their name.
--   staff_log     every person, entry and pool staff open, and (from step 2) everything they change.
--                 Added to, never changed. It holds LINKS, not names: when a member deletes their
--                 account the link empties and nothing about them is left here.
--   staff_notes   notes for the team on a person or pool.
--
-- All three: RLS on, no policies, nothing granted to anon or authenticated. The portal's server reads
-- them as the service role after lib/staff/gate.ts has checked who is asking.
--
-- ⚠ handle_new_user is replaced from its LIVE body (read 2026-12-28), with one line added at the top.
-- =============================================================

create table if not exists public.staff (
  account_id   uuid primary key references auth.users(id) on delete restrict,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  -- The gate compares this with the address on the sign-in, every call.
  email        text not null unique check (email = lower(email) and email like '%_@sportpool.io'),
  role         text not null check (role in ('support', 'super_admin')),
  active       boolean not null default true,
  added_by     uuid references public.staff(account_id),
  created_at   timestamptz not null default now(),
  switched_off_at timestamptz
);

comment on table public.staff is
  'Staff portal (227): who can sign in at /staff. Service role only. Never deleted, only switched off.';

create table if not exists public.staff_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  staff_id  uuid not null references public.staff(account_id),
  kind      text not null check (char_length(kind) between 1 and 40),
  summary   text not null check (char_length(summary) between 1 and 300),
  why       text check (char_length(why) <= 500),
  user_id   uuid references public.users(user_id) on delete set null,
  pool_id   uuid references public.pools(pool_id) on delete set null,
  entry_id  uuid references public.pool_entries(entry_id) on delete set null
);

comment on table public.staff_log is
  'Staff portal (227): what staff opened and did. Add only. Links, never names, so deleting an account '
  'leaves nothing about the member here. Service role only.';

create index if not exists staff_log_at_idx    on public.staff_log (at desc, id desc);
create index if not exists staff_log_staff_idx on public.staff_log (staff_id, at desc);
create index if not exists staff_log_user_idx  on public.staff_log (user_id, at desc)  where user_id is not null;
create index if not exists staff_log_pool_idx  on public.staff_log (pool_id, at desc)  where pool_id is not null;
create index if not exists staff_log_entry_idx on public.staff_log (entry_id)          where entry_id is not null;

create table if not exists public.staff_notes (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  staff_id  uuid not null references public.staff(account_id),
  user_id   uuid references public.users(user_id) on delete cascade,
  pool_id   uuid references public.pools(pool_id) on delete cascade,
  body      text not null check (char_length(btrim(body)) between 1 and 4000),
  check (num_nonnulls(user_id, pool_id) = 1)
);

comment on table public.staff_notes is
  'Staff portal (227): a note for the team on one person or one pool. Service role only.';

create index if not exists staff_notes_user_idx on public.staff_notes (user_id, at desc) where user_id is not null;
create index if not exists staff_notes_pool_idx on public.staff_notes (pool_id, at desc) where pool_id is not null;

alter table public.staff       enable row level security;
alter table public.staff_log   enable row level security;
alter table public.staff_notes enable row level security;

revoke all on public.staff, public.staff_log, public.staff_notes from public, anon, authenticated, service_role;
grant select, insert, update on public.staff       to service_role;
grant select, insert         on public.staff_log   to service_role;
grant select, insert         on public.staff_notes to service_role;

-- The log can't be changed or cleared. The one update allowed through is a deleted member, pool or
-- entry emptying its own link (ON DELETE SET NULL is an UPDATE, and it fires this trigger).
create or replace function public.staff_log_is_kept()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if (new.user_id  is null or new.user_id  is not distinct from old.user_id)
       and (new.pool_id  is null or new.pool_id  is not distinct from old.pool_id)
       and (new.entry_id is null or new.entry_id is not distinct from old.entry_id)
       and (to_jsonb(new) - 'user_id' - 'pool_id' - 'entry_id')
         = (to_jsonb(old) - 'user_id' - 'pool_id' - 'entry_id')
    then
      return new;
    end if;
  end if;
  raise exception 'the staff log can''t be changed' using errcode = '42501';
end;
$$;

drop trigger if exists staff_log_kept on public.staff_log;
create trigger staff_log_kept before update or delete on public.staff_log
  for each row execute function public.staff_log_is_kept();
drop trigger if exists staff_log_not_cleared on public.staff_log;
create trigger staff_log_not_cleared before truncate on public.staff_log
  for each statement execute function public.staff_log_is_kept();

revoke all on function public.staff_log_is_kept() from public, anon, authenticated;

-- One search, for Home. Letters are compared as typed: strpos, not LIKE, so % and _ are only letters.
-- `total` is how many matched before the limit, per kind.
create or replace function public.staff_search(p_q text, p_limit int default 25)
returns table (kind text, id uuid, total bigint)
language sql
stable
set search_path = ''
as $$
  with q as (
    select lower(btrim(p_q)) as t, least(greatest(coalesce(p_limit, 25), 1), 50) as n
  ),
  people as (
    select u.user_id as id, count(*) over () as total,
           row_number() over (order by
             case
               when lower(u.username) = q.t or lower(u.email) = q.t or lower(u.full_name) = q.t then 0
               when starts_with(lower(u.username), q.t) or starts_with(lower(u.full_name), q.t)
                 or starts_with(lower(u.email), q.t) then 1
               when strpos(lower(u.full_name), ' ' || q.t) > 0 then 2
               else 3
             end, lower(u.username), u.user_id) as place
    from public.users u, q
    where char_length(q.t) >= 2
      and (strpos(lower(coalesce(u.full_name, '')), q.t) > 0
        or strpos(lower(coalesce(u.username, '')), q.t) > 0
        or strpos(lower(coalesce(u.email, '')), q.t) > 0)
  ),
  found_pools as (
    select p.pool_id as id, count(*) over () as total,
           row_number() over (order by
             case
               when lower(p.pool_code) = q.t or lower(p.pool_name) = q.t then 0
               when starts_with(lower(p.pool_name), q.t) or starts_with(lower(p.pool_code), q.t) then 1
               when strpos(lower(p.pool_name), ' ' || q.t) > 0 then 2
               else 3
             end, (p.status = 'open') desc, lower(p.pool_name), p.pool_id) as place
    from public.pools p, q
    where char_length(q.t) >= 2
      and (strpos(lower(coalesce(p.pool_name, '')), q.t) > 0
        or strpos(lower(coalesce(p.brand_name, '')), q.t) > 0
        or strpos(lower(coalesce(p.pool_code, '')), q.t) > 0)
  )
  select r.kind, r.id, r.total
  from (
    select 'pool'::text as kind, fp.id, fp.total, fp.place from found_pools fp
    union all
    select 'person'::text, pe.id, pe.total, pe.place from people pe
  ) r, q
  where r.place <= q.n
  order by r.kind desc, r.place
$$;

revoke all on function public.staff_search(text, int) from public, anon, authenticated;
grant execute on function public.staff_search(text, int) to service_role;

-- A staff account isn't a player: no profile.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  requested text;
  requested_full_name text;
  base_username text;
  candidate text;
  violated text;
  n int := 0;
BEGIN
  -- 227: only the server can set app metadata, so a sign-up can't claim this.
  IF COALESCE(NEW.raw_app_meta_data->>'staff', '') = 'true' THEN
    RETURN NEW;
  END IF;

  -- Chosen username from the signup call. Client-controlled, so it is
  -- sanitized to the same rules the signup forms enforce (3-20 chars,
  -- letters/digits/underscore); anything else falls back to the email
  -- prefix.
  requested := NEW.raw_user_meta_data->>'username';
  requested_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', '');

  IF requested IS NOT NULL THEN
    requested := regexp_replace(requested, '[^a-zA-Z0-9_]', '', 'g');
    IF length(requested) < 3 OR length(requested) > 20 THEN
      requested := NULL;
    END IF;
  END IF;

  base_username := COALESCE(requested, SPLIT_PART(NEW.email, '@', 1));
  base_username := regexp_replace(base_username, '[^a-zA-Z0-9_]', '', 'g');
  IF length(base_username) < 3 THEN
    -- Degenerate email prefixes (e.g. "ab@..."): derive a stable
    -- fallback from the auth user id.
    base_username := 'player_' || substr(replace(NEW.id::text, '-', ''), 1, 8);
  END IF;
  base_username := left(base_username, 20);

  -- Insert, suffixing the username on collision (rsmith -> rsmith1 ->
  -- rsmith2 ...). Only username collisions are retried; any other
  -- constraint violation (e.g. duplicate email) re-raises unchanged.
  candidate := base_username;
  LOOP
    BEGIN
      INSERT INTO public.users (auth_user_id, email, username, full_name)
      VALUES (NEW.id, NEW.email, candidate, requested_full_name);
      RETURN NEW;
    EXCEPTION WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
      IF violated IS DISTINCT FROM 'users_username_key' OR n >= 50 THEN
        RAISE;
      END IF;
      n := n + 1;
      candidate := left(base_username, 20 - length(n::text)) || n::text;
    END;
  END LOOP;
END;
$function$;
