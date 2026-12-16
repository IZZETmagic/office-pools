import { seasonTotalPoints } from '@/lib/scoring/readSource'
import type { MemberData } from '../types'

/**
 * The points Banter prints beside each entry: the SAME total the leaderboard prints.
 *
 * ⚠ IN SHOWDOWN THAT IS PICKS + DUELS. `scored_total_points` is the picking half only; the
 * engine ranks on `(total_points + duel_points)`, and the leaderboard, ladder and cards all
 * print `seasonTotalPoints()`. Banter printed the picking half beside the stored rank, so the
 * "Drop Standings" post said "#1 leads with 4,900 pts" while the leaderboard said 7,900, and the
 * sidebar read out of order further down (second full review, R2-03). Every other mode has
 * `duel_points` 0 or null, so nothing changes there.
 *
 * `scored_total_points` can be null (an entry the scoring read has no row for yet); its parts
 * are the fallback, as before.
 */
export function buildBanterScoreMap(members: MemberData[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const member of members) {
    for (const entry of member.entries ?? []) {
      const picks =
        entry.scored_total_points ??
        (entry.match_points ?? 0) + (entry.bonus_points ?? 0) + (entry.point_adjustment ?? 0)
      map.set(entry.entry_id, seasonTotalPoints({ scored_total_points: picks, duel_points: entry.duel_points }))
    }
  }
  return map
}
