// =============================================================
// How many matches each World Cup competition has.
// =============================================================
// The owning module for `matches` reads (see the confinement rule in
// eslint.config.mjs). Used by the pool cards (lib/pools/cardRead.ts): a World
// Cup card's "of 104" and an entry's level before its first scored match.
//
// World Cup only, by construction: a league's fixtures are `league_fixtures`,
// keyed by season, so a league tournament id counts 0 here. The card read
// never passes one.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

/** One head count per tournament. An error counts as 0 and is logged under `label`. */
export async function countWorldCupMatches(
  client: SupabaseClient,
  tournamentIds: string[],
  label = 'match counts',
): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const ids = Array.from(new Set(tournamentIds.filter(Boolean)))
  await Promise.all(
    ids.map(async (tid) => {
      const { count, error } = await client
        .from('matches')
        .select('*', { count: 'exact', head: true })
        .eq('tournament_id', tid)
      if (error) console.error(`[${label}] match count ${tid} — ${error.code || 'no-code'}: ${error.message}`)
      out.set(tid, count ?? 0)
    }),
  )
  return out
}
