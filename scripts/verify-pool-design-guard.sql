-- verify-pool-design-guard.sql — re-runnable proof that migration 217 holds.
--
-- Run it in the Supabase SQL editor (or via the MCP execute_sql). It changes NOTHING: the whole
-- block always ends by raising, so every write it makes is rolled back. The result is the error
-- message, which reads "DESIGN GUARD CHECK (rolled back) — D1 … ✓ | D2 … ✓ | …". Any ✗ is a failure.
--
-- It picks its own subject: a finished, unarchived pool with no design and exactly one admin who is
-- NOT a super admin (a super admin proves nothing about the pool-admin rule — see 151's script). It
-- acts as that admin exactly as PostgREST would: the JWT claims plus `set local role authenticated`.
-- A blocked write is recognised by the guard's own message, not just 42501, because RLS refuses with
-- 42501 too.
--
--   D1  the pool admin sets a banner name               → blocked by the guard
--   D2  the pool admin sets a web address (brand_slug)  → blocked by the guard
--   D3  the pool admin turns the landing page off       → blocked by the guard
--   D4  the pool admin renames the pool (Settings tab)  → allowed, 1 row
--   D5  the pool admin saves the row with the design columns unchanged → allowed, 1 row
--   D6  a signed-in user inserts a pool with a web address → blocked by the guard
--   D7  the service role sets a banner name             → allowed, 1 row

do $t$
declare
  v_pool uuid; v_admin text; v_rows int; r text := '';
  v_msg constant text := 'design is set by the server';
begin
  select p.pool_id into v_pool
    from public.pools p
   where p.status = 'completed' and p.archived_at is null and p.brand_name is null and p.brand_slug is null
     and (select count(*) from public.pool_members pm where pm.pool_id = p.pool_id and pm.role = 'admin') = 1
     and not exists (select 1 from public.pool_members pm join public.users u on u.user_id = pm.user_id
                      where pm.pool_id = p.pool_id and pm.role = 'admin' and u.is_super_admin)
   order by p.created_at limit 1;

  select u.auth_user_id::text into v_admin
    from public.pool_members pm join public.users u on u.user_id = pm.user_id
   where pm.pool_id = v_pool and pm.role = 'admin' and not u.is_super_admin limit 1;

  if v_pool is null or v_admin is null then
    raise exception 'DESIGN GUARD CHECK could not find a subject (pool %, admin %)', v_pool, v_admin;
  end if;
  r := format('pool %s · ', v_pool);

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    update public.pools set brand_name = 'Guard check' where pool_id = v_pool;
    get diagnostics v_rows = row_count; r := r || format('D1 banner name ALLOWED rows=%s ✗ | ', v_rows); raise exception 'undo';
  exception when others then if sqlerrm = 'undo' then null;
    elsif position(v_msg in sqlerrm) > 0 then r := r || 'D1 banner name blocked ✓ | ';
    else r := r || format('D1 banner name failed for another reason (%s %s) ✗ | ', sqlstate, sqlerrm); end if; end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    update public.pools set brand_slug = 'guard-check' where pool_id = v_pool;
    get diagnostics v_rows = row_count; r := r || format('D2 web address ALLOWED rows=%s ✗ | ', v_rows); raise exception 'undo';
  exception when others then if sqlerrm = 'undo' then null;
    elsif position(v_msg in sqlerrm) > 0 then r := r || 'D2 web address blocked ✓ | ';
    else r := r || format('D2 web address failed for another reason (%s %s) ✗ | ', sqlstate, sqlerrm); end if; end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    update public.pools set brand_landing_on = false where pool_id = v_pool;
    get diagnostics v_rows = row_count; r := r || format('D3 landing switch ALLOWED rows=%s ✗ | ', v_rows); raise exception 'undo';
  exception when others then if sqlerrm = 'undo' then null;
    elsif position(v_msg in sqlerrm) > 0 then r := r || 'D3 landing switch blocked ✓ | ';
    else r := r || format('D3 landing switch failed for another reason (%s %s) ✗ | ', sqlstate, sqlerrm); end if; end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    update public.pools set pool_name = pool_name || ' ' where pool_id = v_pool;
    get diagnostics v_rows = row_count;
    r := r || format('D4 rename rows=%s %s | ', v_rows, case when v_rows = 1 then '✓' else '✗' end); raise exception 'undo';
  exception when others then if sqlerrm = 'undo' then null;
    else r := r || format('D4 rename BLOCKED (%s %s) ✗ | ', sqlstate, sqlerrm); end if; end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    update public.pools set pool_name = pool_name, brand_name = brand_name, brand_slug = brand_slug,
           brand_color = brand_color, brand_landing_on = brand_landing_on where pool_id = v_pool;
    get diagnostics v_rows = row_count;
    r := r || format('D5 unchanged design rows=%s %s | ', v_rows, case when v_rows = 1 then '✓' else '✗' end); raise exception 'undo';
  exception when others then if sqlerrm = 'undo' then null;
    else r := r || format('D5 unchanged design BLOCKED (%s %s) ✗ | ', sqlstate, sqlerrm); end if; end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.pools (pool_name, brand_slug) values ('Guard check', 'guard-check-insert');
    r := r || 'D6 insert with a web address ALLOWED ✗ | '; raise exception 'undo';
  exception when others then if sqlerrm = 'undo' then null;
    elsif position(v_msg in sqlerrm) > 0 then r := r || 'D6 insert with a web address blocked ✓ | ';
    else r := r || format('D6 insert failed for another reason (%s %s) ✗ | ', sqlstate, sqlerrm); end if; end;

  begin
    execute 'set local role service_role';
    update public.pools set brand_name = 'Guard check' where pool_id = v_pool;
    get diagnostics v_rows = row_count;
    r := r || format('D7 service role rows=%s %s', v_rows, case when v_rows = 1 then '✓' else '✗' end); raise exception 'undo';
  exception when others then if sqlerrm = 'undo' then null;
    else r := r || format('D7 service role BLOCKED (%s %s) ✗', sqlstate, sqlerrm); end if; end;

  raise exception 'DESIGN GUARD CHECK (rolled back) — %', r;
end
$t$;
