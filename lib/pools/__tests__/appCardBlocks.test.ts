import { describe, expect, it } from 'vitest'

import { poolCardBlocks, type BlockInput } from '../appCardBlocks'
import { cardStatus } from '../picksStatus'

// What each game's card says, on its own terms — not just "the same as the app" (the parity test
// covers that). The calls are the app's, argued out in lib/pools/appCardBlocks.ts.

const base: BlockInput = {
  predictionMode: 'league_pickem',
  leagueMode: 'pickem',
  currentRank: 2,
  totalEntries: 12,
  totalPoints: 4000,
  hasScoringStarted: true,
  level: null,
  formResults: [],
  league: { leagueMode: 'pickem', openMatchweek: 16, inPlayMatchweek: null, matchweekCount: 38, showdown: null, lms: null, table: null },
}
const c0 = { status: 'open', entryCount: 1, predictionMode: 'league_pickem', leagueHasSubmitted: true, openRoundUnsubmitted: false, bestEntrySubmitted: true, picksDue: true }
const kinds = (b: ReturnType<typeof poolCardBlocks>) => b.map((x) => (x.kind === 'stat' || x.kind === 'dots' ? x.label : x.kind))

describe('poolCardBlocks', () => {
  it("Pick'em: rank, points, matchweek, form, picks ring", () => {
    expect(kinds(poolCardBlocks(base))).toEqual(['rank', 'Points', 'Matchweek', 'Form', 'ring'])
  })

  it('Showdown shows the pool total beside the rank, with W-T-L and duel-coloured dots', () => {
    // The Prem pool on 18 Dec 2026: 4,200 from picks + 3,000 from duels = 7,200, the number the
    // leaderboard ranks on and the Home card prints.
    const b = poolCardBlocks({ ...base, totalPoints: 7200, league: { ...base.league!, leagueMode: 'showdown', showdown: { duelPoints: 3000, won: 5, tied: 2, lost: 3, recentDuels: ['won'] } } })
    expect(kinds(b)).toEqual(['rank', 'Points', 'Record', 'Form', 'ring'])
    expect(b[1]).toMatchObject({ value: '7,200' })
    expect(b[2]).toMatchObject({ value: '5-2-3', sub: 'W-T-L' })
    expect(b[3]).toMatchObject({ palette: 'duel' })
  })

  it('Showdown never puts duel points alone beside the rank', () => {
    // ⚠ The rank is built on picks + duels (league_finalize_ranks, since migration 121). Duel
    // points alone paired #2 with 3,000 while #3 had 3,500.
    const b = poolCardBlocks({ ...base, totalPoints: 7200, league: { ...base.league!, leagueMode: 'showdown', showdown: { duelPoints: 3000, won: 5, tied: 2, lost: 3, recentDuels: [] } } })
    const values = b.flatMap((x) => (x.kind === 'stat' ? [x.value] : []))
    expect(values).not.toContain('3,000')
    expect(b.some((x) => x.kind === 'stat' && x.label === 'Duel pts')).toBe(false)
  })

  it('Last Man Standing never shows a rank or points: In, still in, your club, rounds won (option A)', () => {
    const lms = { roundsWon: 2, roundNumber: 6, clubsUsed: 1, clubPool: 20, survivorsLeft: 7, roundEntrants: 10, isEliminated: false, eliminatedMatchweek: null, inRound: true, clubName: 'Arsenal', clubCrest: null }
    const b = poolCardBlocks({ ...base, league: { ...base.league!, leagueMode: 'last_man_standing', lms } })
    expect(kinds(b)).toEqual(['Round', 'Still in', 'club', 'Rounds won'])
    expect(cardStatus({ ...c0, league: { lms: { ...lms, isEliminated: true, eliminatedMatchweek: 16 } } })).toEqual({ kind: 'out', matchweek: 16 })
    expect(cardStatus({ ...c0, leagueHasSubmitted: true, league: { lms } })).toEqual({ kind: 'submitted' })
  })

  it('Table has no form dots (one decision a season)', () => {
    const b = poolCardBlocks({ ...base, league: { ...base.league!, leagueMode: 'table', table: { spotOn: 5, clubCount: 20, averageOff: 3.3, hasTable: true, isFinal: false } } })
    expect(kinds(b)).toEqual(['rank', 'Points', 'Spot on', 'Avg off', 'ring'])
    expect(b[1]).toMatchObject({ sub: 'provisional' })
  })

  it('the matchweek being played wins over the open one', () => {
    const b = poolCardBlocks({ ...base, league: { ...base.league!, inPlayMatchweek: 15 } })
    expect(b[2]).toMatchObject({ value: '15', sub: 'in play' })
  })

  it('a World Cup pool keeps its level', () => {
    const b = poolCardBlocks({ ...base, predictionMode: 'full_tournament', leagueMode: null, league: null, level: { number: 9, name: 'Oracle' } })
    expect(kinds(b)).toEqual(['rank', 'Points', 'Oracle', 'Form', 'ring'])
  })

  it('no rank before anyone has scored', () => {
    expect(poolCardBlocks({ ...base, hasScoringStarted: false })[0]).toMatchObject({ kind: 'rank', show: false })
  })
})

describe('cardStatus', () => {
  const c = { status: 'open', entryCount: 1, predictionMode: 'league_pickem', leagueHasSubmitted: false, openRoundUnsubmitted: false, bestEntrySubmitted: false, picksDue: true }
  it('asks for picks that are owed and due', () => expect(cardStatus(c)).toEqual({ kind: 'needed' }))
  it("doesn't chase picks while the matchweek before is still played", () => expect(cardStatus({ ...c, picksDue: false })).toEqual({ kind: 'open' }))
  it('a finished pool says so instead of nagging', () => expect(cardStatus({ ...c, status: 'completed' })).toEqual({ kind: 'finished', label: 'Completed' }))
  it('no entries means nothing to ask for', () => expect(cardStatus({ ...c, entryCount: 0 })).toEqual({ kind: 'submitted' }))
})
