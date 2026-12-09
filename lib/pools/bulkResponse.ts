// =============================================================
// The all-picks download (`/api/pools/:id/bulk`) for a LEAGUE pool
// =============================================================
// Recommendation 4, step 4 (drafts/2026-12-09_finishing_the_open_recommendations_plan.md,
// item 2). Until 2026-12-09 a league pool went through the World Cup path first:
// `getPoolBulkData` read the cache switch, the pool a second time, the entries
// through `pool_members`, and the World Cup `predictions` table — which always
// returns nothing for a league pool — and then the route read the entries a
// second time and ran the league reads one after another. About ten reads in
// series.
//
// Now a league pool reads its entries once (by `pool_entries.pool_id`, trigger-
// maintained since migration 056), then fetches everything else together.
// The RESPONSE IS UNCHANGED — same keys, same rows, same order:
// - `predictions` and `outcomes` are what older app builds still read
//   (`useLeaguePoolPicks`, runtime 1.3.0 before 99eb7f48);
// - `matchScores` is what the website's league Banter reads (levels).
//
// It gives up the 45 s shared cache, which almost never hit at a handful of
// calls a day, and which a league pool's picks never went through anyway.
//
// ⚠ THE REVEAL GATE IS APPLIED HERE, PER VIEWER — same rule, same function as
// the World Cup path (`gatePoolPredictions`). Never return the raw picks.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { readMatchScoresNarrow } from '@/lib/scoring/readSource'
import { readAllLeaguePredictions, readLeagueRevealContext } from '@/lib/league/read'
import { computeReveal, gatePoolPredictions, type PredictionMode } from '@/lib/predictions/revealGate'
import type { PredictionData, MatchScoreNarrow } from '@/app/pools/[pool_id]/types'

export type PoolBulkResponse = {
  predictions: PredictionData[]
  matchScores: MatchScoreNarrow[]
  /**
   * League pools at Results depth, where a pick is a TAP rather than a
   * scoreline. Carried separately because `PredictionData` requires non-null
   * scores — widening it would put a nullable hole through four World Cup call
   * sites to describe a league concept. Absent for every bracket pool.
   */
  outcomes?: Array<{ entry_id: string; match_id: string; outcome: 'home' | 'draw' | 'away' }>
}

export async function buildLeagueBulkResponse(
  admin: SupabaseClient,
  args: {
    poolId: string
    seasonId: string
    predictionMode: string | null
    predictionDeadline: string | null
    /** The viewer's membership; null only for a super admin viewing without joining. */
    memberId: string | null
    /** `bypassesRevealGate(...)` — the caller decides, as for the World Cup path. */
    seesEverything: boolean
    now?: Date
  },
): Promise<PoolBulkResponse> {
  // Retired entries are excluded for the same reason they are excluded from the
  // leaderboard: someone who stopped participating is not in the pool.
  const { data: entryRows, error: entryErr } = await admin
    .from('pool_entries')
    .select('entry_id')
    .eq('pool_id', args.poolId)
    .is('retired_at', null)
  // Loud, and a 500 rather than an empty pool: an empty answer reads to a
  // member as "nobody has picked", and the page offers a retry on an error.
  if (entryErr) throw new Error(`[pools/bulk] league entries: ${entryErr.message}`)
  const entryIds = ((entryRows ?? []) as Array<{ entry_id: string }>).map((e) => e.entry_id)

  const gated = !args.seesEverything

  const [matchScores, picks, ownRes, ctx] = await Promise.all([
    readMatchScoresNarrow(admin, entryIds, 'league'),
    readAllLeaguePredictions(admin, entryIds),
    gated && args.memberId
      ? admin.from('pool_entries').select('entry_id').eq('member_id', args.memberId)
      : Promise.resolve({ data: [] as Array<{ entry_id: string }>, error: null }),
    gated ? readLeagueRevealContext(admin, args.seasonId) : Promise.resolve(null),
  ])

  if (picks.error) {
    // Loud. A silent empty array here reads to a member as "nobody has
    // picked", which is the failure mode this codebase keeps producing.
    console.error('[pools/bulk] league predictions failed:', picks.error)
  }
  const allPredictions = picks.predictions as unknown as PredictionData[]
  const allOutcomes = picks.outcomes

  if (!gated) {
    return { predictions: allPredictions, matchScores, outcomes: allOutcomes }
  }

  if (ctx?.error) console.error('[pools/bulk] league reveal context failed:', ctx.error)
  const ownIds = new Set(((ownRes.data ?? []) as Array<{ entry_id: string }>).map((e) => e.entry_id))

  const reveal = computeReveal(
    {
      prediction_mode: (args.predictionMode ?? 'full_tournament') as PredictionMode,
      prediction_deadline: args.predictionDeadline,
    },
    ctx?.roundStates ?? [],
    args.now ?? new Date(),
  )
  const matchStageById = ctx?.stageById ?? new Map<string, string>()

  const predictions = gatePoolPredictions({
    predictions: allPredictions,
    ownEntryIds: ownIds,
    isAdmin: false, // the bypass case returned above
    reveal,
    matchStageById,
  })
  // Outcomes go through the SAME gate, not a parallel rule. They are picks; a
  // Results pool leaking them a matchweek early would be exactly the leak the
  // gate exists to prevent.
  const outcomes = gatePoolPredictions({
    predictions: allOutcomes,
    ownEntryIds: ownIds,
    isAdmin: false,
    reveal,
    matchStageById,
  })

  return { predictions, matchScores, outcomes }
}
