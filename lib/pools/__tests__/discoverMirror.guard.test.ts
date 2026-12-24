// =============================================================
// Discover and its preview: the website and the app say the same thing
// =============================================================
// `lib/pools/discoverCard.ts` and `lib/pools/poolPreview.ts` are hand copies of the app's modules (the
// app cannot import lib/). A copy that drifted would tell one person picks lock in two days and another
// that the pool ends in May — which is what the website did until 2026-12-24, when Ryan asked for the
// two to align. Compares BEHAVIOUR: both copies answer for the same pools.
// =============================================================

import { describe, expect, it } from 'vitest'
import * as webCard from '../discoverCard'
import * as webPreview from '../poolPreview'
import * as appCard from '../../../mobile/lib/discoverCard'
import * as appPreview from '../../../mobile/lib/poolPreview'
import { poolTypeOf as appPoolTypeOf } from '../../../mobile/lib/poolsFilter'
import { LEAGUE_ID } from '@/lib/design/competitionColor'

const NOW = new Date('2026-12-24T12:00:00Z')
const at = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString()

// Four seasons: mid-way with an hour's notice, at kick-off, not started, and over.
const ROWS: webCard.MatchweekRow[] = [
  { season_id: 'mid', matchweek_number: 16, lock_at: at(-90), first_kickoff_at: at(-89), fixture_count: 10 },
  { season_id: 'mid', matchweek_number: 17, lock_at: at(43), first_kickoff_at: at(44), fixture_count: 10 },
  { season_id: 'mid', matchweek_number: 18, lock_at: at(110), first_kickoff_at: at(111), fixture_count: 9 },
  { season_id: 'mid', matchweek_number: 38, lock_at: at(3700), first_kickoff_at: at(3701), fixture_count: 10 },
  { season_id: 'kickoff', matchweek_number: 2, lock_at: at(5), first_kickoff_at: at(5), fixture_count: 8 },
  { season_id: 'new', matchweek_number: 1, lock_at: at(30), first_kickoff_at: at(30.5), fixture_count: null },
  { season_id: 'over', matchweek_number: 34, lock_at: at(-500), first_kickoff_at: at(-499), fixture_count: 9 },
]
const webClocks = webCard.seasonClocks(ROWS, NOW)
const appClocks = appCard.seasonClocks(ROWS, NOW)

const LEAGUE_GAMES = ['pickem', 'showdown', 'last_man_standing', 'table', null, 'not_a_mode']
const POOLS: webPreview.PreviewPool[] = []
for (const season of ['mid', 'kickoff', 'new', 'over', 'missing']) {
  for (const leagueMode of LEAGUE_GAMES) {
    for (const leagueDepth of ['results', 'scores', null]) {
      for (const leagueStartMatchweek of [null, 18]) {
        POOLS.push({
          poolName: 'galacticoco', poolCode: 'ABC123', predictionMode: 'league_pickem', leagueMode, leagueDepth, leagueStartMatchweek,
          leagueTableLockAt: season === 'over' ? at(-1) : at(20), predictionDeadline: at(3800),
          externalLeagueId: season === 'missing' ? null : LEAGUE_ID.premierLeague, seasonClock: webClocks.get(season) ?? null,
        })
      }
    }
  }
}
for (const predictionMode of ['full_tournament', 'progressive', 'bracket_picker', 'not_a_mode', null]) {
  POOLS.push({
    poolName: 'Cup', poolCode: 'CUP999', predictionMode, leagueMode: null, leagueDepth: null, leagueStartMatchweek: null,
    leagueTableLockAt: null, predictionDeadline: at(30), externalLeagueId: LEAGUE_ID.worldCup, seasonClock: null,
  })
}

describe('the website and the app agree about every public pool', () => {
  it('read the season the same way', () => {
    expect([...webClocks]).toEqual([...appClocks])
  })

  it('show the same matchweek, lock, countdown and prediction style', () => {
    for (const pool of POOLS) {
      const label = `${pool.predictionMode}/${pool.leagueMode}/${pool.leagueDepth}/${pool.leagueStartMatchweek}`
      const web = webCard.discoverCardFacts(pool, pool.seasonClock, NOW)
      expect(web, label).toEqual(appCard.discoverCardFacts(pool, pool.seasonClock, NOW))
      expect(webCard.predictionStyleOf(pool), label).toBe(appCard.predictionStyleOf(pool))
      expect(webCard.poolTypeOf(pool), label).toBe(appPoolTypeOf(pool))
    }
    for (const hours of [-1, 0.3, 5, 23.9, 24, 47, 49, 400]) {
      expect(webCard.formatCountdown(at(hours), NOW), `${hours}h`).toEqual(appCard.formatCountdown(at(hours), NOW))
    }
    expect(webCard.PREDICTION_STYLE_LABEL).toEqual(appCard.PREDICTION_STYLE_LABEL)
    expect(webCard.formatSince('2026-08-26T12:00:00Z')).toBe(appCard.formatSince('2026-08-26T12:00:00Z'))
  })

  it('explain the game, price it and share it in the same words', () => {
    const prices = { group_exact_score: 100, group_correct_difference: 75, group_correct_result: 50 }
    const limits = [
      { maxEntriesPerUser: 1, maxParticipants: null, memberCount: 4 },
      { maxEntriesPerUser: 3, maxParticipants: 20, memberCount: 4 },
    ]
    for (const pool of POOLS) {
      const label = `${pool.predictionMode}/${pool.leagueMode}/${pool.leagueDepth}`
      for (const limit of limits) {
        expect(webPreview.previewLines(pool, limit, NOW), label).toEqual(appPreview.previewLines(pool, limit, NOW))
      }
      expect(webPreview.leaguePointsCards(pool, prices), label).toEqual(appPreview.leaguePointsCards(pool, prices))
      expect(webPreview.leaguePointsCards(pool, null), label).toBeNull()
      expect(webPreview.shareMessage(pool), label).toEqual(appPreview.shareMessage(pool))
    }
  })

  it('compares real answers, not two blanks', () => {
    const [galacticoco] = POOLS
    expect(webPreview.howItWorks(galacticoco, NOW)[0]).toMatch(/all 10 Premier League matches/)
    expect(webCard.formatCountdown(webCard.discoverCardFacts(galacticoco, galacticoco.seasonClock, NOW).lockAt, NOW)).toEqual({ text: '43h', soon: false })
  })
})
