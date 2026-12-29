-- 228: a league pool's points are adjusted by the server only.
--
-- Older app builds record an adjustment and add it to `pool_entries.point_adjustment` themselves.
-- League leaderboards never read that column, so the admin saw it work and nothing moved. The
-- current website and app go through POST /api/pools/:id/entries/:id/adjust, on the service role.
--
-- This refuses the first of the old writes, the record, in a league pool. The old screens stop
-- there and show the message. World Cup pools are untouched.
--
-- ⚠ SECURITY INVOKER on purpose, as in 152: current_user must be the CALLER's role.
-- ⚠ The pool is the ENTRY's own and must match the `pool_id` sent, which is all the insert policy
--   checks. An entry the caller can't see is refused too.

create or replace function public.guard_league_adjustment()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not exists (
    select 1
      from public.pool_entries e
      join public.pools p on p.pool_id = e.pool_id
     where e.entry_id = new.entry_id
       and e.pool_id = new.pool_id
       and p.prediction_mode <> 'league_pickem'
  ) then
    raise exception 'Update the app or use the website to adjust points in this pool.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_league_adjustment() from public, anon, authenticated;

drop trigger if exists point_adjustments_league_guard on public.point_adjustments;
create trigger point_adjustments_league_guard
  before insert on public.point_adjustments
  for each row execute function public.guard_league_adjustment();
