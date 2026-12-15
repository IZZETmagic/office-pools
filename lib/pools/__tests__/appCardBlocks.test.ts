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
const kinds = (b: ReturnType<typeof poolCardBlocks>) => b.map((x) => (x.kind === 'stat' || x.kind === 'dots' ? x.label : x.kind))

describe('poolCardBlocks', () => {
  it("Pick'em: rank, points, matchweek, form, picks ring", () => {
    expect(kinds(poolCardBlocks(base))).toEqual(['rank', 'Points', 'Matchweek', 'Form', 'ring'])
  })

  it('Showdown leads on duel points with W-T-L and duel-coloured dots', () => {
    const b = poolCardBlocks({ ...base, league: { ...base.league!, leagueMode: 'showdown', showdown: { duelPoints: 3000, won: 5, tied: 2, lost: 3, recentDuels: ['won'] } } })
    expect(kinds(b)).toEqual(['rank', 'Duel pts', 'Record', 'Form', 'ring'])
    expect(b[3]).toMatchObject({ palette: 'duel' })
  })

  it('Last Man Standing never shows a rank or points', () => {
    const b = poolCardBlocks({ ...base, league: { ...base.league!, leagueMode: 'last_man_standing', lms: { roundsWon: 2, roundNumber: 6, clubsUsed: 1, clubPool: 20, survivorsLeft: 7, roundEntrants: 10, isEliminated: false } } })
    expect(kinds(b)).toEqual(['Rounds', 'Clubs', 'Still in', 'ring'])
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
