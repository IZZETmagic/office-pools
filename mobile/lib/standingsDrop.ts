import type { LeaderboardEntryCore } from './api';

/**
 * The top five a Banter "Share standings" post carries — with the LEADERBOARD's points.
 *
 * ⚠ IN SHOWDOWN THAT IS PICKS + DUELS. `/leaderboard`'s `total_points` is the picking half only;
 * the engine ranks on `(total_points + duel_points)`. Both share buttons (the Banter screen and
 * the Banter sheet) posted `total_points`, so "#1 leads with 4,900 pts" sat beside a leaderboard
 * 7,900 (second full review, R2-03 — the website half was the same bug). Every other mode sends
 * `duel_points` 0 or not at all, and an older API without the field gives 0, so nothing else
 * changes and the order of deploys cannot break it.
 *
 * Rank is the response's order (the engine's rank), as before.
 */
export type StandingsEntry = { rank: number; user_id: string; name: string; points: number };

export function standingsTop5(entries: LeaderboardEntryCore[]): StandingsEntry[] {
  return entries.slice(0, 5).map((e, i) => ({
    rank: i + 1,
    user_id: e.user_id,
    name: e.full_name || e.username || e.entry_name,
    points: e.total_points + (e.duel_points ?? 0),
  }));
}
