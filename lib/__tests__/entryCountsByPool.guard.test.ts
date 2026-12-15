// =============================================================
// Item 9, step 2: entries are counted by pool, in one read (migration 208).
// =============================================================
// Website Home, the Pools list and the app's Home route each counted entries
// (or the scoring gate) with a query per pool, joined through pool_members.
// They now share one grouped read, `pool_entry_facts`. The guard is on the
// shape that keeps the numbers identical: the same rows (attached entries
// only), the caller's own access rules, one row per pool.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

const MIGRATION = read('lib', 'migrations', '208_entries_are_counted_by_pool.sql')
// Strip SQL comments so the checks see only what runs.
const SQL = MIGRATION.replace(/--.*$/gm, '')

describe('migration 208', () => {
  it('counts the same rows the old join did: attached entries only', () => {
    expect(SQL).toMatch(/where e\.pool_id = any\(p_pool_ids\)\s+and e\.member_id is not null/)
    expect(SQL).toMatch(/group by e\.pool_id/)
  })

  it('runs with the caller\'s access rules, not around them', () => {
    expect(SQL).toMatch(/security invoker/)
    expect(SQL).not.toMatch(/security definer/)
    expect(SQL).toMatch(/set search_path = ''/)
  })

  it('is not callable signed out', () => {
    expect(SQL).toMatch(/revoke all on function public\.pool_entry_facts\(uuid\[\]\) from anon;/)
    expect(SQL).toMatch(/grant execute on function public\.pool_entry_facts\(uuid\[\]\) to authenticated;/)
  })

  it('indexes the column it groups by', () => {
    expect(SQL).toMatch(/create index if not exists pool_entries_pool_id_idx\s+on public\.pool_entries \(pool_id\);/)
  })
})

const CALLERS: Array<[string, string[], string]> = [
  // Website Home and the Pools list both build their cards through this one
  // read since item 9 step 4 — see lib/__tests__/oneCardRead.guard.test.ts.
  ['the website card read', ['lib', 'pools', 'cardRead.ts'], 'supabase'],
  ['the app\'s Home route', ['app', 'api', 'users', '[user_id]', 'home-scoring', 'route.ts'], 'admin'],
]

describe.each(CALLERS)('%s', (_name, path, client) => {
  const FILE = read(...path)

  it('uses the shared grouped read, with the client it used before', () => {
    expect(FILE).toMatch(new RegExp(`readPoolEntryFacts\\(\\s*${client},`))
  })

  it('no longer counts or gates entries by joining through pool_members', () => {
    expect(FILE).not.toMatch(/\.from\('pool_entries'\)\s*\.select\('(entry_id, )?pool_members!inner\(pool_id\)'/)
    expect(FILE).not.toMatch(/\.eq\('pool_members\.pool_id'/)
    expect(FILE).not.toMatch(/\.in\('pool_members\.pool_id'/)
  })
})

describe('Home reads the facts only for the pools it shows', () => {
  const PAGE = read('app', 'dashboard', 'page.tsx')
  const CARDS = read('lib', 'pools', 'cardRead.ts')

  it('passes the shown pools, and the league arm reads only those too', () => {
    // `, {` since design review step 4: the app card's read options (`countFinishedPicks`).
    expect(PAGE).toMatch(/readPoolCards\(supabase, createAdminClient\(\), activeMemberships, 'dashboard'(\)|, \{)/)
    // The card read takes its pool ids from the memberships it is handed, so
    // both arms of the gate cover exactly the pools the page passed in.
    expect(CARDS).toMatch(/const poolIds = Array\.from\(new Set\(memberships\.map\(\(m\) => m\.pools\.pool_id\)\)\)/)
    expect(CARDS).toMatch(/readPoolEntryFacts\(supabase, poolIds, label\)/)
    expect(CARDS).toMatch(/const leaguePoolIds = memberships\.filter\(/)
  })
})

describe('the app\'s Home route answers every pool once, in order', () => {
  const ROUTE = read('app', 'api', 'users', '[user_id]', 'home-scoring', 'route.ts')

  it('builds the map from poolIds, league pools from their own table', () => {
    expect(ROUTE).toMatch(/for \(const poolId of poolIds\) \{\s+out\.set\(/)
    expect(ROUTE).toMatch(/\.from\('league_entry_totals'\)/)
  })
})

describe('no comment still says pool_entries has no pool_id', () => {
  it.each([
    ['lib', 'entries', 'retire.ts'],
    ['lib', 'push', 'badges.ts'],
    ['mobile', 'lib', 'useHomeData.ts'],
    ['mobile', 'lib', 'usePoolDetail.ts'],
    ['app', 'dashboard', 'page.tsx'],
    ['app', 'pools', 'page.tsx'],
  ])('%s/%s/%s', (...p) => {
    expect(read(...p)).not.toMatch(/has no pool_id|no pool_id column|has NO pool_id|has no `pool_id`|no pool_id;/i)
  })
})
