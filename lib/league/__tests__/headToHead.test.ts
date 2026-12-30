// Two members' record against each other, from the stored results.

import { describe, expect, it } from 'vitest'

import { headToHead, type DuelRow } from '../duels'
import type { StoredDuelResult } from '../duelPoints'

const met = (a: string, b: string | null, result: StoredDuelResult | null, points: [number, number] = [0, 0]): DuelRow => ({
  duel_id: `${a}-${b}-${result}`, matchweek_number: 1, entry_a: a, entry_b: b,
  accuracy_a: null, accuracy_b: null, points_a: points[0], points_b: points[1],
  result, settled_at: result ? '2026-09-01T00:00:00Z' : null,
})

describe('headToHead', () => {
  it('counts each meeting for the first name, whichever side they were drawn on', () => {
    const duels = [met('me', 'them', 'a'), met('them', 'me', 'a'), met('them', 'me', 'b'), met('me', 'them', null)]
    expect(headToHead(duels, 'me', 'them')).toEqual({ won: 2, drawn: 0, lost: 1 })
    expect(headToHead(duels, 'them', 'me')).toEqual({ won: 1, drawn: 0, lost: 2 })
  })

  it('a draw that paid one side 0 is a draw', () => {
    expect(headToHead([met('me', 'them', 'draw', [0, 250])], 'me', 'them')).toEqual({ won: 0, drawn: 1, lost: 0 })
  })

  it('a week one of them had left is not a meeting, and nobody else counts', () => {
    const duels = [met('me', 'them', 'none', [250, 0]), met('me', null, 'none'), met('me', 'other', 'a')]
    expect(headToHead(duels, 'me', 'them')).toEqual({ won: 0, drawn: 0, lost: 0 })
  })
})
