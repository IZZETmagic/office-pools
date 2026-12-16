// Banter prints the leaderboard's total (second full review, R2-03). In Showdown that is picks +
// duels; the bug printed picks only ("#1 leads with 4,900 pts" beside a leaderboard 7,900).

import { describe, expect, it } from 'vitest'
import { buildBanterScoreMap } from '../scoreMap'
import type { MemberData } from '../../types'

function member(entries: Array<Record<string, unknown>>): MemberData {
  return { user_id: 'u', users: { full_name: 'X', username: 'x' }, entries } as unknown as MemberData
}

describe('buildBanterScoreMap', () => {
  it('Showdown: picks + duel points, the leaderboard number', () => {
    const map = buildBanterScoreMap([member([{ entry_id: 'top', scored_total_points: 4900, duel_points: 3000 }])])
    expect(map.get('top')).toBe(7900)
  })

  it('keeps the leaderboard order the bug broke (6,200 above 6,050)', () => {
    const map = buildBanterScoreMap([
      member([{ entry_id: 'fifth', scored_total_points: 3200, duel_points: 3000 }]),
      member([{ entry_id: 'sixth', scored_total_points: 3800, duel_points: 2250 }]),
    ])
    expect(map.get('fifth')).toBe(6200)
    expect(map.get('sixth')).toBe(6050)
    expect(map.get('fifth')!).toBeGreaterThan(map.get('sixth')!)
  })

  it('every other mode: duel_points 0 or null changes nothing', () => {
    const map = buildBanterScoreMap([
      member([{ entry_id: 'wc', scored_total_points: 312, duel_points: null }]),
      member([{ entry_id: 'pickem', scored_total_points: 90, duel_points: 0 }]),
    ])
    expect(map.get('wc')).toBe(312)
    expect(map.get('pickem')).toBe(90)
  })

  it('no stored total yet: the parts, plus any duel points', () => {
    const map = buildBanterScoreMap([
      member([{ entry_id: 'e', scored_total_points: null, match_points: 40, bonus_points: 10, point_adjustment: -5, duel_points: 500 }]),
    ])
    expect(map.get('e')).toBe(545)
  })
})
