// =============================================================
// Every fixture of a set of World Cup competitions, with team names.
// =============================================================
// The owning module for `matches` reads (see the confinement rule in
// eslint.config.mjs). Used by the website Profile's Prediction History
// (lib/profile/profileRead.ts): one read across the competitions it shows,
// rather than one per pool.
//
// World Cup only, by construction: a league's fixtures are `league_fixtures`,
// keyed by season, so a league tournament id returns nothing here.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

import { fetchAllPages } from '@/lib/poolData'
import type { Match } from '@/lib/tournament'

/** A fixture, with its competition and full-time and shoot-out scores. */
export type WorldCupFixture = Match & {
  tournament_id: string
  home_score_ft: number | null
  away_score_ft: number | null
  home_score_pso: number | null
  away_score_pso: number | null
  winner_team_id: string | null
  is_completed: boolean
}

/** In match_number order. Errors are logged and skipped (the caller shows fewer rows). */
export async function readWorldCupFixtures(
  client: SupabaseClient,
  tournamentIds: string[],
  label = 'fixtures',
): Promise<WorldCupFixture[]> {
  const ids = Array.from(new Set(tournamentIds.filter(Boolean)))
  if (ids.length === 0) return []
  const rows = await fetchAllPages<Record<string, unknown>>(`${label} matches`, (from, to) =>
    client
      .from('matches')
      .select(
        'match_id, tournament_id, match_number, stage, group_letter, match_date, venue, status, home_team_id, away_team_id, home_team_placeholder, away_team_placeholder, home_score_ft, away_score_ft, home_score_pso, away_score_pso, winner_team_id, is_completed, home_team:teams!matches_home_team_id_fkey(country_name, flag_url), away_team:teams!matches_away_team_id_fkey(country_name, flag_url)',
      )
      .in('tournament_id', ids)
      .order('match_number', { ascending: true })
      .range(from, to),
  )
  // A to-one embed can arrive as a one-element array.
  const one = (t: unknown) => (Array.isArray(t) ? t[0] ?? null : t ?? null)
  return rows.map((m) => ({ ...m, home_team: one(m.home_team), away_team: one(m.away_team) }) as unknown as WorldCupFixture)
}
