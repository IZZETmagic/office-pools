// What the Showdown header shows at each stage (lib/league/bandDuel.ts), through the real phase machine.

import { describe, expect, it } from 'vitest'

import { bandDuel } from '../bandDuel'
import type { DuelRow } from '../duels'
import { showdownPhase, type ShowdownPhaseInput } from '../showdownPhase'

const duel = (over: Partial<DuelRow> = {}) => ({
  duel_id: 'd1', matchweek_number: 5, entry_a: 'them', entry_b: 'you',
  points_a: null, points_b: null, accuracy_a: null, accuracy_b: null, result: null, settled_at: null, ...over,
}) as DuelRow

const game = (over: Partial<{ kickoffAt: string; homeScore: number | null; isCompleted: boolean }> = {}) =>
  ({ kickoffAt: '2026-10-03T14:00:00Z', homeScore: null, isCompleted: false, ...over })

function show(
  phase: Partial<ShowdownPhaseInput>,
  over: Partial<Omit<Parameters<typeof bandDuel>[0], 'phase'>> = {},
) {
  return bandDuel({
    phase: showdownPhase({
      duels: [duel()], ownEntryIds: ['you'], sealedMatchweek: 6, inPlayMatchweek: null,
      revealSeen: new Map([['you', null]]), revealColumnMissing: false, recapSeenAt: '2026-12-31T00:00:00Z', ...phase,
    }),
    youEntry: 'you', livePoints: new Map([['you', 300], ['them', 100]]), fixtures: [game({ homeScore: 1 })],
    openFirstKickoff: '2026-10-03T14:00:00Z', sealedOpensAt: '2026-10-01T09:00:00Z', canReveal: true, ...over,
  })
}

describe('before the reveal, nothing identifies the opponent', () => {
  it.each([
    ['drawn, walkout not watched', {}, {}],
    ['drawn, nobody to introduce yet', {}, { canReveal: false }],
    ['still sealed', { duels: [] }, {}],
    ['sealed, with last week finished', { duels: [duel({ settled_at: '2026-09-29T00:00:00Z', points_a: 0, points_b: 500, result: 'b' })] }, {}],
  ] as const)('%s', (_, phase, over) => {
    const answer = show(phase as Partial<ShowdownPhaseInput>, over)
    expect(answer?.them).toBe('sealed')
    expect(JSON.stringify(answer)).not.toMatch(/"them":\{|entry/)
  })
})

describe('the middle', () => {
  const met = { revealSeen: new Map([['you', 'd1']]) }

  it('drawn: the Reveal button, or words when there is nobody to introduce', () => {
    expect(show({})).toMatchObject({ matchweek: 5, middle: { kind: 'reveal' } })
    expect(show({}, { canReveal: false })?.middle).toEqual({ kind: 'words', text: 'Not started' })
  })

  it('met: counting to the first game', () => {
    expect(show(met)).toEqual({ matchweek: 5, you: 'you', them: { entry: 'them' }, middle: { kind: 'kickoff', at: '2026-10-03T14:00:00Z' } })
    expect(show(met, { openFirstKickoff: null })?.middle).toEqual({ kind: 'words', text: 'To play' })
  })

  it('in play: the running score, yours first whichever side you were drawn on', () => {
    expect(show({ inPlayMatchweek: 5 })?.middle).toEqual({ kind: 'live', you: 300, them: 100, firstKickoff: null })
  })

  it('locked, with no game started: still counting, to the EARLIEST kickoff', () => {
    const fixtures = [game({ kickoffAt: '2026-10-04T14:00:00Z' }), game(), game({ kickoffAt: '2026-10-05T19:00:00Z' })]
    expect(show({ inPlayMatchweek: 5 }, { fixtures })?.middle).toMatchObject({ firstKickoff: '2026-10-03T14:00:00Z' })
    expect(show({ inPlayMatchweek: 5 }, { fixtures: [...fixtures, game({ homeScore: 0 })] })?.middle).toMatchObject({ firstKickoff: null })
    expect(show({ inPlayMatchweek: 5 }, { fixtures: [] })?.middle).toMatchObject({ firstKickoff: null })
  })

  it.each([['b', 500, 'won'], ['draw', 250, 'tied'], ['draw', 0, 'tied'], ['a', 0, 'lost']] as const)(
    'decided: the week\'s own points; stored %s, paid %i, means %s', (stored, paid, result) => {
    const settled = duel({ settled_at: '2026-10-06T00:00:00Z', result: stored, points_a: 250, points_b: paid, accuracy_a: 400, accuracy_b: 700 })
    expect(show({ duels: [settled], recapSeenAt: null })?.middle).toEqual({ kind: 'final', you: 700, them: 400, result })
  })

  it('sealed: the clock to the draw, on the sealed week', () => {
    expect(show({ duels: [] })).toEqual({ matchweek: 6, you: 'you', them: 'sealed', middle: { kind: 'sealed', opensAt: '2026-10-01T09:00:00Z' } })
    expect(show({ duels: [] }, { sealedOpensAt: null })?.middle).toEqual({ kind: 'sealed', opensAt: null })
  })
})

it('a bye is nobody at every stage — never a sealed opponent, never a tie', () => {
  const bye = { entry_a: 'you', entry_b: null }
  const settled = duel({ ...bye, settled_at: '2026-10-06T00:00:00Z', result: 'none', points_a: 250, accuracy_a: 700 })
  for (const answer of [
    show({ duels: [duel(bye)] }), show({ duels: [duel(bye)], inPlayMatchweek: 5 }), show({ duels: [settled], recapSeenAt: null }),
  ]) expect(answer).toEqual({ matchweek: 5, you: 'you', them: 'bye', middle: { kind: 'words', text: 'No opponent' } })
})

it('no duel to show: nobody drawn and nothing sealed, or a viewer with no entry', () => {
  expect(show({ duels: [], sealedMatchweek: null })).toBeNull()
  expect(show({ duels: [], ownEntryIds: [] }, { youEntry: null })).toBeNull()
})
