// =============================================================
// One matchweek's picks, for the screens that show one matchweek.
// =============================================================
// The Showdown screens (the Duel tab's team sheet, the Room, the app's duel
// screen) each draw ONE matchweek: ten fixtures, two or a dozen entries. They
// used to get there by downloading every pick in the pool for the whole season
// (`/bulk`), on every pool open — (entries × locked fixtures) rows to draw ten.
// Recommendation 4 of *SportPool data from database to screen*, step 1
// (drafts/2026-12-08_all_picks_download_plan.md).
//
// ⚠⚠ THE REVEAL RULE IS NOT WRITTEN HERE. It is `computeReveal` +
// `gatePoolPredictions` from `lib/predictions/revealGate.ts`, the same two calls
// `/bulk` makes, fed this one matchweek's lock time instead of all
// thirty-eight. The rule: you may never see another member's pick for a week you
// can still change yourself. Your own picks are always yours.
//
// ⚠ A LEAGUE ADMIN DOES NOT BYPASS IT. The caller decides `seesEverything` with
// `bypassesRevealGate`, which says no to a league pool's admin (they play the
// pool) and yes only to a super admin looking at a pool they have not joined.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { matchweekKey } from '@/lib/competitionRounds'
import { computeReveal, gatePoolPredictions, type PredictionMode } from '@/lib/predictions/revealGate'
import { readAllLeaguePredictions } from './read'

/** A Scores-depth pick. `match_id` is the FIXTURE id — the World Cup's name for it. */
export type MatchweekScorePick = {
  entry_id: string
  match_id: string
  predicted_home_score: number
  predicted_away_score: number
}

/** A Results-depth pick: a tap, no scoreline. */
export type MatchweekOutcomePick = {
  entry_id: string
  match_id: string
  outcome: 'home' | 'draw' | 'away'
}

export type MatchweekPicks = {
  matchweek: number
  /**
   * Has this matchweek locked? Only then are other members' picks in here. Before
   * it, the arrays hold the caller's own picks and nothing else, and a screen
   * must read a rival's empty column as "not yet", never as "did not pick".
   */
  locked: boolean
  predictions: MatchweekScorePick[]
  outcomes: MatchweekOutcomePick[]
}

export async function readMatchweekPicks(
  admin: SupabaseClient,
  params: {
    poolId: string
    seasonId: string
    predictionMode: PredictionMode
    predictionDeadline: string | null
    matchweek: number
    /** The caller's own entries — always shown, locked or not. */
    ownEntryIds: Iterable<string>
    /** From `bypassesRevealGate`. Never a bare role check. */
    seesEverything: boolean
    now: Date
  },
): Promise<{ data: MatchweekPicks | null; error: string | null }> {
  const { poolId, seasonId, matchweek, now } = params

  const { data: mw, error: mwErr } = await admin
    .from('league_matchweeks')
    .select('matchweek_id, lock_at')
    .eq('season_id', seasonId)
    .eq('matchweek_number', matchweek)
    .maybeSingle()
  if (mwErr) return { data: null, error: `league_matchweeks: ${mwErr.message}` }
  // A matchweek the season does not have: nothing to show, and nothing hidden.
  if (!mw) return { data: null, error: null }
  const week = mw as { matchweek_id: string; lock_at: string | null }

  const { data: fx, error: fxErr } = await admin
    .from('league_fixtures')
    .select('fixture_id')
    .eq('matchweek_id', week.matchweek_id)
  if (fxErr) return { data: null, error: `league_fixtures: ${fxErr.message}` }
  const fixtureIds = ((fx ?? []) as Array<{ fixture_id: string }>).map((f) => f.fixture_id)

  // Retired entries are out for the same reason they are out of `/bulk` and the
  // leaderboard: someone who stopped participating is not in the pool.
  const { data: entryRows, error: entryErr } = await admin
    .from('pool_entries')
    .select('entry_id')
    .eq('pool_id', poolId)
    .is('retired_at', null)
  if (entryErr) return { data: null, error: `pool_entries: ${entryErr.message}` }
  const entryIds = ((entryRows ?? []) as Array<{ entry_id: string }>).map((e) => e.entry_id)

  const picks = await readAllLeaguePredictions(admin, entryIds, fixtureIds)
  if (picks.error) return { data: null, error: picks.error }

  // The gate's league branch reads each matchweek's lock time and nothing else
  // (see `readLeagueRevealContext`). Handing it this one week is handing it the
  // same input `/bulk` does, minus the thirty-seven weeks not on screen.
  const key = matchweekKey(matchweek)
  const reveal = computeReveal(
    { prediction_mode: params.predictionMode, prediction_deadline: params.predictionDeadline },
    [{ round_key: key, state: null, deadline: week.lock_at }],
    now,
  )
  const stageById = new Map(fixtureIds.map((id) => [id, key] as [string, string]))
  // Read once: an iterable can only be walked once, and the gate runs twice.
  const own = [...params.ownEntryIds]

  const gate = <T extends { entry_id: string; match_id: string }>(rows: T[]): T[] =>
    gatePoolPredictions({
      predictions: rows,
      ownEntryIds: own,
      isAdmin: params.seesEverything,
      reveal,
      matchStageById: stageById,
    })

  return {
    data: {
      matchweek,
      locked: reveal.revealed,
      predictions: gate(picks.predictions).map((p) => ({
        entry_id: p.entry_id,
        match_id: p.match_id,
        predicted_home_score: p.predicted_home_score,
        predicted_away_score: p.predicted_away_score,
      })),
      outcomes: gate(picks.outcomes),
    },
    error: null,
  }
}
