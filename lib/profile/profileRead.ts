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
//
// 2026-12-19: the Profile became the app's hub (app/profile/page.tsx) and Ryan
// removed Statistics and Prediction History ("Remove both, like the app"). The
// read no longer fetches every pick, fixture and team for a history nobody
// shows; it keeps the pools and the stored-score counts the hub's Predictions
// number is made of.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

import { readPoolCards, type CardMembership, type CardPoolRow, type PoolCardFields } from '@/lib/pools/cardRead'
import {
  getShadowReadPools,
  readMatchScoreClassification,
  type MatchScoreClassification,
} from '@/lib/scoring/readSource'
import type { createAdminClient } from '@/lib/supabase/server'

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
  /** The competition and the pool's status: the hub's Seasons tile counts live and finished ones. */
  tournament_id: string
  status: string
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

export type ProfileData = {
  pools: ProfilePool[]
}

type ProfilePoolRow = CardPoolRow & { pool_name: string }
type ProfileCard = ProfilePoolRow & PoolCardFields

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
      tournament_id: c.tournament_id,
      status: c.status,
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

/**
 * The website Profile's pools, for one member, with each World Cup entry's stored-score counts.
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

  // --- Accuracy: World Cup scoring pools, from their stored scores ----------
  const scoredCards = cards.filter((c) => hasWorldCupPicks(c) && c.best_entry_id)
  if (scoredCards.length === 0) return { pools: profilePools(cards, new Map()) }

  // Each entry's stored scores come from the same source as its pool's
  // leaderboard: the shadow tables for a pool on the shadow flag.
  const shadowPools = await getShadowReadPools(admin)
  const shadowIds: string[] = []
  const prodIds: string[] = []
  for (const c of scoredCards) (shadowPools.has(c.pool_id) ? shadowIds : prodIds).push(c.best_entry_id as string)

  const [shadowScores, prodScores] = await Promise.all([
    readMatchScoreClassification(admin, shadowIds, 'shadow'),
    readMatchScoreClassification(admin, prodIds, 'prod'),
  ])
  return { pools: profilePools(cards, countAccuracy([...shadowScores, ...prodScores])) }
}
