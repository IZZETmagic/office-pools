// The one set of award rules (lib/pools/awards.ts), item 9 step 7. Pinned: each of the rules Ryan
// chose on 2026-12-12, one test per difference that used to exist between the website and the app,
// so a change to any of them is a decision rather than drift.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { computePoolAwards, poolHasAwards, type AwardCandidate, type AwardStats } from '../awards'

const stats = (over: Partial<AwardStats> = {}): AwardStats => ({
  contrarian_wins: 0,
  crowd_agreement_pct: 0,
  total_completed: 10,
  exact_count: 0,
  current_streak: { type: 'none', length: 0 },
  ...over,
})

const row = (
  entry_id: string,
  s: Partial<AwardStats> | null = {},
  ranks: { current_rank?: number | null; previous_rank?: number | null } = {},
): AwardCandidate => ({
  entry_id,
  current_rank: ranks.current_rank ?? null,
  previous_rank: ranks.previous_rank ?? null,
  stats: s === null ? null : stats(s),
})

const award = (r: ReturnType<typeof computePoolAwards>, type: string) => r.awards.find((a) => a.type === type)
const card = (r: ReturnType<typeof computePoolAwards>, type: string) => r.superlatives.find((s) => s.type === type)

describe('poolHasAwards', () => {
  it('is true for a World Cup pool in either picking mode', () => {
    expect(poolHasAwards({ predictionMode: 'full_tournament', isLeague: false })).toBe(true)
    expect(poolHasAwards({ predictionMode: 'progressive', isLeague: false })).toBe(true)
  })

  it('is false for a bracket picker pool, which has no stats rows', () => {
    expect(poolHasAwards({ predictionMode: 'bracket_picker', isLeague: false })).toBe(false)
  })

  it('is false for every league pool, whatever its picking mode says', () => {
    expect(poolHasAwards({ predictionMode: 'full_tournament', isLeague: true })).toBe(false)
    expect(poolHasAwards({ predictionMode: null, isLeague: true })).toBe(false)
  })
})

describe('computePoolAwards', () => {
  it('gives nothing to an empty pool', () => {
    expect(computePoolAwards([])).toEqual({ awards: [], superlatives: [] })
  })

  it('names the first row MVP', () => {
    const r = computePoolAwards([row('a'), row('b')])
    expect(award(r, 'mvp')).toEqual({ type: 'mvp', label: 'MVP', entry_id: 'a' })
  })

  it('gives a tie to the better leaderboard place, for every award', () => {
    // b is above c on the board; both tie on everything.
    const same = {
      contrarian_wins: 4,
      crowd_agreement_pct: 80,
      exact_count: 6,
      current_streak: { type: 'hot' as const, length: 3 },
    }
    const r = computePoolAwards([row('a'), row('b', same), row('c', same)])
    for (const type of ['contrarian', 'crowd', 'hot', 'sharpshooter']) {
      expect(award(r, type)?.entry_id, type).toBe('b')
    }
    for (const type of ['contrarian', 'crowd', 'hot', 'sharpshooter']) {
      expect(card(r, type)?.entry_id, type).toBe('b')
    }
  })

  it('gives the chip and the card for the same award to the same entry', () => {
    const r = computePoolAwards([
      row('a', { contrarian_wins: 2, crowd_agreement_pct: 60, exact_count: 1 }),
      row('b', { contrarian_wins: 5, crowd_agreement_pct: 90, exact_count: 7 }),
    ])
    for (const type of ['contrarian', 'crowd', 'sharpshooter']) {
      expect(award(r, type)?.entry_id).toBe(card(r, type)?.entry_id)
    }
  })

  it('needs 3 finished matches for Crowd Follower, chip and card alike', () => {
    // One match at 100% agreement used to win the website's chip.
    const r = computePoolAwards([
      row('a', { crowd_agreement_pct: 100, total_completed: 1 }),
      row('b', { crowd_agreement_pct: 55, total_completed: 3 }),
    ])
    expect(award(r, 'crowd')?.entry_id).toBe('b')
    expect(card(r, 'crowd')).toMatchObject({ entry_id: 'b', detail: '55% consensus picks' })

    const none = computePoolAwards([row('a', { crowd_agreement_pct: 100, total_completed: 2 })])
    expect(award(none, 'crowd')).toBeUndefined()
    expect(card(none, 'crowd')).toBeUndefined()
  })

  it('gives Sharpshooter a chip as well as a card', () => {
    const r = computePoolAwards([row('a', { exact_count: 3 }), row('b', { exact_count: 1 })])
    expect(award(r, 'sharpshooter')).toEqual({ type: 'sharpshooter', label: 'Sharpshooter', entry_id: 'a' })
    expect(card(r, 'sharpshooter')).toMatchObject({ entry_id: 'a', detail: '3 exact scores' })
  })

  it('counts the streak on both streak chips, from 3', () => {
    const r = computePoolAwards([
      row('a', { current_streak: { type: 'hot', length: 4 } }),
      row('b', { current_streak: { type: 'cold', length: 5 } }),
    ])
    expect(award(r, 'hot')?.label).toBe('On Fire (4)')
    expect(award(r, 'cold')?.label).toBe('Ice Cold (5)')

    const short = computePoolAwards([
      row('a', { current_streak: { type: 'hot', length: 2 } }),
      row('b', { current_streak: { type: 'cold', length: 2 } }),
    ])
    expect(award(short, 'hot')).toBeUndefined()
    expect(award(short, 'cold')).toBeUndefined()
  })

  it('shows streak cards from 2, and says what the cold streak is', () => {
    const r = computePoolAwards([
      row('a', { current_streak: { type: 'hot', length: 2 } }),
      row('b', { current_streak: { type: 'cold', length: 2 } }),
    ])
    expect(card(r, 'hot')).toMatchObject({ title: 'Hottest Right Now', entry_id: 'a', detail: '2-match win streak' })
    // The website said "2 misses in last 4": the 4 was made up.
    expect(card(r, 'cold')).toMatchObject({ title: 'Ice Cold', entry_id: 'b', detail: '2 misses in a row' })
  })

  it('counts contrarian wins rather than calling them a share of picks', () => {
    const r = computePoolAwards([row('a', { contrarian_wins: 6, total_completed: 20 })])
    expect(card(r, 'contrarian')?.detail).toBe('6 contrarian wins')
    expect(card(computePoolAwards([row('a', { contrarian_wins: 1 })]), 'contrarian')?.detail).toBe(
      '1 contrarian win',
    )
  })

  it('reports rank movement without claiming it was one matchday', () => {
    const r = computePoolAwards([
      row('a', {}, { current_rank: 1, previous_rank: 4 }),
      row('b', {}, { current_rank: 2, previous_rank: 1 }),
      row('c', {}, { current_rank: 3, previous_rank: 2 }),
    ])
    expect(card(r, 'climber')).toMatchObject({ title: 'Biggest Climber', entry_id: 'a', detail: 'Up 3 places' })
    // b and c both fell one place: the better place takes it.
    expect(card(r, 'faller')).toMatchObject({ title: 'Biggest Faller', entry_id: 'b', detail: 'Down 1 place' })
  })

  it('reports no movement before the pool has scored twice', () => {
    const r = computePoolAwards([row('a', {}, { current_rank: 1 }), row('b', {}, { current_rank: 2 })])
    expect(card(r, 'climber')).toBeUndefined()
    expect(card(r, 'faller')).toBeUndefined()
  })

  it('leaves an entry with no stats row out of every stat award, and gives nothing for zeros', () => {
    const r = computePoolAwards([row('a', null), row('b', {})])
    expect(r.awards).toEqual([{ type: 'mvp', label: 'MVP', entry_id: 'a' }])
    expect(r.superlatives).toEqual([])
  })

  it('keeps the order the screens list them in', () => {
    const r = computePoolAwards([
      row('a', {
        contrarian_wins: 1,
        crowd_agreement_pct: 50,
        exact_count: 1,
        current_streak: { type: 'hot', length: 3 },
      }, { current_rank: 1, previous_rank: 2 }),
      row('b', { current_streak: { type: 'cold', length: 3 } }, { current_rank: 2, previous_rank: 1 }),
    ])
    expect(r.awards.map((a) => a.type)).toEqual(['mvp', 'contrarian', 'crowd', 'hot', 'cold', 'sharpshooter'])
    expect(r.superlatives.map((s) => s.type)).toEqual([
      'hot',
      'cold',
      'contrarian',
      'crowd',
      'sharpshooter',
      'climber',
      'faller',
    ])
  })
})

// The point of the file: two surfaces, one set of rules. A third copy anywhere would be the drift
// this item removed, so both callers must import the rules and neither may word a card itself.
describe('both leaderboards use these rules', () => {
  const ROOT = join(__dirname, '..', '..', '..')
  const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')
  const callers: Array<[string, string]> = [
    ['the website leaderboard', read('app', 'pools', '[pool_id]', 'LeaderboardTab.tsx')],
    // The app's leaderboard route hands its rows to this file.
    ["the app's leaderboard", read('lib', 'pools', 'worldCupLeaderboard.ts')],
  ]

  it("the app's leaderboard route builds its World Cup body with that file", () => {
    const route = read('app', 'api', 'pools', '[pool_id]', 'leaderboard', 'route.ts')
    expect(route).toMatch(/buildWorldCupLeaderboard\(/)
    expect(route).not.toMatch(/awards\.push|superlatives\.push/)
  })

  it.each(callers)('%s imports them and words no card of its own', (_name, src) => {
    expect(src).toMatch(/import \{[^}]*computePoolAwards[^}]*\} from '@\/lib\/pools\/awards'/)
    expect(src).toMatch(/computePoolAwards\(/)
    expect(src).toMatch(/poolHasAwards\(/)
    // The card captions, as template text. Comments elsewhere in these files may still say
    // "contrarian wins" or "exact scores" in passing, so the patterns are the templates themselves.
    for (const phrase of ['-match win streak`', 'misses in ', 'contrarian wins`', '% consensus picks`', ' exact scores`', 'places`', 'against consensus']) {
      expect(src, phrase).not.toContain(phrase)
    }
  })
})
