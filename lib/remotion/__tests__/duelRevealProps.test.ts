// =============================================================
// The reveal's record, and the bye that must not inflate it
// =============================================================
// The gate itself (`league_duel_is_revealed`) is a database call and is covered
// by the route's integration, not here. What IS here is the one piece of real
// arithmetic in the module: a season record that no column holds, counted from
// settled duels — including the case that quietly gets it wrong.
// =============================================================

import { describe, it, expect } from 'vitest'
import { tallySeason } from '@/lib/remotion/duelRevealProps'

const ME = 'me'

describe('tallySeason', () => {
  it('counts wins, ties and losses from either side of the row', () => {
    const s = tallySeason(
      ME,
      [
        { entry_a: ME, entry_b: 'x', result: 'a' },
        { entry_a: 'y', entry_b: ME, result: 'a' },
        { entry_a: ME, entry_b: 'z', result: 'draw' },
      ],
      { duel_points: 1250, final_rank: 2 },
    )
    expect(s).toEqual({ duelPoints: 1250, rank: 2, won: 1, tied: 1, lost: 1 })
  })

  it('⚠ does NOT count a bye as a tie, or a week the opponent had left', () => {
    // In an odd-sized pool everybody gets a bye every cycle, so counting them
    // would drift the whole pool's record upward together.
    const s = tallySeason(
      ME,
      [{ entry_a: ME, entry_b: null, result: 'none' }, { entry_a: 'gone', entry_b: ME, result: 'none' }],
      { duel_points: 500, final_rank: 4 },
    )
    expect(s.tied).toBe(0)
    expect(s.won + s.lost).toBe(0)
  })

  it('ignores duels the entry is not in', () => {
    const s = tallySeason(
      ME,
      [{ entry_a: 'a', entry_b: 'b', result: 'a' }],
      null,
    )
    expect(s).toEqual({ duelPoints: 0, rank: null, won: 0, tied: 0, lost: 0 })
  })

  it('a row with no result is not counted as a loss', () => {
    const s = tallySeason(
      ME,
      [{ entry_a: ME, entry_b: 'x', result: null }],
      null,
    )
    expect(s.won + s.tied + s.lost).toBe(0)
  })

  it('reports an unranked entry as null rather than 0', () => {
    expect(tallySeason(ME, [], { duel_points: 0, final_rank: null }).rank).toBeNull()
  })
})
