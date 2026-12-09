// =============================================================
// A World Cup pool's Banter reads stored levels, not every pick.
// =============================================================
// Until 2026-12-09 Banter downloaded every pick and score row in the pool
// (`/bulk`) to work out each member's level, XP and badges in the browser.
// Level and XP were identical to what the scoring path stores (651 of 651
// members, five largest pools); the badges were not, because the stored set was
// a slim list kept for notifications — fixed in the same change. A World Cup
// score pool now reads the stored level, XP and badges; only a league pool,
// which has no stored XP, still works them out from its picks. Recommendation
// 4, step 3 (drafts/2026-12-09_store_the_full_badge_set_plan.md). A source
// guard: these are large client components a Node test cannot render.
// =============================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')

describe("Banter's levels", () => {
  const banter = read('community/CommunityTab.tsx')

  it('a World Cup score pool uses the stored levels', () => {
    expect(banter).toMatch(/const usesStoredLevels = !isLeaguePool && \(predictionMode === 'full_tournament' \|\| predictionMode === 'progressive'\)/)
    expect(banter).toMatch(/usesStoredLevels\s*\?\s*storedMemberLevels\(members, entryStats, badgeUnlocks\)/)
  })

  it('the pool page loads every pick for Banter only in a league pool', () => {
    expect(read('PoolDetail.tsx')).toMatch(/isLeaguePool=\{pool\.league_season_id !== null\}/)
  })

  it('the share picker reads your own entries, not the pool-wide picks', () => {
    const share = read('community/SharePredictionModal.tsx')
    expect(share).toMatch(/fetchEntryPicks\(poolId, id\)/)
    expect(share).not.toMatch(/\ballPredictions\b/)
  })
})
