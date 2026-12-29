// =============================================================
// Every World Cup pick for a set of entries.
// =============================================================
// The owning module for `predictions` reads (see the confinement rule in
// eslint.config.mjs). Used by the website Profile's Prediction History
// (lib/profile/profileRead.ts): one batched read for the entries it shows,
// rather than a read per pool.
//
// World Cup only, by construction: a league entry's picks are in
// `league_predictions` (or `league_lms_picks`, `league_table_predictions`), so
// a league entry id passed here returns nothing. The caller never passes one.
//
// ⚠ Paged: a World Cup entry holds up to 104 picks, so a handful of entries
// passes PostgREST's silent 1,000-row cap. Entry ids are chunked to keep the
// request URL short.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

import { fetchAllPages } from '@/lib/poolData'

export type WorldCupPickRow = {
  prediction_id: string
  entry_id: string
  match_id: string
  predicted_home_score: number
  predicted_away_score: number
  predicted_home_pso: number | null
  predicted_away_pso: number | null
  predicted_winner_team_id: string | null
}

const CHUNK = 100

/** The picks, under the caller's client (the member's own, on Profile). Errors are logged and skipped. */
export async function readWorldCupPicks(
  client: SupabaseClient,
  entryIds: string[],
  label = 'picks',
): Promise<WorldCupPickRow[]> {
  const ids = Array.from(new Set(entryIds.filter(Boolean)))
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK))
  const pages = await Promise.all(
    chunks.map((chunk) =>
      fetchAllPages<WorldCupPickRow>(`${label} predictions`, (from, to) =>
        client
          .from('predictions')
          .select(
            'prediction_id, entry_id, match_id, predicted_home_score, predicted_away_score, predicted_home_pso, predicted_away_pso, predicted_winner_team_id',
          )
          .in('entry_id', chunk)
          .order('prediction_id', { ascending: true })
          .range(from, to),
      ),
    ),
  )
  return pages.flat()
}

/** One entry's picks for some matches, on the staff portal. Throws: "couldn't read" must never look like "no pick". */
export async function readEntryMatchPicks(
  client: SupabaseClient,
  entryId: string,
  matchIds: string[],
): Promise<Pick<WorldCupPickRow, 'match_id' | 'predicted_home_score' | 'predicted_away_score'>[]> {
  if (matchIds.length === 0) return []
  const { data, error } = await client
    .from('predictions')
    .select('match_id, predicted_home_score, predicted_away_score')
    .eq('entry_id', entryId)
    .in('match_id', matchIds)
  if (error) throw new Error(`predictions: ${error.message}`)
  return data
}
