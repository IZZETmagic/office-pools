// =============================================================
// Item 9, step 1: stop the wasted reads (website; output identical).
// =============================================================
// Both changes remove reads whose results were never used, so the guard is on
// the shape that makes "identical" true, not on an output snapshot.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

describe('Home reads only the pools it shows', () => {
  const PAGE = read('app', 'dashboard', 'page.tsx')

  it('filters before the card read, with the same rule as activePools', () => {
    expect(PAGE).toMatch(/\(m\) => m\.pools\.status === 'open' && !m\.pools\.archived_at,/)
    // Since item 9 step 4 the per-pool reads live in lib/pools/cardRead.ts,
    // which reads only the memberships it is handed.
    // Since design review step 4 the read is `cardRows`, and `pools` is it with the app card added.
    expect(PAGE).toMatch(/const cardRows = await readPoolCards\(supabase, createAdminClient\(\), activeMemberships, 'dashboard', \{/)
    expect(PAGE).toMatch(/const pools = cardRows\.map\(/)
    // The later filter stays: identical rule, so it is a no-op and a safety net.
    expect(PAGE).toMatch(/const activePools = pools\.filter\(\(p: any\) => p\.status === 'open' && !p\.archived_at\)/)
  })
})

describe('the World Cup leaderboard route reads what it uses', () => {
  const ROUTE = read('app', 'api', 'pools', '[pool_id]', 'leaderboard', 'route.ts')

  it('no longer reads teams, match conduct or pool settings', () => {
    expect(ROUTE).not.toMatch(/\.from\('teams'\)/)
    expect(ROUTE).not.toMatch(/fetchMatchConductForTournament/)
    expect(ROUTE).not.toMatch(/\.from\('pool_settings'\)/)
  })

  // Item 9, step 7: the route's own fixture, member, entry, scoring and stats
  // reads are gone. A World Cup pool reads the website's cached pool read
  // instead, which only touches the database when the pool has changed.
  it('reads the shared pool read rather than its own tables', () => {
    expect(ROUTE).toMatch(/shared = await getPoolData\(pool_id\)/)
    expect(ROUTE).not.toMatch(/\.from\('matches'\)/)
    expect(ROUTE).not.toMatch(/\.from\('pool_entries'\)/)
    expect(ROUTE).not.toMatch(/readEntryScoring|readEntryStats|readMatchScoresNarrow/)
  })
})
