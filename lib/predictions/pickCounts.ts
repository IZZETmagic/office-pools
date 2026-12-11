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

// =============================================================
// Bracket picker: picks live in three tables, not `predictions`.
// =============================================================
// Item 9, step 5 (Ryan, 2026-12-10: the app's rule). A bracket entry's
// "X of N picked" counts its bracket picks out of the fixed slate. Counting its
// `predictions` rows out of the tournament's 104 matches — what the website's
// card did — read 0 of 104 for every bracket entry, all tournament.

/**
 * The bracket picker's fixed slate: 48 group positions (12 groups x 4), 12
 * third-place rankings, and 32 knockout picks (16 + 8 + 4 + 2 + third place +
 * final). Matches `bpTotalExpectedPicks` on the pool page.
 */
export const BRACKET_PICKER_PICK_TOTAL = 92

const BRACKET_PICK_TABLES = [
  'bracket_picker_group_rankings',
  'bracket_picker_third_place_rankings',
  'bracket_picker_knockout_picks',
] as const

/**
 * Bracket picks made per entry, across the three tables. Head counts, one per
 * entry per table, for the same reason as `countWorldCupPicks`: three tables at
 * up to 92 rows an entry reach the 1,000-row cap at eleven entries.
 *
 * An error counts as 0 and is logged under `label`.
 */
export async function countBracketPicks(
  client: SupabaseClient,
  entryIds: string[],
  label = 'bracket pick counts',
): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const ids = Array.from(new Set(entryIds.filter(Boolean)))
  await Promise.all(
    ids.flatMap((entryId) =>
      BRACKET_PICK_TABLES.map(async (table) => {
        const { count, error } = await client
          .from(table)
          .select('entry_id', { count: 'exact', head: true })
          .eq('entry_id', entryId)
        if (error) console.error(`[${label}] ${table} ${entryId} — ${error.code || 'no-code'}: ${error.message}`)
        out.set(entryId, (out.get(entryId) ?? 0) + (count ?? 0))
      }),
    ),
  )
  return out
}
