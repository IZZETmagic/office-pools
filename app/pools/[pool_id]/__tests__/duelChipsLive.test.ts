// Chips once the matches are on, and afterwards: the Duel tab, The Room, the recap and the duel page, as HTML.
// The sums are migration 238's and are tested there. This holds the pages to showing them: whose picks do not
// count, which match was called out, and nothing at all in a pool without chips.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { DUEL_PTS, FORM, HISTORY, NAMES, PEOPLE, PICKS, SERIES, TOTALS, duelScores, fixtures, perFixture, scores, week } from '@/app/dev-harness/chips/data'
import { chipResults, NO_CHIPS, type ChipKey, type PlayedChip, type PoolChips } from '@/lib/league/duelChips'
import { DuelRecapSheet } from '../DuelRecapSheet'
import DuelsTab from '../DuelsTab'
import { ShowdownRoom } from '../ShowdownRoom'
import { DuelTotals } from '../TeamSheet'
import { DuelDecision } from '../duel/[matchweek]/DuelDecision'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }))
// The recap opens in a dialog, which draws itself into the page's body. There is no page here.
vi.mock('react-dom', async (real) => ({ ...(await real<typeof import('react-dom')>()), createPortal: (x: unknown) => x }))

const chip = (entryId: string, key: ChipKey, over: Partial<PlayedChip> = {}): PlayedChip => ({
  chipId: `${entryId}-${key}`, duelId: 'd1', matchweek: 20, half: 2, entryId, chip: key, fixture: null, fixtureLabel: null,
  returned: null, effect: null, effectEntryId: null, ...over,
})
const pool = (played: PlayedChip[]): PoolChips => ({ startsAt: 1, lastMatchweek: 38, memberCount: 8, open: { matchweek: 21, lockAt: '2027-01-16T13:30:00Z' }, played })
const CALL = chip('you', 'call', { fixture: 194, fixtureLabel: 'EVE v AST' })
const N = 4

function live(chips: PoolChips) {
  const duels = week(20), score = chips === NO_CHIPS ? new Map() : duelScores(duels, N, PICKS, chips.played)
  const points = scores(N)
  for (const d of duels) { const s = score.get(d.duel_id); if (s) { points.set(d.entry_a, s.a.score); points.set(d.entry_b!, s.b.score) } }
  return { duels, score, points }
}
function tab(chips: PoolChips) {
  const { duels, score, points } = live(chips)
  return renderToStaticMarkup(createElement(DuelsTab, {
    poolId: 'mock', duels: [...HISTORY, ...duels], entryNames: NAMES, ownEntryIds: ['you'], openMatchweek: 21, inPlayMatchweek: 20, waitingMatchweeks: [],
    sealedMatchweek: 21, sealedOpensAtLatest: null, openFirstKickoff: null, entryPeople: PEOPLE, livePoints: points, perFixture: perFixture(N),
    fixtures: fixtures(N, true) as never, ownOutcomes: new Map(), ownPredictions: [], totals: TOTALS, form: FORM as never, duelPoints: DUEL_PTS,
    onGoToPicks() {}, layout: 'onepage', showContent: true, bandHeader: null, bandTabs: null, series: SERIES,
    revealSeen: new Map([['you', 'd1']]), revealColumnMissing: false, recapSeenAt: '2027-01-04T00:00:00Z',
    duelChips: { chips, refresh: async () => {}, play: async () => ({ ok: false, reason: 'error' }) } as never, duelScores: score,
  }))
}
/** The three words that only describe two sheets against each other. */
const SHEET_TALK = ['games left', 'points in it', 'dead heat']
/** The strip under the matches that holds them. Empty is still wrong: it draws a line and a gap. */
const SHEET_FOOT = 'px-3 sm:px-5 py-4 border-t border-border-default'

describe('the Duel tab, during the matches', () => {
  it('marks the called match and spells out the score', () => {
    const html = tab(pool([CALL]))
    expect(html).toContain('Your Call-Out +100')
    for (const line of ['Picks', 'The Call-Out', 'Duel score', '+100']) expect(html).toContain(line)
    expect(html).toContain('6 games left')
    expect(html).toContain(SHEET_FOOT)
  })
  it('a side that took the room is drawn back, and nothing is said about the two sheets', () => {
    const html = tab(pool([chip('them', 'room')]))
    expect(html).toContain('opacity-40')
    expect(html).toContain('<s class="opacity-60">300</s>')
    for (const said of [...SHEET_TALK, SHEET_FOOT]) expect(html).not.toContain(said)
  })
  it('puts the pool’s other chips on the faces', () => {
    expect(tab(pool([chip('mia', 'stakes', { duelId: 'd2' })]))).toContain('alt="Double Stakes"')
  })
  it('a pool without chips reads as it always has', () => {
    const html = tab(NO_CHIPS)
    for (const word of ['Call-Out', 'Duel score', 'opacity-40', '/chips/']) expect(html).not.toContain(word)
    expect(html).toContain('6 games left')
  })
})

describe('The Room', () => {
  const room = (over: { inPlay: number | null; waiting?: number[]; seen: string }) => {
    const chips = pool([CALL, chip('them', 'room'), chip('mia', 'stakes', { duelId: 'd2' })])
    const { duels, score } = live(chips)
    return renderToStaticMarkup(createElement(ShowdownRoom, {
      poolId: 'mock', duels, entryNames: NAMES, entryPeople: PEOPLE, ownEntryIds: ['you'], matches: [], inPlayMatchweek: over.inPlay,
      waitingMatchweeks: over.waiting ?? [],
      openMatchweek: over.inPlay ? 21 : 20, unwatchedMatchweek: null, livePerFixture: perFixture(N), chips,
      revealSeen: new Map([['you', over.seen]]), liveDuelScores: score,
    }))
  }
  it('names each side’s chip, on the duel score', () => {
    const html = room({ inPlay: 20, seen: 'd1' })
    for (const name of ['The Call-Out', 'Take the Room', 'Double Stakes']) expect(html).toContain(name)
    expect(html).toMatch(/400[\s\S]{0,200}250/)
  })
  it('says nothing about chips on a week whose walk-out is still to be watched', () => {
    const html = room({ inPlay: null, seen: 'h19' })
    for (const name of ['The Call-Out', 'Take the Room', 'Double Stakes']) expect(html).not.toContain(name)
    expect(room({ inPlay: null, seen: 'd1' })).toContain('The Call-Out')
  })
  it('keeps the chips of a duel that was played and has not settled', () => {
    expect(room({ inPlay: null, waiting: [20], seen: 'n21' })).toContain('The Call-Out')
  })
})

describe('afterwards', () => {
  const you = { name: 'Priya', person: PEOPLE.get('you')! }, them = { name: 'Sarah', person: PEOPLE.get('them')! }
  const results = (played: PlayedChip[]) => chipResults({ chips: pool(played), duelId: 'd1', youEntry: 'you', themEntry: 'them', themName: 'Sarah' })
  const recap = (played: PlayedChip[], points: number) => renderToStaticMarkup(createElement(DuelRecapSheet, {
    reviewHref: '#', onDismiss() {}, recap: {
      entryId: 'you', matchweek: 20, settledAt: '2027-01-07T22:30:00Z', points, result: 'won', chips: results(played),
      you: { ...you, score: 500 }, them: { ...them, score: 400 },
    },
  }))
  const page = (played: PlayedChip[], roomTaken: boolean) => renderToStaticMarkup(createElement(DuelDecision, {
    poolId: 'mock', poolName: 'Monday Grief', matchweek: 20, paid: 0, chips: results(played), roomTaken,
    verdict: { term: 'DECISION', outcome: 'lost', margin: 150, scorelineDisagrees: true },
    scoreline: { yourFixtures: 3, theirFixtures: 2, levelFixtures: 5, yourPoints: 250, theirPoints: 400 },
    decisiveFixture: null, bestCall: null, you: { entryId: 'you', ...you }, them: { entryId: 'them', ...them }, record: null, quote: null,
    position: { now: 3, before: 3 }, shareUrl: '#', topOfWeek: null, streak: null, form: [],
  }))

  it('the recap lists what each chip did, and pays 1,000 with its comma', () => {
    const html = recap([chip('you', 'stakes', { effect: 1000 })], 1000)
    expect(html).toContain('Your Double Stakes')
    expect(html).toContain('+1,000')
    expect(recap([], 500)).not.toContain('/chips/')
  })
  it('a duel somebody took the room in is told in points, not in matches won', () => {
    const html = page([chip('you', 'room', { effect: 250 })], true)
    // Once as the big number, once beside the chip.
    expect(html.match(/>250</g)).toHaveLength(2)
    expect(html).toContain('>400<')
    for (const said of ['Decided by', 'Turned on', 'fixtures won', 'You took more of the games']) expect(html).not.toContain(said)
  })
  it('any other duel still is', () => {
    const html = page([], false)
    for (const said of ['Decided by', 'Turned on', 'fixtures won', 'You took more of the games']) expect(html).toContain(said)
    expect(html).not.toContain('>Chips<')
  })
  it('no lines, no block', () => {
    expect(renderToStaticMarkup(createElement(DuelTotals, { lines: [] }))).toBe('')
  })
})
