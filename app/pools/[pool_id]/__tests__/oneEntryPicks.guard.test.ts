// =============================================================
// Tabs that show one entry read one entry.
// =============================================================
// Until 2026-12-08 the Results tab, the Members tab and the Predictions tab
// (with two or more entries, or after the deadline) downloaded every member's
// picks in the pool (`/bulk`) to show ONE entry: your other entry, a member's
// sheet when tapped, an admin's "View predictions", your entries' progress.
// Each now reads that entry from the per-entry route (`useEntryPicks`).
// Only Banter still needs the pool-wide arrays. Recommendation 4, step 2
// (drafts/2026-12-08_all_picks_download_plan.md). A source guard, because
// these are large client components a Node test cannot render.
// =============================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')
const component = (f: string) => readFileSync(join(__dirname, '..', '..', '..', '..', 'components', 'predictions', f), 'utf8')

describe('only Banter downloads every pick in the pool', () => {
  const pool = read('PoolDetail.tsx')

  it('Banter is the only tab that needs /bulk', () => {
    const list = pool.match(/const TABS_NEEDING_BULK: Tab\[\] = \[([^\]]*)\]/)
    expect(list, 'TABS_NEEDING_BULK not found').not.toBeNull()
    expect(list![1].trim()).toBe("'community'")
  })

  it('the Predictions tab no longer asks for it — and Banter only in a league pool (step 3)', () => {
    expect(pool).toMatch(/const needsBulk = TABS_NEEDING_BULK\.includes\(activeTab\) && pool\.league_season_id !== null\n/)
  })

  it('the spectator sheets read the tapped entry', () => {
    expect(pool).toMatch(/useEntryPicks\(\s*pool\.pool_id,/)
    expect(pool).not.toMatch(/existingPredictions=\{allPredictions/)
  })
})

describe('the one-entry screens take no pool-wide picks', () => {
  it('Results reads your other entry itself', () => {
    const src = read('ResultsTab.tsx')
    expect(src).toMatch(/useEntryPicks\(/)
    expect(src).not.toMatch(/\ballPredictions\b|\ballLeagueOutcomes\b/)
  })

  it("Members reads the entry it shows, and Unlock uses the rounds data", () => {
    const src = read('admin/MembersTab.tsx')
    expect(src).toMatch(/useEntryPicks\(poolId, selectedEntryId\)/)
    expect(src).toMatch(/isEntrySubmittedForCurrentRound\(e\.entry_id\)/)
    expect(src).not.toMatch(/predictions\.some\(/)
  })

  it('the entries list and the everyone-else list take no pool-wide picks', () => {
    expect(component('EntriesListView.tsx')).not.toMatch(/\ballPredictions\b/)
    expect(component('EveryoneElseSection.tsx')).not.toMatch(/allPredictions[:,]/)
  })
})
