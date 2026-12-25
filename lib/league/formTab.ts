// =============================================================
// THE LEAGUE FORM TAB — its shape, and the sums the screen does on it
// =============================================================
// Pick'em and Showdown only. Plan: drafts/2026-12-25_league_form_tab_plan.md. One entry's season: a row
// per matchweek with a square per fixture, where it left them in the pool, and (Showdown) the duel.
//
// ⚠ NOTHING HERE RE-SCORES ANYTHING. Points, ranks and duel results arrive as the database stored
// them; this file only counts and picks what to show, so the website and the app can share the rules.
// =============================================================

export type PickResult = 'exact' | 'winner_gd' | 'winner' | 'miss' | 'no_pick'
export type PickSide = 'home' | 'draw' | 'away'
export type DuelResult = 'won' | 'tied' | 'lost' | 'bye'

export type FormSquare = { fixture: number; result: PickResult; side: PickSide | null }

export type FormDuel = { result: DuelResult; opponent: string | null; yours: number; theirs: number | null }

export type FormWeek = {
  matchweek: number
  /** Still being played: its numbers can move, so it is marked and wins no trophies. */
  live: boolean
  points: number
  /** The pool's middle score that week. */
  poolPoints: number
  /** Where that week's points alone placed you. */
  finish: number | null
  /** Where you stood in the pool once the week settled. */
  rank: number | null
  duel: FormDuel | null
  squares: FormSquare[]
}

export type FormCrowd = { agreed: number; agreedRight: number; against: number; againstRight: number }

export type LeagueForm = {
  mode: 'pickem' | 'showdown'
  depth: 'results' | 'scores'
  field: number
  rank: number | null
  totalWeeks: number
  season: { total: number; picks: number; duels: number }
  /** Oldest first. */
  weeks: FormWeek[]
  crowd: FormCrowd | null
}

/** One match of an opened week. Its pool split is only ever sent once the week has locked. */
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

/** Picks made and picks right, for one side or all of them. A match with no pick is neither. */
export function tally(weeks: FormWeek[], side: SideFilter = 'all'): { made: number; right: number; exact: number } {
  let made = 0
  let right = 0
  let exact = 0
  for (const w of weeks) {
    for (const s of w.squares) {
      if (s.result === 'no_pick') continue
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
