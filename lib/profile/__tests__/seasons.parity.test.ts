// Seasons on the website must say what Seasons in the app says (Profile hub step 2, 2026-12-19).
// The app keeps its own copy of the rules (mobile/lib/profileHub.ts) because it cannot import lib/;
// this runs both over the same pools — every game, live and finished, archived, before scoring,
// a competition with no name — and fails if they ever differ.

import { describe, expect, it } from 'vitest'

import {
  groupByMode as appGroupByMode,
  groupSeasons as appGroupSeasons,
  seasonRowCells as appRowCells,
  seasonsTeaser as appTeaser,
} from '@/mobile/lib/profileHub'

import { groupByMode, groupSeasons, seasonRowCells, seasonsTeaser, type SeasonPoolInput, type SeasonTournament } from '../seasons'

const league = { leagueMode: 'pickem', openMatchweek: 16, inPlayMatchweek: null, matchweekCount: 38, showdown: null, lms: null, table: null }

const pool = (over: Partial<SeasonPoolInput> & Pick<SeasonPoolInput, 'poolId' | 'poolName' | 'tournamentId'>): SeasonPoolInput => ({
  predictionMode: 'league_pickem',
  leagueMode: 'pickem',
  currentRank: 2,
  totalEntries: 12,
  totalPoints: 4000,
  hasScoringStarted: true,
  level: null,
  formResults: ['exact', 'winner', 'miss'],
  league,
  status: 'open',
  memberCount: 12,
  ...over,
})

const POOLS: SeasonPoolInput[] = [
  pool({ poolId: 'sd', poolName: 'Prem 2026/27 Showdown', tournamentId: 'pl', leagueMode: 'showdown', totalPoints: 7500,
    league: { ...league, leagueMode: 'showdown', showdown: { duelPoints: 3000, won: 5, tied: 2, lost: 3, recentDuels: ['won', 'lost'] } } }),
  pool({ poolId: 'tb1', poolName: 'Predict the Table', tournamentId: 'pl', leagueMode: 'table', totalPoints: 1820, currentRank: 1, totalEntries: 6,
    league: { ...league, leagueMode: 'table', table: { spotOn: 5, clubCount: 20, averageOff: 3.5, hasTable: true, isFinal: false } } }),
  pool({ poolId: 'tb2', poolName: 'Football Daddies (Prem)', tournamentId: 'pl', leagueMode: 'table', totalPoints: 1600, totalEntries: 3,
    league: { ...league, leagueMode: 'table', table: { spotOn: 2, clubCount: 20, averageOff: 3.9, hasTable: true, isFinal: false } } }),
  pool({ poolId: 'lms', poolName: 'Football Daddies Standing', tournamentId: 'pl', leagueMode: 'last_man_standing', memberCount: 3,
    league: { ...league, leagueMode: 'last_man_standing', lms: { roundsWon: 2, roundNumber: 6, clubsUsed: 2, clubPool: 20, survivorsLeft: 3, roundEntrants: 3, isEliminated: false } } }),
  pool({ poolId: 'lms-out', poolName: 'Last Man Standing', tournamentId: 'pl', leagueMode: 'last_man_standing', memberCount: 10,
    league: { ...league, leagueMode: 'last_man_standing', lms: { roundsWon: 3, roundNumber: 7, clubsUsed: 2, clubPool: 20, survivorsLeft: 1, roundEntrants: 10, isEliminated: true } } }),
  pool({ poolId: 'pk', poolName: 'Ligue My Crack', tournamentId: 'l1', totalPoints: 3000, currentRank: 1, totalEntries: 1, memberCount: 1 }),
  pool({ poolId: 'pk-new', poolName: 'A brand new pool', tournamentId: 'll', hasScoringStarted: false, currentRank: null, totalPoints: 0 }),
  pool({ poolId: 'wc1', poolName: 'The Road To Glory', tournamentId: 'wc', predictionMode: 'full_tournament', leagueMode: null, league: null,
    status: 'completed', level: { number: 9, name: 'Oracle' }, totalPoints: 8150, currentRank: 7, totalEntries: 42 }),
  pool({ poolId: 'wc2', poolName: 'Bracket Night', tournamentId: 'wc', predictionMode: 'bracket_picker', leagueMode: null, league: null,
    status: 'completed', totalPoints: 900 }),
  pool({ poolId: 'wc3', poolName: 'Net Asset Value', tournamentId: 'wc', predictionMode: 'progressive', leagueMode: null, league: null,
    status: 'completed' }),
  pool({ poolId: 'gone', poolName: 'Archived one', tournamentId: 'pl' }),
  pool({ poolId: 'nameless', poolName: 'No competition row', tournamentId: 'missing' }),
]

const TOURNAMENTS: SeasonTournament[] = [
  { tournamentId: 'pl', name: 'Premier League 2026/27', startDate: '2026-08-15', endDate: '2027-05-23' },
  { tournamentId: 'l1', name: 'Ligue 1 2026/27', startDate: '2026-08-16', endDate: '2027-05-22' },
  { tournamentId: 'll', name: 'La Liga 2026/27', startDate: '2026-08-15', endDate: null },
  { tournamentId: 'wc', name: 'FIFA World Cup 2026', startDate: '2026-06-11', endDate: '2026-07-19' },
]
const ARCHIVED = new Set(['gone'])

describe('Seasons: the website and the app agree', () => {
  it('group the same competitions, in the same order, with the same pools', () => {
    expect(groupSeasons(POOLS, TOURNAMENTS, ARCHIVED)).toEqual(appGroupSeasons(POOLS as never, TOURNAMENTS, ARCHIVED))
  })

  it('split each competition into the same games, under the same headers', () => {
    for (const s of groupSeasons(POOLS, TOURNAMENTS, ARCHIVED)) {
      expect(groupByMode(s.pools)).toEqual(appGroupByMode(s.pools as never))
    }
  })

  it('give every pool the same two figures', () => {
    for (const p of POOLS) expect(seasonRowCells(p), p.poolName).toEqual(appRowCells(p as never))
  })

  it('word the tile the same', () => {
    for (const sections of [null, [], [{ live: true }], [{ live: false }], [{ live: true }, { live: true }, { live: false }]]) {
      expect(seasonsTeaser(sections)).toBe(appTeaser(sections))
    }
  })
})

describe('what Seasons shows (on its own terms)', () => {
  const sections = groupSeasons(POOLS, TOURNAMENTS, ARCHIVED)

  it('live competitions first, the archived pool left out, a missing name says "Competition"', () => {
    expect(sections.map((s) => [s.name, s.live])).toEqual([
      ['Premier League 2026/27', true],
      ['Ligue 1 2026/27', true],
      ['La Liga 2026/27', true],
      ['Competition', true],
      ['FIFA World Cup 2026', false],
    ])
    expect(sections.flatMap((s) => s.pools).some((p) => p.poolId === 'gone')).toBe(false)
  })

  it('Showdown shows the pool total beside the rank (2026-12-18), Last Man Standing never a rank', () => {
    expect(seasonRowCells(POOLS[0])).toEqual({ headers: ['Rank', 'Points'], cells: [{ value: '2nd', sub: 'of 12' }, { value: '7,500', sub: undefined, muted: undefined }] })
    // Its season score leads, then the round (option A, 2026-12-23).
    expect(seasonRowCells(POOLS[3])).toEqual({ headers: ['Rounds won', 'Round'], cells: [{ value: '2', sub: undefined, muted: undefined }, { value: 'In', sub: 'Round 6', muted: false }] })
  })

  it('before scoring the rank column says "—", and Points stays in its own column', () => {
    expect(seasonRowCells(POOLS[6]).cells[0]).toEqual({ value: '—', muted: true })
  })

  it('the weekly games come before the season-long ones', () => {
    const pl = sections[0]
    expect(groupByMode(pl.pools).map((g) => g.key.split('|')[0])).toEqual(['showdown', 'table', 'last_man_standing'])
  })
})
