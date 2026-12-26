// =============================================================
// THE LEAGUE FORM TAB — its shape, and the sums the screen does on it
// =============================================================
// Pick'em and Showdown only. Plan: drafts/2026-12-25_league_form_tab_plan.md. One entry's season: a row
// per matchweek with a square per fixture, where it left them in the pool, and (Showdown) the duel.
//
// The numbers come from migration 224 through `readLeagueForm`, in exactly these shapes.
//
// ⚠ NOTHING HERE RE-SCORES ANYTHING. Points, ranks and duel results arrive as the database stored
// them; this file only counts and picks what to show, so the website and the app can share the rules.
//
// ⚠ THIS FILE IS CANONICAL. `mobile/lib/leagueForm.ts` is a copy of everything below the banner, held to
// it by `lib/league/__tests__/formTabMirror.guard.test.ts`. Change this one, then copy it across.
// =============================================================

/** `pending`: the pick is in and the match has no score yet. `no_pick`: nothing was filed. Neither is a miss. */
export type PickResult = 'exact' | 'winner_gd' | 'winner' | 'miss' | 'no_pick' | 'pending'
export type PickSide = 'home' | 'draw' | 'away'
/** `live`: the week is still being played, so both scores can move. */
export type DuelResult = 'won' | 'tied' | 'lost' | 'bye' | 'live'

export type FormSquare = { fixture: number; result: PickResult; side: PickSide | null }

export type FormDuel = { result: DuelResult; opponent: string | null; yours: number; theirs: number | null }

export type FormWeek = {
  matchweek: number
  /** Still being played: its numbers can move, so it is marked and wins no trophies. */
  live: boolean
  points: number
  /** The pool's middle score that week. */
  poolPoints: number
  /** Where that week's points alone placed you, ties sharing. Null for a week you sat out, or a pool of one. */
  finish: number | null
  /** Where you stood in the pool once the week settled. Null while it is in play. */
  rank: number | null
  duel: FormDuel | null
  squares: FormSquare[]
}

export type FormCrowd = { agreed: number; agreedRight: number; against: number; againstRight: number }

export type LeagueForm = {
  mode: 'pickem' | 'showdown'
  depth: 'results' | 'scores'
  /** How many are playing in the pool. */
  field: number
  rank: number | null
  /** Weeks this entry can play: from its first to the season's last. */
  totalWeeks: number
  season: { total: number; picks: number; duels: number }
  /** Oldest first. */
  weeks: FormWeek[]
  /** Null in a pool of fewer than four. */
  crowd: FormCrowd | null
}

/**
 * One match of an opened week. Its pool split is only ever sent once the week has locked. Club names
 * arrive short ("Man City"), the same words on the website and in the app.
 */
export type FormFixture = {
  fixture: number
  home: { name: string; crestUrl: string | null }
  away: { name: string; crestUrl: string | null }
  homeScore: number | null
  awayScore: number | null
  result: PickResult
  points: number
  pick: { side: PickSide; score: string | null } | null
  pool: Record<PickSide, number>
}

export const isRight = (r: PickResult): boolean => r === 'exact' || r === 'winner_gd' || r === 'winner'

export type SideFilter = 'all' | PickSide

/** Picks made and picks right, for one side or all of them. No pick, or no score yet, is neither. */
export function tally(weeks: FormWeek[], side: SideFilter = 'all'): { made: number; right: number; exact: number } {
  let made = 0
  let right = 0
  let exact = 0
  for (const w of weeks) {
    for (const s of w.squares) {
      if (s.result === 'no_pick' || s.result === 'pending') continue
      if (side !== 'all' && s.side !== side) continue
      made += 1
      if (isRight(s.result)) right += 1
      if (s.result === 'exact') exact += 1
    }
  }
  return { made, right, exact }
}

/** A whole percentage, or null when there is nothing to divide by. */
export function pct(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null
}

/** Which league games have a Form tab. A league pool with no game stored (`null`) does not. */
export const hasLeagueForm = (mode: string | null | undefined): boolean => mode === 'pickem' || mode === 'showdown'

/**
 * A fingerprint of everything on the pool page that can move somebody's form: every total and place, and
 * every score in play or finished. When it changes, the Form tab reads again.
 */
export function formMoved(
  entries: Iterable<{ scored_total_points?: number | null; current_rank?: number | null }>,
  matches: Iterable<{ status?: string | null; home_score_ft?: number | null; away_score_ft?: number | null }>,
): string {
  const parts: string[] = []
  for (const e of entries) parts.push(`${e.scored_total_points ?? ''}.${e.current_rank ?? ''}`)
  parts.push('/')
  let done = 0
  for (const m of matches) {
    if (m.status === 'completed') done += 1
    else if (m.status === 'live') parts.push(`${m.home_score_ft ?? ''}-${m.away_score_ft ?? ''}`)
  }
  parts.push(String(done))
  return parts.join(',')
}
