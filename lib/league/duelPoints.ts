/**
 * What a Showdown duel is worth.
 *
 * ⚠ SQL OWNS THESE NUMBERS. `league_score_duels` (migration 238) writes them
 * into `league_duels.points_a/points_b`, and `league_finalize_ranks` adds the
 * sum to `total_points`. Nothing here computes a score: the values are here for
 * the screens that state the rules, and `resultOf` reads who won.
 *
 * `duelPoints.guard.test.ts` reads the migration and fails if these drift.
 *
 * ## Where 500 comes from
 *
 * Both scoring depths cap at 100 a fixture (migration 066: Results pays 100 for
 * the right result, Scores pays 100 for an exact scoreline), so a perfect
 * matchweek is fixtures × 100 whatever the depth. A 20-team league plays 10
 * fixtures a week ⇒ a perfect week is 1,000 ⇒ **a win is half of one**.
 *
 * ⚠ It is a CONSTANT, not a percentage, so in an 18-team league (Bundesliga,
 * Ligue 1 — neither launched) 500 is 55.6% of a perfect week rather than 50%.
 * Symmetry holds inside any one pool, which is the gate that matters. Recorded
 * rather than solved; see migration 121's header.
 */

/** Beat your opponent. Half a perfect matchweek. */
export const DUEL_WIN = 500
/** Level with your opponent. A quarter of a perfect matchweek. */
export const DUEL_TIE = 250
/**
 * No opponent this week — worth exactly a tie.
 *
 * ⚠ Identical to `DUEL_TIE` by design, so it CANNOT be told apart from a tie by
 * looking at the points. Callers separate the two structurally (a bye has no
 * opponent entry at all), never by value. Migration 100 settled the reasoning:
 * no opponent, so no defeat.
 */
export const DUEL_BYE = 250
/** Lose. */
export const DUEL_LOSS = 0
/** Win with Double Stakes. A draw or a loss with it pays nothing. */
export const DUEL_STAKES_WIN = 1000

/** What the engine stored when the duel settled (migration 237). */
export type StoredDuelResult = 'a' | 'b' | 'draw' | 'none'

export type DuelResult = 'won' | 'tied' | 'lost'

/**
 * What a stored result means for one side of the duel.
 *
 * `none` is a week with nobody to beat: no opponent, or one who had left.
 * Callers treat it exactly as a bye. Null is a duel that has not settled.
 *
 * ⚠ NEVER WORK THIS OUT FROM THE POINTS. A bye pays what a draw pays, and with
 * Double Stakes a draw can pay 0, so the number no longer says who won.
 */
export function resultOf(
  stored: StoredDuelResult | null | undefined,
  side: 'a' | 'b',
): DuelResult | 'none' | null {
  if (!stored) return null
  if (stored === 'none') return 'none'
  if (stored === 'draw') return 'tied'
  return stored === side ? 'won' : 'lost'
}
