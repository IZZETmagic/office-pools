import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readLeagueLeaderboard } from '@/lib/league/leaderboard'
import type { PoolCardFields } from '@/lib/pools/cardRead'
import { getShadowReadPools, readEntryScoring, seasonTotalPoints, type EntryScoring, type ScoringSource } from '@/lib/scoring/readSource'
import type { createAdminClient } from '@/lib/supabase/server'
import type { PicksNow, Place } from '../types'

// Points and places come from the readers the player pages use, so staff see what the member sees.

type Admin = ReturnType<typeof createAdminClient>
export type ScoredPool = { pool_id: string; prediction_mode: string; league_mode: string | null; league_season_id: string | null }

export const isLeaguePool = (p: { prediction_mode: string }) => p.prediction_mode === 'league_pickem'
export const isLms = (p: { league_mode: string | null }) => p.league_mode === 'last_man_standing'

/** Every entry's points and rank, each from the engine its own pool's leaderboard reads. */
export async function readScores(admin: SupabaseClient, entries: Array<{ entryId: string; pool: ScoredPool }>): Promise<Map<string, EntryScoring>> {
  const out = new Map<string, EntryScoring>()
  if (entries.length === 0) return out
  const shadow = await getShadowReadPools(admin as Admin)
  const by: Record<ScoringSource, string[]> = { league: [], shadow: [], prod: [] }
  for (const e of entries) by[isLeaguePool(e.pool) ? 'league' : shadow.has(e.pool.pool_id) ? 'shadow' : 'prod'].push(e.entryId)
  for (const source of ['league', 'shadow', 'prod'] as const) {
    // `in (…)` goes in the web address, which has a length limit
    for (let i = 0; i < by[source].length; i += 150) {
      for (const [id, s] of await readEntryScoring(admin as Admin, by[source].slice(i, i + 150), source)) out.set(id, s)
    }
  }
  return out
}

/** Last Man Standing: in, out, or waiting for the next round. Never a place. */
export async function readLmsPlaces(admin: SupabaseClient, pool: ScoredPool): Promise<{ places: Map<string, Place>; order: string[] }> {
  const places = new Map<string, Place>()
  if (!isLms(pool) || !pool.league_season_id) return { places, order: [] }
  const { leaderboard, error } = await readLeagueLeaderboard(admin, pool.pool_id, { league_season_id: pool.league_season_id, league_mode: pool.league_mode })
  if (error || !leaderboard) throw new Error(`leaderboard: ${error}`)
  for (const r of leaderboard.rows) {
    if (!r.lms) continue
    places.set(r.entry_id, {
      kind: 'lms',
      state: !r.lms.in_round ? 'next' : r.lms.eliminated_matchweek === null ? 'in' : 'out',
      matchweek: r.lms.eliminated_matchweek,
      roundsWon: r.lms.rounds_won,
    })
  }
  return { places, order: leaderboard.rows.map((r) => r.entry_id) }
}

export function placeOf(pool: ScoredPool, score: EntryScoring | undefined, of: number, lms: Map<string, Place>, entryId: string): Place {
  if (isLms(pool)) return lms.get(entryId) ?? null
  return score?.current_rank != null ? { kind: 'place', rank: score.current_rank, of } : null
}

/** Last Man Standing has no points to show. */
export const pointsOf = (pool: ScoredPool, score: EntryScoring | undefined) => (isLms(pool) || !score ? null : seasonTotalPoints(score))

/** How far through the open week's picks an entry is. Null when nothing is open for it. */
export function picksNow(
  pool: ScoredPool & { status: string; archived_at: string | null },
  card: Pick<PoolCardFields, 'openMatchweekNumber' | 'prediction_deadline' | 'totalMatches' | 'predictedMatches' | 'currentRoundLabel' | 'picks_due' | 'lms'>,
  now = Date.now(),
): PicksNow {
  if (pool.archived_at || pool.status === 'completed' || card.totalMatches === 0) return null
  if (!card.prediction_deadline || Date.parse(card.prediction_deadline) <= now) return null
  if (isLms(pool) && (!card.lms?.inRound || card.lms.isEliminated)) return null
  if (isLeaguePool(pool) && pool.league_mode !== 'table' && card.openMatchweekNumber === null) return null
  const label = pool.league_mode === 'table' ? 'Table' : isLeaguePool(pool) ? `Matchweek ${card.openMatchweekNumber}` : card.currentRoundLabel ?? 'Picks'
  return {
    label,
    made: card.predictedMatches,
    total: card.totalMatches,
    closes: card.prediction_deadline,
    owed: card.picks_due && card.predictedMatches < card.totalMatches,
  }
}
