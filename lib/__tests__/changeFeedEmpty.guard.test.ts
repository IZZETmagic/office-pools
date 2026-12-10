// =============================================================
// Nothing on the website or in the app listens to the change feed.
// =============================================================
// Items 6 and 7 of drafts/2026-12-09_finishing_the_open_recommendations_plan.md
// moved every listener onto broadcast channels. Migrations 205 and 207 then
// take the tables out of the `supabase_realtime` publication, after which a
// change-feed listener hears NOTHING, silently. So a new one must fail here,
// not in production.
//
// If you need live data: send it on a broadcast channel from the database
// (see 022, 203, 204, 206) and hold it through the lease
// (mobile/lib/realtimeLease.ts, lib/realtime/broadcastLease.ts).
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(__dirname, '..', '..')

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (name.startsWith('node_modules') || name === '__tests__' || name.startsWith('.')) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

describe('the change feed has no listeners', () => {
  it("no 'postgres_changes' subscription in website or app code", () => {
    const offenders = ['app', 'components', 'hooks', 'lib', 'mobile/app', 'mobile/components', 'mobile/lib']
      .flatMap((d) => sourceFiles(join(ROOT, d)))
      .filter((f) => /\.on\(\s*['"]postgres_changes['"]/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(ROOT, f))
    expect(offenders).toEqual([])
  })
})

describe('migration 206', () => {
  const SQL = readFileSync(
    join(ROOT, 'lib', 'migrations', '206_a_member_change_goes_out_on_the_pool_channel.sql'),
    'utf8',
  )

  it('sends joins and leaves, and only the updates a member list shows', () => {
    expect(SQL).toMatch(/after insert or delete on public\.pool_members/)
    const when = SQL.slice(SQL.indexOf('after update on public.pool_members'))
    expect(when).toMatch(/old\.role, old\.entry_fee_paid/)
    // A read marker must never reload every co-member's screen.
    expect(when.slice(0, when.indexOf('execute function'))).not.toMatch(/last_read_at|has_seen_how_to_play/)
  })

  it('carries who changed and nothing else (payment notes are admin-only)', () => {
    expect(SQL).toMatch(/jsonb_build_object\('op', tg_op, 'user_id', v_user_id\)/)
    expect(SQL).toMatch(/'member_change',\s*'pool:' \|\| v_pool_id::text,\s*true/)
    expect(SQL).not.toMatch(/to_jsonb\((new|old)\)/)
  })

  it('leaves the publication alone (that is 207, after the gate)', () => {
    expect(SQL).not.toMatch(/alter publication/i)
  })
})

describe('the app hears member changes on the pool channel', () => {
  const read = (...p: string[]) => readFileSync(join(ROOT, 'mobile', 'lib', ...p), 'utf8')

  it('pool screen and member list use leaseMemberChanges', () => {
    // Since item 8 step 3 both re-read a shared cache entry, once per burst.
    expect(read('usePoolDetail.ts')).toMatch(
      /leaseMemberChanges\(poolId, \(heardAt\) => \{\s+refetchUnlessNewer\(queryClient, poolDetailQueryKey\(poolId, authUserId\), heardAt\);/,
    )
    expect(read('useMemberRoster.ts')).toMatch(
      /leaseMemberChanges\(poolId, \(heardAt\) => \{\s+refetchUnlessNewer\(queryClient, rosterQueryKey\(poolId\), heardAt\);/,
    )
  })

  it('Needs-you items refresh on a push and on returning to the foreground', () => {
    const pending = read('usePendingActions.tsx')
    expect(pending).toMatch(/Notifications\.addNotificationReceivedListener\(\(\) => \{\s+scheduleRefetch\(\);/)
    expect(pending).toMatch(/if \(next === 'active' && lastState !== 'active'\) scheduleRefetch\(\);/)
  })
})
