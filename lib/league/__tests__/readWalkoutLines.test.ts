import { describe, expect, it } from 'vitest'

import { lastSettledMatchweek } from '../readWalkoutLines'
import type { DuelRow } from '../duels'

const duel = (mw: number, settledAt: string | null): DuelRow => ({
  duel_id: `d${mw}`, matchweek_number: mw, entry_a: 'a', entry_b: 'b',
  accuracy_a: null, accuracy_b: null, points_a: null, points_b: null, result: settledAt ? 'draw' : null, settled_at: settledAt,
})

describe('lastSettledMatchweek', () => {
  it('is null before anything has settled', () => {
    expect(lastSettledMatchweek([duel(1, null), duel(2, null)])).toBeNull()
  })

  it('takes the last one DECIDED, not the highest number', () => {
    // A postponed round 3 settles after round 5 — "last week" is round 3.
    const duels = [
      duel(3, '2026-11-20T21:00:00Z'),
      duel(5, '2026-11-10T21:00:00Z'),
      duel(4, '2026-11-03T21:00:00Z'),
      duel(6, null),
    ]
    expect(lastSettledMatchweek(duels)).toBe(3)
  })
})
