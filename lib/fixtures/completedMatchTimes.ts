// =============================================================
// When each completed World Cup match finished, by tournament and match number.
// =============================================================
// The owning module for `matches` reads (see the confinement rule in
// eslint.config.mjs). Used to date the Activity feed's XP rows: a "+XP" row is
// dated to the match that paid it, the way the app has always dated it.
//
// World Cup only, by construction: a league pool's fixtures are not in
// `matches`, and league entries have no XP rows.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

/** `${tournamentId}:${matchNumber}` → when it completed (completed_at, else kickoff). */
export async function readCompletedMatchTimes(
  admin: SupabaseClient,
  tournamentIds: string[],
): Promise<{ times: Map<string, string>; error: string | null }> {
  const times = new Map<string, string>()
  if (tournamentIds.length === 0) return { times, error: null }
  // Paged: a World Cup is 104 matches, but a user in several tournaments could
  // pass PostgREST's silent 1,000-row cap.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from('matches')
      .select('tournament_id, match_number, match_date, completed_at')
      .in('tournament_id', tournamentIds)
      // ⚠ COMPLETED ONLY. A future kickoff would date a row in the future, which
      // the app renders as "just now".
      .eq('is_completed', true)
      .order('tournament_id')
      .order('match_number')
      .range(from, from + 999)
    if (error) return { times, error: `matches: ${error.message}` }
    for (const r of (data ?? []) as Array<{ tournament_id: string; match_number: number; match_date: string; completed_at: string | null }>) {
      times.set(`${r.tournament_id}:${r.match_number}`, r.completed_at ?? r.match_date)
    }
    if (!data || data.length < 1000) break
  }
  return { times, error: null }
}
