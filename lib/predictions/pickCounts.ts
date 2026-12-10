// =============================================================
// How many World Cup picks each entry has made.
// =============================================================
// The owning module for `predictions` reads (see the confinement rule in
// eslint.config.mjs). Used by the pool cards (lib/pools/cardRead.ts) for the
// "6 of 10 picked" pill and for an entry's level before its first scored match.
//
// World Cup only, by construction: a league entry's picks are in
// `league_predictions` (or `league_lms_picks`, `league_table_predictions`), so
// a league entry id passed here counts 0. The card read never passes one.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * One head count per entry. No rows come back, so PostgREST's silent
 * 1,000-row cap cannot cut a count short — which an `.in()` row read across
 * several entries can: one busy account holds 520 pick rows today, and a World
 * Cup entry is up to 104 each.
 *
 * An error counts as 0 and is logged under `label`.
 */
export async function countWorldCupPicks(
  client: SupabaseClient,
  entryIds: string[],
  label = 'pick counts',
): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const ids = Array.from(new Set(entryIds.filter(Boolean)))
  await Promise.all(
    ids.map(async (entryId) => {
      const { count, error } = await client
        .from('predictions')
        .select('entry_id', { count: 'exact', head: true })
        .eq('entry_id', entryId)
      if (error) console.error(`[${label}] pick count ${entryId} — ${error.code || 'no-code'}: ${error.message}`)
      out.set(entryId, count ?? 0)
    }),
  )
  return out
}
