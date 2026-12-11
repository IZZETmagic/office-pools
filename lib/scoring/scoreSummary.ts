// =============================================================
// Per-entry accuracy counts, streak and form, counted in Postgres.
// =============================================================
// `entry_match_score_summary` (migration 037) does the counting, so the scored
// rows never leave the database: one row per entry with scored matches.
//
// Moved here from `app/api/users/[user_id]/home-scoring/route.ts` (item 9,
// step 5) so the app's card route (`app/api/me/pool-cards`) reads the same
// numbers through the same call. The older route still uses it, for app builds
// that have not taken the update.
// =============================================================

import type { createAdminClient } from '@/lib/supabase/server'

type AdminClient = ReturnType<typeof createAdminClient>

export type ScoreSummaryRow = {
  entry_id: string
  total_completed: number
  exact_count: number
  correct_count: number
  /** Consecutive point-scoring matches counting back from the most recent. */
  streak: number
  /** Newest LAST, at most 5. */
  form: Array<'exact' | 'winner_gd' | 'winner' | 'miss'> | null
}

/**
 * The summaries for these entries, from one source.
 *
 * World Cup only: the RPC takes 'shadow' | 'prod' and counts `match_scores`
 * (or `shadow_match_scores`). It returns no row for an entry with no scored
 * matches — every bracket picker entry, and every entry before kickoff.
 *
 * ⚠ THROWS on error. A discarded error here is how the app's form and accuracy
 * rendered empty for everyone before the home-scoring route existed.
 */
export async function readScoreSummaries(
  admin: AdminClient,
  entryIds: string[],
  source: 'shadow' | 'prod',
): Promise<ScoreSummaryRow[]> {
  if (entryIds.length === 0) return []
  const { data, error } = await admin.rpc('entry_match_score_summary', {
    p_entry_ids: entryIds,
    p_source: source,
  })
  if (error) throw new Error(`entry_match_score_summary(${source}): ${error.message}`)
  return (data ?? []) as ScoreSummaryRow[]
}
