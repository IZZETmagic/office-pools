/**
 * When a leaderboard may crown anyone — one rule for every board in the app.
 *
 * ⚠ RANKING PEOPLE BY NOTHING IS THE BUG THIS EXISTS TO PREVENT. Before anyone
 * has scored, every entry is on 0 and the server's order is just the last rung
 * of its tiebreak. A podium built on that hands out gold, silver and bronze at
 * random, and numbers everyone else #4, #5… for nothing — from the moment a
 * pool reaches three people. In a league that lasts from pool creation until
 * the first matchweek is scored. That is exactly the "bad feelings" the product
 * sets out not to create.
 *
 * The website refuses it (`app/pools/[pool_id]/LeaderboardTab.tsx`,
 * `anyoneHasScored`). The app's World Cup board refused it too, inline; the
 * league Pick'em and Table boards did not (design review 2026-12-13, S-02).
 * Every board now reads it from here so the three cannot drift apart again.
 */

type Scored = { total_points: number | null | undefined };

/** Has anybody on this board got a non-zero total yet? */
export function anyoneHasScored(entries: readonly Scored[]): boolean {
  return entries.some((e) => (e.total_points ?? 0) !== 0);
}

/** A podium needs three people AND something to rank them by. */
export function showsPodium(entries: readonly Scored[]): boolean {
  return entries.length >= 3 && anyoneHasScored(entries);
}
