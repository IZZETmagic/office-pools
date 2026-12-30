// =============================================================
// The band and The Room read one answer, from opposite ends
// =============================================================
// `showdownPhase` hands `duelPhase` its inputs on the web. What is worth testing
// is not the ordering — `mobile/lib/__tests__/duelPhase.test.ts` owns that and
// the mirror guard carries it across — but the two things this layer decides:
//
//   · which side of a duel the viewer is on, and which duel is "current"
//   · `unwatchedMatchweek`, the week The Room must not offer yet
//
// The second one is the bug the phone shipped for a day: 116 reveals a duel to
// the DATABASE and the walkout reveals it to the MEMBER, and the Room only knew
// the first — so it listed a name one tab away from a header reading "Sealed ·
// Opponent hidden".

import { describe, it, expect } from 'vitest'

import {
  orientDuels, currentDuel, lastSettledAt, settledLine, showdownPhase, unwatchedMatchweek,
} from '../showdownPhase'
import type { DuelRow } from '../duels'

const duel = (over: Partial<DuelRow> & { duel_id: string; matchweek_number: number }): DuelRow => ({
  entry_a: 'me', entry_b: 'them',
  points_a: null, points_b: null,
  accuracy_a: null, accuracy_b: null,
  result: null,
  settled_at: null,
  ...over,
} as DuelRow)

describe('orientDuels', () => {
  it('puts the viewer first whichever side of the row they are on', () => {
    const rows = orientDuels(
      [duel({ duel_id: 'd1', matchweek_number: 1, entry_a: 'rival', entry_b: 'me' })],
      ['me'],
    )
    expect(rows[0].you.entry).toBe('me')
    expect(rows[0].them?.entry).toBe('rival')
  })

  it('leaves a bye with nobody on the other side', () => {
    // ⚠ STRUCTURAL. A bye pays DUEL_BYE, which IS DUEL_TIE, so nothing may
    // detect one by reading the points.
    const rows = orientDuels(
      [duel({ duel_id: 'd1', matchweek_number: 1, entry_b: null, points_a: 250 })],
      ['me'],
    )
    expect(rows[0].them).toBeNull()
  })

  it('carries your own result, whichever side you were drawn on', () => {
    const settled = { settled_at: '2026-08-20T00:00:00Z', result: 'b' as const }
    const [asB] = orientDuels([duel({ duel_id: 'd1', matchweek_number: 1, entry_a: 'rival', entry_b: 'me', ...settled })], ['me'])
    const [asA] = orientDuels([duel({ duel_id: 'd1', matchweek_number: 1, ...settled })], ['me'])
    expect(asB.result).toBe('won')
    expect(asA.result).toBe('lost')
    expect(orientDuels([duel({ duel_id: 'd1', matchweek_number: 1 })], ['me'])[0].result).toBeNull()
  })

  it('an opponent who left is nobody once the duel is settled, like a bye', () => {
    const [m] = orientDuels(
      [duel({ duel_id: 'd1', matchweek_number: 1, result: 'none', points_a: 250, points_b: 0, settled_at: '2026-08-20T00:00:00Z' })],
      ['me'],
    )
    expect(m.them).toBeNull()
    expect(m.result).toBe('none')
  })

  it('skips duels the viewer is not in — The Room shows those, the band does not', () => {
    const rows = orientDuels(
      [duel({ duel_id: 'd1', matchweek_number: 1, entry_a: 'x', entry_b: 'y' })],
      ['me'],
    )
    expect(rows).toEqual([])
  })
})

describe('settledLine — the sentence under a finished duel', () => {
  const line = (over: Partial<DuelRow>) => settledLine(orientDuels(
    [duel({ duel_id: 'd1', matchweek_number: 1, settled_at: '2026-08-20T00:00:00Z', ...over })], ['me'],
  )[0])

  it('prints what was paid, never a fixed number', () => {
    expect(line({ result: 'a', points_a: 500, points_b: 0 })).toBe('You won this duel — 500 points')
    expect(line({ result: 'a', points_a: 1000, points_b: 0 })).toBe('You won this duel — 1,000 points')
    expect(line({ result: 'draw', points_a: 250, points_b: 250 })).toBe('A tie — 250 each')
    expect(line({ result: 'draw', points_a: 0, points_b: 250 })).toBe('A tie — 0 points')
    expect(line({ result: 'b', points_a: 0, points_b: 500 })).toBe('They took this one')
  })

  it('says nothing before the duel is settled, or with nobody to beat', () => {
    expect(line({ settled_at: null })).toBeNull()
    expect(line({ result: 'none', points_a: 250, points_b: 0 })).toBeNull()
  })
})

describe('currentDuel', () => {
  it('is the first UNSETTLED bout', () => {
    const mine = orientDuels([
      duel({ duel_id: 'd1', matchweek_number: 1, settled_at: '2026-08-20T00:00:00Z' }),
      duel({ duel_id: 'd2', matchweek_number: 2 }),
    ], ['me'])
    expect(currentDuel(mine)?.duel.duel_id).toBe('d2')
  })

  it('falls back to the LATEST RESULT by settled_at, never by matchweek number', () => {
    // ⚠ Rounds are played out of numerical order — 101 measured a minimum gap of
    // minus 121 days across three real seasons. A high-water mark on the number
    // would recap a week that finished months ago.
    const mine = orientDuels([
      duel({ duel_id: 'd9', matchweek_number: 9, settled_at: '2026-08-01T00:00:00Z' }),
      duel({ duel_id: 'd3', matchweek_number: 3, settled_at: '2026-09-01T00:00:00Z' }),
    ], ['me'])
    expect(currentDuel(mine)?.duel.duel_id).toBe('d3')
    expect(lastSettledAt(mine)).toBe('2026-09-01T00:00:00Z')
  })
})

describe('unwatchedMatchweek — what The Room must hold back', () => {
  const base = {
    ownEntryIds: ['me'],
    sealedMatchweek: 5,
    inPlayMatchweek: null,
    waitingMatchweeks: [],
    revealColumnMissing: false,
    recapSeenAt: '2026-09-01T00:00:00Z',
  }

  it('names the open week while its walkout is unwatched', () => {
    const phase = showdownPhase({
      ...base,
      duels: [duel({ duel_id: 'd4', matchweek_number: 4 })],
      revealSeen: new Map([['me', null]]),
    })
    expect(phase.phase).toBe('revealable')
    // The whole point: the band offers matchweek 4, the Room withholds it.
    expect(unwatchedMatchweek(phase)).toBe(4)
    expect(phase.opponentVisible).toBe(false)
  })

  it('releases the week the moment that walkout has been watched', () => {
    const phase = showdownPhase({
      ...base,
      duels: [duel({ duel_id: 'd4', matchweek_number: 4 })],
      revealSeen: new Map([['me', 'd4']]),
    })
    expect(phase.phase).toBe('scouting')
    expect(unwatchedMatchweek(phase)).toBeNull()
  })

  it('holds nothing back once the football is on', () => {
    // ⚠ `live` outranks the walkout, so there is no week to withhold — and a
    // Room that hid the week being PLAYED would be hiding the one thing
    // everybody is looking at.
    const phase = showdownPhase({
      ...base,
      inPlayMatchweek: 4,
      duels: [duel({ duel_id: 'd4', matchweek_number: 4 })],
      revealSeen: new Map([['me', null]]),
    })
    expect(phase.phase).toBe('live')
    expect(unwatchedMatchweek(phase)).toBeNull()
  })

  it('holds nothing back when migration 136 is not deployed', () => {
    // ⚠ AN ABSENT COLUMN SUPPRESSES THE CEREMONY, so there is no unwatched week
    // — and the Room must not hide a week behind a walkout that can never be
    // recorded as watched. That would be a matchweek nobody could ever reach.
    const phase = showdownPhase({
      ...base,
      revealColumnMissing: true,
      duels: [duel({ duel_id: 'd4', matchweek_number: 4 })],
      revealSeen: new Map(),
    })
    expect(phase.phase).toBe('scouting')
    expect(unwatchedMatchweek(phase)).toBeNull()
  })

  it('reaches the walkout even though a later week is sealed', () => {
    // The production failure of 2026-09-01, asserted through this layer: mid
    // season there is ALWAYS a next sealed week.
    const phase = showdownPhase({
      ...base,
      sealedMatchweek: 5,
      duels: [duel({ duel_id: 'd4', matchweek_number: 4 })],
      revealSeen: new Map(),
    })
    expect(phase.phase).toBe('revealable')
    expect(phase.matchweek).toBe(4)
  })
})

// A matchweek with a postponed match cannot settle until the next one locks (094), and often waits weeks longer:
// nothing asks again until one of its own matches is touched. The tab led with it all that time, so the next
// walk-out, and the chips that wait for it, were never offered in time to use.
describe('a matchweek with only postponed matches left', () => {
  const settled = (n: number) => duel({ duel_id: `d${n}`, matchweek_number: n, settled_at: `2026-09-0${n}T00:00:00Z`, result: 'a' })
  const base = {
    ownEntryIds: ['me'],
    inPlayMatchweek: null,
    waitingMatchweeks: [4],
    revealColumnMissing: false,
    recapSeenAt: '2026-09-03T00:00:00Z',
    revealSeen: new Map([['me', 'd4']]),
  }
  const four = duel({ duel_id: 'd4', matchweek_number: 4 })
  const five = duel({ duel_id: 'd5', matchweek_number: 5 })

  it('counts down to the next draw, not back to the old duel', () => {
    const phase = showdownPhase({ ...base, sealedMatchweek: 5, duels: [settled(3), four] })
    expect(phase).toMatchObject({ phase: 'sealed', matchweek: 5 })
  })

  it('offers the next walk-out as soon as it is drawn', () => {
    const phase = showdownPhase({ ...base, sealedMatchweek: 6, duels: [settled(3), four, five] })
    expect(phase).toMatchObject({ phase: 'revealable', matchweek: 5 })
    expect(phase.current?.duel.duel_id).toBe('d5')
    // The Room keeps the old duel and holds back only the new one.
    expect(unwatchedMatchweek(phase)).toBe(5)
  })

  it('shows the next opponent once the walk-out is watched', () => {
    const phase = showdownPhase({ ...base, sealedMatchweek: 6, duels: [settled(3), four, five], revealSeen: new Map([['me', 'd5']]) })
    expect(phase).toMatchObject({ phase: 'scouting', matchweek: 5, opponentVisible: true })
  })

  it('counts down in a pool whose first duel is the one waiting', () => {
    expect(showdownPhase({ ...base, sealedMatchweek: 5, duels: [four] })).toMatchObject({ phase: 'sealed', matchweek: 5, current: null })
  })

  it('goes back to it if the match is put back on before the next lock', () => {
    const phase = showdownPhase({ ...base, waitingMatchweeks: [], inPlayMatchweek: 4, sealedMatchweek: 6, duels: [settled(3), four, five] })
    expect(phase).toMatchObject({ phase: 'live', matchweek: 4 })
  })

  const watchedFive = { ...base, revealSeen: new Map([['me', 'd5']]) }

  it('stays on the next duel once that one is being played, however long the old one waits', () => {
    const phase = showdownPhase({ ...watchedFive, inPlayMatchweek: 5, sealedMatchweek: 6, duels: [settled(3), four, five] })
    expect(phase).toMatchObject({ phase: 'live', matchweek: 5, opponentVisible: true })
    expect(unwatchedMatchweek(phase)).toBeNull()
  })

  it('goes on to the draw after that, with the old one still waiting', () => {
    const later = { ...watchedFive, recapSeenAt: '2026-09-05T00:00:00Z' }
    expect(showdownPhase({ ...later, sealedMatchweek: 6, duels: [settled(3), four, settled(5)] }))
      .toMatchObject({ phase: 'sealed', matchweek: 6 })
    expect(showdownPhase({ ...later, sealedMatchweek: 7, duels: [settled(3), four, settled(5), duel({ duel_id: 'd6', matchweek_number: 6 })] }))
      .toMatchObject({ phase: 'revealable', matchweek: 6 })
  })

  it('passes over every one that is waiting, not just the last', () => {
    const phase = showdownPhase({ ...base, waitingMatchweeks: [4, 5], sealedMatchweek: 7, duels: [settled(3), four, five, duel({ duel_id: 'd6', matchweek_number: 6 })] })
    expect(phase).toMatchObject({ phase: 'revealable', matchweek: 6 })
  })
})
