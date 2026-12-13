// =============================================================
// THE WEBSITE PROFILE'S READ
// =============================================================
// Item 9, step 8. `app/profile/page.tsx` built its statistics with its own
// sequential loops: a member count, the entry's picks, the pool's settings, the
// tournament's every fixture and the entry's picks AGAIN, per pool, one after
// another. Two of those (settings, and the teams + conduct read) were never
// used, and its "of N matches" count read every fixture of every tournament.
// It also knew nothing about league pools (0 points, rank "--"), chose a pool's
// entry by points where every other surface chooses by rank, and counted
// archived pools, which its own Archived tab promises it does not.
//
// Now:
//   - The pools are the member's NON-ARCHIVED pools, finished ones included
//     (Ryan, 2026-12-13: "All non-archived"), so World Cup history stays.
//   - Each pool's facts come from the shared card read (lib/pools/cardRead.ts),
//     the same one website Home, the Pools list and the app use: the
//     leaderboard's points, the rank, the entry chosen by rank, the field size,
//     picks made. League pools included.
//   - Accuracy comes from the STORED per-match scores (the backend's
//     classification), not from re-comparing raw scorelines in the browser,
//     which ignored knockout and penalty rules. They are the rows the app's
//     accuracy counts (`entry_match_score_summary`), so the numbers agree.
//   - Prediction History reads every chosen entry's picks, the fixtures and the
//     teams in a few batched reads, not a pair per pool.
//
// ⚠ Prediction History is World Cup only (`predictions` + `match_scores`). A
// league pool's picks live in other tables; it is listed and counted, but has
// no history rows yet.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

import { resolvePredictedBracket } from '@/lib/bracketResolver'
import { readWorldCupFixtures, type WorldCupFixture } from '@/lib/fixtures/worldCupFixtures'
import { readWorldCupPicks, type WorldCupPickRow } from '@/lib/predictions/entryPicks'
import { readPoolCards, type CardMembership, type CardPoolRow, type PoolCardFields } from '@/lib/pools/cardRead'
import {
  getShadowReadPools,
  readMatchScoreClassification,
  type MatchScoreClassification,
} from '@/lib/scoring/readSource'
import type { createAdminClient } from '@/lib/supabase/server'
import type { PredictionMap, Team } from '@/lib/tournament'

type AdminClient = ReturnType<typeof createAdminClient>

/** Stored score types. The score tables' CHECK allows these four only. */
type ScoreType = 'exact' | 'winner_gd' | 'winner' | 'miss'

export type ProfileAccuracy = {
  exact: number
  winnerGd: number
  winnerOnly: number
  incorrect: number
  /** Scored matches: the sum of the four above. */
  completed: number
}

/** One pool on the Profile, as its card describes it. */
export type ProfilePool = {
  pool_id: string
  pool_name: string
  prediction_mode: string
  is_league: boolean
  /** Last Man Standing has no points and no rank: both are shown as "--". */
  is_last_man_standing: boolean
  /** The entry the card describes: best leaderboard rank, then points. */
  entry_id: string | null
  /** The pool leaderboard's total for that entry. */
  total_points: number
  current_rank: number | null
  /** Entries ranked in the pool (a member may hold several). */
  field_size: number
  /** Picks made, in the card's own unit (the open matchweek for a league). */
  predicted: number
  predictable: number
  /** World Cup scoring pools only; null for bracket picker and league pools. */
  accuracy: ProfileAccuracy | null
}

/** One pick in Prediction History. */
export type ProfilePrediction = {
  prediction_id: string
  entry_id: string
  match_id: string
  predicted_home_score: number
  predicted_away_score: number
  predicted_home_team_name?: string | null
  predicted_away_team_name?: string | null
  matches: {
    match_id: string
    match_number: number
    stage: string
    group_letter: string | null
    match_date: string
    status: string
    home_score_ft: number | null
    away_score_ft: number | null
    home_team_placeholder: string | null
    away_team_placeholder: string | null
    home_team: { country_name: string } | null
    away_team: { country_name: string } | null
  }
}

export type ProfileData = {
  pools: ProfilePool[]
  predictions: ProfilePrediction[]
  /** `${entry_id}:${match_id}` → the stored result of that pick. */
  matchScoresMap: Record<string, { score_type: string; total_points: number }>
}

type ProfilePoolRow = CardPoolRow & { pool_name: string }
type ProfileCard = ProfilePoolRow & PoolCardFields

type PredictionRow = WorldCupPickRow

type TeamRow = Team & { tournament_id: string }

/** Pools whose picks are World Cup `predictions` scored into `match_scores`. */
const hasWorldCupPicks = (c: { league_season_id: string | null; prediction_mode: string }) =>
  !c.league_season_id && c.prediction_mode !== 'bracket_picker'

/** Count each entry's stored score types. */
export function countAccuracy(rows: Pick<MatchScoreClassification, 'entry_id' | 'score_type'>[]) {
  const byEntry = new Map<string, ProfileAccuracy>()
  for (const r of rows) {
    const a = byEntry.get(r.entry_id) ?? { exact: 0, winnerGd: 0, winnerOnly: 0, incorrect: 0, completed: 0 }
    const t = r.score_type as ScoreType
    if (t === 'exact') a.exact++
    else if (t === 'winner_gd') a.winnerGd++
    else if (t === 'winner') a.winnerOnly++
    else a.incorrect++
    a.completed++
    byEntry.set(r.entry_id, a)
  }
  return byEntry
}

/** The Profile's pool rows, from the cards and the counted accuracy. Pure. */
export function profilePools(cards: ProfileCard[], accuracyByEntry: Map<string, ProfileAccuracy>): ProfilePool[] {
  return cards.map((c) => {
    const entryId = c.best_entry_id
    return {
      pool_id: c.pool_id,
      pool_name: c.pool_name,
      prediction_mode: c.prediction_mode,
      is_league: c.league_season_id != null,
      is_last_man_standing: c.league_season_id != null && c.league_mode === 'last_man_standing',
      entry_id: entryId,
      total_points: c.total_points,
      current_rank: c.current_rank,
      field_size: c.totalEntries || c.memberCount,
      predicted: c.predictedMatches,
      predictable: c.totalMatches,
      accuracy:
        hasWorldCupPicks(c) && entryId
          ? accuracyByEntry.get(entryId) ?? { exact: 0, winnerGd: 0, winnerOnly: 0, incorrect: 0, completed: 0 }
          : null,
    }
  })
}

/** Prediction History rows, newest match first, with predicted knockout teams named. Pure. */
export function profilePredictions(
  cards: Pick<ProfileCard, 'best_entry_id' | 'prediction_mode' | 'tournament_id'>[],
  predictionRows: PredictionRow[],
  matchRows: WorldCupFixture[],
  teams: TeamRow[],
): ProfilePrediction[] {
  const matchById = new Map(matchRows.map((m) => [m.match_id, m]))
  const out: ProfilePrediction[] = []
  for (const p of predictionRows) {
    const m = matchById.get(p.match_id)
    if (!m) continue
    out.push({
      prediction_id: p.prediction_id,
      entry_id: p.entry_id,
      match_id: p.match_id,
      predicted_home_score: p.predicted_home_score,
      predicted_away_score: p.predicted_away_score,
      matches: {
        match_id: m.match_id,
        match_number: m.match_number,
        stage: m.stage,
        group_letter: m.group_letter,
        match_date: m.match_date,
        status: m.status,
        home_score_ft: m.home_score_ft ?? null,
        away_score_ft: m.away_score_ft ?? null,
        home_team_placeholder: m.home_team_placeholder,
        away_team_placeholder: m.away_team_placeholder,
        home_team: m.home_team ? { country_name: m.home_team.country_name } : null,
        away_team: m.away_team ? { country_name: m.away_team.country_name } : null,
      },
    })
  }

  // A full-tournament entry picks the knockout teams too: name them as its
  // own bracket resolves them. Display only, worked out from the picks alone.
  for (const c of cards) {
    if (c.prediction_mode !== 'full_tournament' || !c.best_entry_id) continue
    const entryId = c.best_entry_id
    const predictionMap: PredictionMap = new Map()
    for (const p of predictionRows) {
      if (p.entry_id !== entryId) continue
      predictionMap.set(p.match_id, {
        home: p.predicted_home_score,
        away: p.predicted_away_score,
        homePso: p.predicted_home_pso ?? null,
        awayPso: p.predicted_away_pso ?? null,
        winnerTeamId: p.predicted_winner_team_id ?? null,
      })
    }
    if (predictionMap.size === 0) continue
    const bracket = resolvePredictedBracket({
      matches: matchRows.filter((m) => m.tournament_id === c.tournament_id),
      predictionMap,
      teams: teams.filter((t) => t.tournament_id === c.tournament_id),
    })
    for (const pred of out) {
      if (pred.entry_id !== entryId || pred.matches.stage === 'group') continue
      const resolved = bracket.knockoutTeamMap.get(pred.matches.match_number)
      if (resolved) {
        pred.predicted_home_team_name = resolved.home?.country_name ?? null
        pred.predicted_away_team_name = resolved.away?.country_name ?? null
      }
    }
  }

  out.sort((a, b) => new Date(b.matches.match_date).getTime() - new Date(a.matches.match_date).getTime())
  return out
}

/**
 * Everything the website Profile's statistics and history show, for one member.
 *
 * `supabase` is the signed-in member's client: memberships and picks are read
 * under the normal access rules. `admin` reads the scoring tables (shadow
 * scores are deny-all), only for entries the first read proved are theirs.
 */
export async function readProfile(supabase: SupabaseClient, admin: AdminClient, userId: string): Promise<ProfileData> {
  const { data: rows, error } = await supabase
    .from('pool_members')
    .select(`
      role,
      joined_at,
      pools!inner(
        pool_id,
        pool_name,
        status,
        archived_at,
        prediction_mode,
        prediction_deadline,
        tournament_id,
        league_mode,
        league_season_id,
        league_table_lock_at,
        league_start_matchweek
      ),
      pool_entries(
        entry_id,
        has_submitted_predictions,
        current_rank,
        scored_total_points
      )
    `)
    .eq('user_id', userId)
    .order('joined_at', { ascending: false })
  if (error) console.error('[profile] memberships read failed — Profile shows no pools:', error.message)

  // Archived pools (migration 040) count toward nothing; Profile → Archived
  // lists them. Filtered BEFORE the card read so they cost nothing.
  const memberships = ((rows ?? []) as unknown as CardMembership<ProfilePoolRow>[]).filter(
    (m) => !m.pools.archived_at,
  )
  const cards = (await readPoolCards(supabase, admin, memberships, 'profile', {
    // Finished pools keep their "98 of 104" here, as on the app.
    countFinishedPicks: true,
  })) as ProfileCard[]

  // --- Prediction History + accuracy: World Cup scoring pools --------------
  const historyCards = cards.filter((c) => hasWorldCupPicks(c) && c.best_entry_id)
  const entryIds = historyCards.map((c) => c.best_entry_id as string)
  const tournamentIds = Array.from(new Set(historyCards.map((c) => c.tournament_id)))
  const needTeams = historyCards.some((c) => c.prediction_mode === 'full_tournament')

  if (entryIds.length === 0) {
    return { pools: profilePools(cards, new Map()), predictions: [], matchScoresMap: {} }
  }

  // Each entry's stored scores come from the same source as its pool's
  // leaderboard: the shadow tables for a pool on the shadow flag.
  const shadowPools = await getShadowReadPools(admin)
  const shadowIds: string[] = []
  const prodIds: string[] = []
  for (const c of historyCards) (shadowPools.has(c.pool_id) ? shadowIds : prodIds).push(c.best_entry_id as string)

  const [predictionRows, matchRows, teamRows, shadowScores, prodScores] = await Promise.all([
    readWorldCupPicks(supabase, entryIds, 'profile'),
    readWorldCupFixtures(supabase, tournamentIds, 'profile'),
    needTeams
      ? supabase
          .from('teams')
          .select('team_id, tournament_id, country_name, country_code, group_letter, fifa_ranking_points, flag_url')
          .in('tournament_id', tournamentIds)
          .then(({ data, error: teamsError }) => {
            if (teamsError) console.error('[profile] teams read failed:', teamsError.message)
            return ((data ?? []) as TeamRow[]).map((t) => ({
              ...t,
              group_letter: t.group_letter?.trim() || '',
              country_code: t.country_code?.trim() || '',
            }))
          })
      : Promise.resolve([] as TeamRow[]),
    readMatchScoreClassification(admin, shadowIds, 'shadow'),
    readMatchScoreClassification(admin, prodIds, 'prod'),
  ])

  const scores = [...shadowScores, ...prodScores]
  const matchScoresMap: ProfileData['matchScoresMap'] = {}
  for (const s of scores) {
    matchScoresMap[`${s.entry_id}:${s.match_id}`] = { score_type: s.score_type, total_points: s.total_points }
  }

  return {
    pools: profilePools(cards, countAccuracy(scores)),
    predictions: profilePredictions(historyCards, predictionRows, matchRows, teamRows),
    matchScoresMap,
  }
}
