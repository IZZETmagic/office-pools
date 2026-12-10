// =============================================================
// ENTRY COUNT AND "HAS ANYTHING SCORED", FOR MANY POOLS, IN ONE READ
// =============================================================
// Item 9, step 2 (migration 208). Website Home, the Pools list and the app's
// Home route each need two facts per pool card:
//
//   entryCount  the "of Y" in "Rank X of Y". Entries, not members: a member
//               can hold several.
//   hasScoring  whether any entry has World Cup points yet. The Rank tile
//               stays hidden until then, because every entry is ranked on
//               zero before a ball is kicked.
//
// They were one count query PER POOL plus an unbounded read returning one row
// per scoring entry (PostgREST stops at 1,000 rows with no error). Now it is
// one call to `pool_entry_facts`, which groups by `pool_entries.pool_id` and
// returns at most one row per pool.
//
// ⚠ THE CLIENT DECIDES WHAT IS COUNTED. The function is security invoker:
// pass the signed-in user's client and the normal access rule applies, as it
// did for the old queries; pass the admin client only where the old code
// already used it.
//
// ⚠ A LEAGUE POOL'S GATE IS NOT HERE. A league is scored into
// `league_entry_totals`, which needs the admin client; each caller keeps that
// arm. `hasScoring` here is only the `pool_entries.scored_total_points` arm.
//
// A failed read logs and returns an empty map, so cards fall back to 0 entries
// and "not scored": what the old queries showed when they failed, except that
// it is no longer silent.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

export type PoolEntryFacts = {
  entryCount: number
  hasScoring: boolean
}

type FactsRow = {
  pool_id: string
  entry_count: number | null
  has_scoring: boolean | null
}

export async function readPoolEntryFacts(
  client: SupabaseClient,
  poolIds: string[],
  label = 'pool card',
): Promise<Map<string, PoolEntryFacts>> {
  const out = new Map<string, PoolEntryFacts>()
  const ids = Array.from(new Set(poolIds.filter(Boolean)))
  if (ids.length === 0) return out

  const { data, error } = await client.rpc('pool_entry_facts', { p_pool_ids: ids })
  if (error) {
    console.error(
      `[${label}] entry facts — ${error.code || 'no-code'}: ${error.message} | ` +
        `details=${error.details ?? '-'} | hint=${error.hint ?? '-'}`,
    )
    return out
  }
  for (const row of (data ?? []) as FactsRow[]) {
    out.set(row.pool_id, {
      entryCount: row.entry_count ?? 0,
      hasScoring: row.has_scoring === true,
    })
  }
  return out
}
