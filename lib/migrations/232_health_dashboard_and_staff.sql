-- =============================================================
-- 232: System health, Errors, Dashboard, and staff who can't lock everybody out
-- =============================================================
-- For /staff (step 5).
--   server_errors   what went wrong on the server. The same thing again adds to its count.
--   job_beats       when each scheduled job last finished ON THE WEBSITE. cron.job_run_details only says
--                   Supabase asked, and it says "succeeded" while the site is down.
--   staff_health()  staff_dashboard()   one read each. The dashboard is counts only: no names.
--   a trigger       there's always a super admin who can get in.
--
-- Service role only. Safe to run twice, and safe before or after the website that uses it.
-- =============================================================

create table if not exists public.server_errors (
  id         bigint generated always as identity primary key,
  -- The route or the job. Never an address with an id in it.
  place      text not null check (char_length(place) between 1 and 120),
  -- Emails, ids and keys are taken out before it gets here (lib/errors/report.ts).
  what       text not null check (char_length(what) between 1 and 300),
  same       text generated always as (md5(place || ' ' || regexp_replace(what, '[0-9]+', '#', 'g'))) stored,
  times      integer not null default 1,
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references public.staff(account_id)
);
-- Again after it was handled is a new line.
create unique index if not exists server_errors_open_idx on public.server_errors (same) where handled_at is null;
create index if not exists server_errors_last_idx on public.server_errors (last_at desc);
comment on table public.server_errors is 'Errors on /staff (232): what went wrong on the server. Service role only.';

create table if not exists public.job_beats (
  job text primary key check (char_length(job) between 1 and 80),
  at  timestamptz not null default now(),
  ok  boolean not null,
  ms  integer not null check (ms >= 0)
);
comment on table public.job_beats is 'System health (232): when each scheduled job last finished on the website. Service role only.';

alter table public.server_errors enable row level security;
alter table public.job_beats     enable row level security;
revoke all on public.server_errors, public.job_beats from public, anon, authenticated, service_role;
grant select, update on public.server_errors to service_role;
grant select         on public.job_beats     to service_role;

create or replace function public.record_server_error(p_place text, p_what text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.server_errors where last_at < now() - interval '90 days';
  -- A flood of different errors can't fill the table
  if (select count(*) from public.server_errors where handled_at is null) >= 500 then
    return;
  end if;
  insert into public.server_errors as e (place, what)
  values (left(coalesce(nullif(btrim(p_place), ''), 'Unknown'), 120), left(coalesce(nullif(btrim(p_what), ''), 'No message'), 300))
  on conflict (same) where handled_at is null
  do update set times = e.times + 1, last_at = now(), what = excluded.what;
end;
$$;

create or replace function public.record_job(p_job text, p_ok boolean, p_ms integer, p_what text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.job_beats (job, at, ok, ms) values (p_job, now(), p_ok, greatest(p_ms, 0))
  on conflict (job) do update set at = excluded.at, ok = excluded.ok, ms = excluded.ms;
  if not p_ok then
    perform public.record_server_error(p_job, p_what);
  end if;
end;
$$;

-- Two super admins lowering each other at the same moment would both pass a check made in the website.
create or replace function public.staff_keeps_a_super_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.role = 'super_admin' and old.active
     and (tg_op = 'DELETE' or new.role <> 'super_admin' or not new.active)
  then
    -- One at a time: the second waits here, then sees what the first did
    perform pg_advisory_xact_lock(hashtext('staff_keeps_a_super_admin'));
    if not exists (
      select 1 from public.staff s
      where s.role = 'super_admin' and s.active and s.account_id <> old.account_id)
    then
      raise exception 'there has to be a super admin' using errcode = 'P0232';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists staff_keeps_a_super_admin on public.staff;
create trigger staff_keeps_a_super_admin before update or delete on public.staff
  for each row execute function public.staff_keeps_a_super_admin();

create or replace function public.staff_health()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
select jsonb_build_object(
  'sync', jsonb_build_object(
    'on', coalesce((select s.setting_value in ('true'::jsonb, '"true"'::jsonb) from public.sync_settings s where s.setting_key = 'sync_enabled'), false),
    'changed', (select s.updated_at from public.sync_settings s where s.setting_key = 'sync_enabled'),
    'last', (select max(r.started_at) from public.sync_runs r),
    'problems', (select count(*) from public.sync_runs r where r.started_at > now() - interval '1 hour' and jsonb_array_length(coalesce(r.errors, '[]')) > 0),
    -- The provider's day starts at midnight UTC
    'left', (select r.quota_remaining from public.sync_runs r
             where r.quota_remaining is not null and r.started_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'
             order by r.started_at desc limit 1)),
  -- Finished ten minutes ago or more, somebody picked it, and nobody has points for it
  'unscored', (
    select count(distinct f.fixture_id) from public.league_fixtures f
    join public.league_predictions p on p.fixture_id = f.fixture_id
    where f.is_completed and f.completed_at between now() - interval '14 days' and now() - interval '10 minutes'
      and not exists (select 1 from public.league_match_scores s where s.fixture_id = p.fixture_id and s.entry_id = p.entry_id)),
  'stuck', (
    select count(*) from public.notification_outbox o
    where o.processed_at is null and coalesce(o.next_attempt_at, o.created_at) < now() - interval '10 minutes'),
  'sent', (
    select coalesce(jsonb_object_agg(x.channel, jsonb_build_object('sent', x.sent, 'failed', x.failed)), '{}') from (
      select d.channel,
        count(*) filter (where d.status = 'sent') as sent,
        count(*) filter (where d.status = 'failed' or d.receipt_status not in ('ok', 'DeviceNotRegistered')) as failed
      from public.notification_deliveries d where d.created_at > now() - interval '24 hours' group by 1) x),
  'undelivered', (
    select coalesce(jsonb_agg(x order by x.last desc), '[]') from (
      select d.channel, left(coalesce(d.error, d.receipt_status), 200) as why,
        count(distinct coalesce(d.user_id::text, d.address)) as people, count(*) as times, max(d.created_at) as last
      from public.notification_deliveries d
      where d.created_at > now() - interval '7 days' and (d.status = 'failed' or d.receipt_status <> 'ok')
      group by 1, 2 order by 5 desc limit 12) x),
  'jobs', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'job', j.jobname, 'schedule', j.schedule, 'on', j.active,
      -- One that calls the website is judged by the website's own word
      'site', j.command ilike '%net.http_post%',
      'at', case when j.command ilike '%net.http_post%' then b.at else r.start_time end,
      'ok', case when j.command ilike '%net.http_post%' then b.ok else r.status <> 'failed' end) order by j.jobname), '[]')
    from cron.job j
    left join public.job_beats b on b.job = j.jobname
    left join (select d.jobid, max(d.runid) as runid from cron.job_run_details d group by 1) l on l.jobid = j.jobid
    left join cron.job_run_details r on r.runid = l.runid),
  'competitions', (
    select coalesce(jsonb_agg(jsonb_build_object('name', s.competition_name, 'matches', x.n, 'live', x.live, 'next', n.kickoff_at, 'matchweek', n.matchweek_number)
      order by n.kickoff_at nulls last, s.competition_name), '[]')
    from public.league_seasons s
    join lateral (select count(*) as n, count(*) filter (where f.status = 'live') as live from public.league_fixtures f where f.season_id = s.season_id) x on true
    left join lateral (
      select f.kickoff_at, m.matchweek_number from public.league_fixtures f
      left join public.league_matchweeks m on m.matchweek_id = f.matchweek_id
      where f.season_id = s.season_id and f.status = 'scheduled' and f.kickoff_at > now()
      order by f.kickoff_at limit 1) n on true),
  'slow', (
    select coalesce(jsonb_agg(x order by x.slow desc), '[]') from (
      select a.endpoint as call, count(*) as times,
        round(percentile_cont(0.5)  within group (order by a.response_time_ms))::int as usual,
        round(percentile_cont(0.95) within group (order by a.response_time_ms))::int as slow
      from public.api_perf_log a where a.created_at > now() - interval '24 hours'
      group by 1 having count(*) >= 5 order by 4 desc limit 6) x),
  'errors', (
    select coalesce(jsonb_agg(x order by (x.handled is not null), x.last desc), '[]') from (
      select e.id, e.place, e.what, e.times, e.last_at as last, e.handled_at as handled, s.name as by
      from public.server_errors e left join public.staff s on s.account_id = e.handled_by
      where e.handled_at is null or e.handled_at > now() - interval '7 days'
      order by (e.handled_at is not null), e.last_at desc limit 30) x),
  'open_errors', (select count(*) from public.server_errors e where e.handled_at is null),
  'size', jsonb_build_object(
    'database', pg_database_size(current_database()),
    'pictures', (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o))
)
$$;

-- p_before: where the period before this one starts, or null for no comparison.
create or replace function public.staff_dashboard(p_from timestamptz, p_before timestamptz, p_parts integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
-- Everybody's picks, once per entry and hour.
with picks as materialized (
  select e.user_id, x.at
  from (
    select p.entry_id, min(p.created_at) as at from public.league_predictions p group by p.entry_id, date_trunc('hour', p.created_at, 'UTC')
    union all select p.entry_id, min(p.created_at) from public.league_table_predictions p group by p.entry_id, date_trunc('hour', p.created_at, 'UTC')
    union all select p.entry_id, min(p.created_at) from public.predictions p group by p.entry_id, date_trunc('hour', p.created_at, 'UTC')
    union all select p.entry_id, p.created_at from public.league_lms_picks p
    union all select e.entry_id, coalesce(e.predictions_submitted_at, e.predictions_last_saved_at) from public.pool_entries e
              where coalesce(e.predictions_submitted_at, e.predictions_last_saved_at) is not null) x
  join public.pool_entries e on e.entry_id = x.entry_id
),
happened as materialized (
  select 'playing' as kind, p.user_id as id, p.at from picks p where p.at >= coalesce(p_before, p_from)
  union all select 'people', u.user_id, u.created_at from public.users u where u.created_at >= coalesce(p_before, p_from)
  union all select 'pools', o.pool_id, o.created_at from public.pools o where o.created_at >= coalesce(p_before, p_from)
),
totals as (
  select k.kind, count(distinct h.id) filter (where h.at >= p_from) as n, count(distinct h.id) filter (where h.at < p_from) as before
  from (values ('playing'), ('people'), ('pools')) k(kind) left join happened h on h.kind = k.kind group by 1
),
parts as (
  select k.kind, jsonb_agg(coalesce(c.n, 0) order by g.i) as line
  from (values ('playing'), ('people'), ('pools')) k(kind)
  cross join generate_series(1, p_parts) g(i)
  left join (
    select h.kind, least(width_bucket(extract(epoch from h.at)::float8, extract(epoch from p_from)::float8, extract(epoch from now())::float8, p_parts), p_parts) as i, count(distinct h.id) as n
    from happened h where h.at >= p_from group by 1, 2) c on c.kind = k.kind and c.i = g.i
  group by 1
),
locked as (
  select distinct on (m.season_id) m.season_id, m.matchweek_id, m.matchweek_number, m.lock_at
  from public.league_matchweeks m where m.lock_at <= now() order by m.season_id, m.lock_at desc
),
due as (
  select e.entry_id, exists (
    select 1 from public.league_predictions p join public.league_fixtures f on f.fixture_id = p.fixture_id
    where p.entry_id = e.entry_id and f.matchweek_id = l.matchweek_id) as made
  from locked l
  join public.pools o on o.league_season_id = l.season_id and o.archived_at is null and o.league_mode in ('pickem', 'showdown')
   and coalesce(o.league_start_matchweek, 1) <= l.matchweek_number
  join public.pool_entries e on e.pool_id = o.pool_id and e.retired_at is null and e.created_at < l.lock_at
),
fresh as (
  select u.user_id, u.created_at,
    exists (select 1 from public.pool_members m where m.user_id = u.user_id) as joined,
    w.user_id is not null as picked
  -- ⚠ A join, not `in (select … from picks)`: that walked the whole list for each person, five seconds
  from public.users u left join (select distinct p.user_id from picks p) w on w.user_id = u.user_id
  where u.created_at >= p_from
),
ran as (select distinct o.admin_user_id as id from public.pools o where o.league_season_id is null and o.admin_user_id is not null)
select jsonb_build_object(
  'tiles', (select jsonb_object_agg(t.kind, jsonb_build_object('n', t.n, 'before', case when p_before is null then null else t.before end, 'line', p.line))
            from totals t join parts p on p.kind = t.kind),
  'seen', jsonb_build_object(
    'web', (select count(*) from public.user_presence v where v.last_seen_at >= p_from and v.platform is distinct from 'mobile'),
    'app', (select count(*) from public.user_presence v where v.last_seen_at >= p_from and v.platform = 'mobile')),
  'picked', (select jsonb_build_object('made', count(*) filter (where d.made), 'of', count(*)) from due d),
  'start', (select jsonb_build_object(
      'signed', count(*),
      'joined', count(*) filter (where f.joined),
      'picked', count(*) filter (where f.picked),
      'week',  count(*) filter (where f.created_at <= now() - interval '7 days'),
      'back',  count(*) filter (where f.created_at <= now() - interval '7 days' and exists (
        select 1 from public.user_presence v where v.user_id = f.user_id and v.last_seen_at >= f.created_at + interval '7 days'))) from fresh f),
  'games', (select coalesce(jsonb_agg(jsonb_build_object('predictionMode', x.prediction_mode, 'leagueMode', x.league_mode, 'n', x.n) order by x.n desc, x.league_mode), '[]') from (
      select o.prediction_mode, o.league_mode, count(*) as n from public.pools o where o.archived_at is null and o.status = 'open' group by 1, 2) x),
  'admins', jsonb_build_object(
    'ran',    (select count(*) from ran),
    -- The World Cup final was on 19 July 2026
    'seen',   (select count(*) from ran r where exists (select 1 from public.user_presence v where v.user_id = r.id and v.last_seen_at >= '2026-07-21')),
    'league', (select count(*) from ran r where exists (select 1 from public.pools o where o.admin_user_id = r.id and o.league_season_id is not null)))
)
$$;

revoke all on function public.record_server_error(text, text), public.record_job(text, boolean, integer, text),
  public.staff_health(), public.staff_dashboard(timestamptz, timestamptz, integer), public.staff_keeps_a_super_admin()
  from public, anon, authenticated;
grant execute on function public.record_server_error(text, text), public.record_job(text, boolean, integer, text),
  public.staff_health(), public.staff_dashboard(timestamptz, timestamptz, integer) to service_role;
