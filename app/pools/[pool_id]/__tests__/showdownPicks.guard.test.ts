// =============================================================
// Showdown draws one matchweek, so it reads one matchweek.
// =============================================================
// Showdown opens on the duel. Until 2026-12-08 the duel and the Room were on the
// list of tabs that download every pick in the pool (`/bulk`), so EVERY Showdown
// pool open downloaded the whole season's picks to draw ten fixtures. Both now
// read one week from `/matchweek-picks` (`useMatchweekPicks`), reveal-gated on the
// server; the Duel tab's own-season numbers use the viewer's own picks, which the
// page already loads. A source guard, because PoolDetail is a large client
// component that a Node test cannot render.
// =============================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')

describe('Showdown does not open on the all-picks download', () => {
  it('neither the duel nor the Room is a tab that needs /bulk', () => {
    const list = read('PoolDetail.tsx').match(/const TABS_NEEDING_BULK: Tab\[\] = \[([^\]]*)\]/)
    expect(list, 'TABS_NEEDING_BULK not found').not.toBeNull()
    expect(list![1]).not.toMatch(/'duels'|'room'/)
  })

  it('the Duel tab and the Room read their week through useMatchweekPicks', () => {
    for (const f of ['DuelsTab.tsx', 'ShowdownRoom.tsx']) {
      const src = read(f)
      expect(src, f).toMatch(/useMatchweekPicks\(poolId, /)
      expect(src, f).not.toMatch(/\ballPredictions\b/)
      expect(src, f).not.toMatch(/\bbulkState\b/)
    }
  })
})
