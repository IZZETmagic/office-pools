import { describe, expect, it } from 'vitest'

// The app's copies — the app cannot import lib/, so it keeps them (see lib/pools/appCardBlocks.ts).
import { lmsHomeLine as appLmsHome, lmsOut as appLmsOut, poolCardBlocks as appBlocks } from '../../mobile/lib/poolCardBlocks'
import {
  isAskingForPicks as appAsking,
  isWaitingForPicks as appWaiting,
  poolNeedsPredictions as appNeeds,
} from '../../mobile/lib/needsPredictions'
import { isPoolFinished as appFinished, poolStatusDisplay as appStatusDisplay } from '../../mobile/lib/poolStatus'

// The website's — what its pool card is drawn from (design review Decision 22).
import { lmsHomeLine as webLmsHome, poolCardBlocks as webBlocks, type BlockInput } from '../pools/appCardBlocks'
import { cardStatus, type CardStatusInput } from '../pools/picksStatus'

// ⚠ THE WEBSITE'S POOL CARD IS THE APP'S POOLS-TAB CARD ("Match exactly", Ryan 2026-12-14). The two
// copies of the rules must give the same answer for every game and state, or the same pool says
// two different things on the two platforms — the drift this decision exists to end.

const base: BlockInput = {
  predictionMode: 'league_pickem',
  leagueMode: 'pickem',
  currentRank: 2,
  totalEntries: 12,
  totalPoints: 4000,
  hasScoringStarted: true,
  level: null,
  formResults: ['exact', 'winner', 'miss', 'winner_gd', 'miss'],
  league: null,
}
const league = {
  leagueMode: 'pickem',
  openMatchweek: 16,
  inPlayMatchweek: null,
  matchweekCount: 38,
  showdown: null,
  lms: null,
  table: null,
}

const LMS_IN = {
  roundsWon: 2, roundNumber: 7, clubsUsed: 1, clubPool: 20, survivorsLeft: 3, roundEntrants: 3, isEliminated: false,
  eliminatedMatchweek: null, inRound: true, clubName: 'Man Utd', clubCrest: 'https://media.api-sports.io/football/teams/33.png',
}
const lmsCase = (over: Partial<typeof LMS_IN> | Record<string, unknown>): BlockInput => ({
  ...base, leagueMode: 'last_man_standing', currentRank: 4, totalPoints: 0,
  league: { ...league, leagueMode: 'last_man_standing', lms: { ...LMS_IN, ...over } as never },
})

const BLOCK_CASES: Array<[string, BlockInput]> = [
  ['World Cup with a level', { ...base, predictionMode: 'full_tournament', leagueMode: null, level: { number: 9, name: 'Oracle' }, totalPoints: 8150, currentRank: 7, totalEntries: 42 }],
  ['World Cup, no level yet', { ...base, predictionMode: 'progressive', leagueMode: null, level: null }],
  ['World Cup before scoring', { ...base, predictionMode: 'full_tournament', leagueMode: null, hasScoringStarted: false, currentRank: null }],
  ["Pick'em, matchweek open", { ...base, league }],
  ["Pick'em, matchweek in play", { ...base, league: { ...league, inPlayMatchweek: 15 } }],
  ["Pick'em, season over", { ...base, league: { ...league, openMatchweek: null } }],
  ["Pick'em, no matchweek count", { ...base, league: { ...league, matchweekCount: null } }],
  ['Showdown', { ...base, leagueMode: 'showdown', league: { ...league, leagueMode: 'showdown', showdown: { duelPoints: 3000, won: 5, tied: 2, lost: 3, recentDuels: ['won', 'tied', 'lost', 'bye', 'won'] } } }],
  ['Last Man Standing, still in', { ...base, leagueMode: 'last_man_standing', league: { ...league, leagueMode: 'last_man_standing', lms: { roundsWon: 2, roundNumber: 6, clubsUsed: 1, clubPool: 20, survivorsLeft: 7, roundEntrants: 10, isEliminated: false } } }],
  ['Last Man Standing, out, no club pool', { ...base, leagueMode: 'last_man_standing', league: { ...league, leagueMode: 'last_man_standing', lms: { roundsWon: 0, roundNumber: null, clubsUsed: 0, clubPool: 0, survivorsLeft: 3, roundEntrants: 0, isEliminated: true } } }],
  ['Last Man Standing, in, backing a club (option A)', lmsCase({})],
  ['Last Man Standing, in, no club yet', lmsCase({ clubName: null, clubCrest: null })],
  ['Last Man Standing, a club with no crest', lmsCase({ clubCrest: null })],
  ['Last Man Standing, out in matchweek 16', lmsCase({ isEliminated: true, eliminatedMatchweek: 16, clubName: null, clubCrest: null, survivorsLeft: 4, roundEntrants: 10 })],
  ['Last Man Standing, waiting for the next round', lmsCase({ inRound: false, clubName: null, clubCrest: null })],
  ['Table, provisional', { ...base, leagueMode: 'table', totalPoints: 1860, league: { ...league, leagueMode: 'table', table: { spotOn: 5, clubCount: 20, averageOff: 3.3, hasTable: true, isFinal: false } } }],
  ['Table, not started', { ...base, leagueMode: 'table', league: { ...league, leagueMode: 'table', table: { spotOn: 0, clubCount: 20, averageOff: null, hasTable: true, isFinal: false } } }],
  ['Table, none filed', { ...base, leagueMode: 'table', league: { ...league, leagueMode: 'table', table: { spotOn: 0, clubCount: 20, averageOff: null, hasTable: false, isFinal: false } } }],
  ['Table, final', { ...base, leagueMode: 'table', league: { ...league, leagueMode: 'table', table: { spotOn: 7, clubCount: 20, averageOff: 2.1, hasTable: true, isFinal: true } } }],
]

describe('the stat strip: app copy and website copy agree', () => {
  it.each(BLOCK_CASES)('%s', (_name, input) => {
    expect(webBlocks(input)).toEqual(appBlocks(input as never))
  })
})

describe("the Home card's Last Man Standing line: app copy and website copy agree", () => {
  it.each(BLOCK_CASES)('%s', (_name, input) => {
    expect(webLmsHome(input)).toEqual(appLmsHome(input as never))
  })
})

const statusBase: CardStatusInput = {
  status: 'open',
  entryCount: 1,
  predictionMode: 'league_pickem',
  leagueHasSubmitted: false,
  openRoundUnsubmitted: false,
  bestEntrySubmitted: false,
  picksDue: true,
}

/** The app's foot, exactly as PoolListItem decides it (with poolSummary's mapping). */
function appFoot(c: CardStatusInput) {
  if (appFinished({ status: c.status })) return { kind: 'finished', label: appStatusDisplay({ status: c.status }).label }
  // PoolListItem: out of a Last Man Standing round reads "Out · matchweek N", before needed/open/submitted.
  const out = appLmsOut(c as never)
  if (out) return { kind: 'out', matchweek: out.matchweek }
  const asked = {
    needsPredictions: appNeeds({
      entryCount: c.entryCount,
      predictionMode: c.predictionMode,
      leagueHasSubmitted: c.leagueHasSubmitted,
      progressiveUnsubmitted: c.openRoundUnsubmitted,
      entryHasSubmitted: c.bestEntrySubmitted,
    }),
    picksDue: c.picksDue,
  }
  if (appAsking(asked)) return { kind: 'needed' }
  if (appWaiting(asked)) return { kind: 'open' }
  return { kind: 'submitted' }
}

const STATUS_CASES: Array<[string, CardStatusInput]> = [
  ['league, owes picks, asked', statusBase],
  ['league, owes picks, matchweek before still playing', { ...statusBase, picksDue: false }],
  ['league, submitted', { ...statusBase, leagueHasSubmitted: true }],
  ['league, no entries', { ...statusBase, entryCount: 0 }],
  ['World Cup full, not submitted', { ...statusBase, predictionMode: 'full_tournament', leagueHasSubmitted: null }],
  ['World Cup full, submitted', { ...statusBase, predictionMode: 'full_tournament', leagueHasSubmitted: null, bestEntrySubmitted: true }],
  ['progressive, open round unsubmitted', { ...statusBase, predictionMode: 'progressive', leagueHasSubmitted: null, bestEntrySubmitted: true, openRoundUnsubmitted: true }],
  ['progressive, nothing open', { ...statusBase, predictionMode: 'progressive', leagueHasSubmitted: null, openRoundUnsubmitted: false }],
  ['completed pool', { ...statusBase, status: 'completed' }],
  ['upcoming pool', { ...statusBase, status: 'upcoming' }],
  ['Last Man Standing, out in matchweek 16', { ...statusBase, leagueHasSubmitted: true, league: { lms: { ...LMS_IN, isEliminated: true, eliminatedMatchweek: 16 } } }],
  ['Last Man Standing, in and picked', { ...statusBase, leagueHasSubmitted: true, league: { lms: LMS_IN } }],
  ['Last Man Standing, waiting for the next round', { ...statusBase, leagueHasSubmitted: true, league: { lms: { ...LMS_IN, inRound: false } } }],
]

describe('the status line: app copy and website copy agree', () => {
  it.each(STATUS_CASES)('%s', (_name, input) => {
    expect(cardStatus(input)).toEqual(appFoot(input))
  })
})
