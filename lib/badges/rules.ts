// =============================================================
// Which badges are STORED, and which are ANNOUNCED.
// =============================================================
// Pure rules, shared by the badge writer (lib/push/badges.ts) and the one-off
// silent catch-up (scripts/catch-up-full-badge-set.ts), so the catch-up writes
// exactly what the writer would — and imports nothing that can send a push.
// Plan: drafts/2026-12-09_store_the_full_badge_set_plan.md.
// =============================================================

/**
 * The badges to STORE as this entry's current set (`earned_badge_ids`).
 *
 * ⚠ THE FULL SET, SINCE 2026-12-09. This file used to store only `slim` — the
 * ten badges `computeBadgeState` re-derives cheaply, which never includes Dark
 * Horse — so the stored set was not the set anyone is shown: Dark Horse was
 * missing for 2,295 World Cup entries and Legend was left behind for 445 from
 * the old XP formula. `full` is what the XP calculation itself awards
 * (`computePoolEntryAnalytics` → `computeFullXPBreakdown`), the same set the
 * Form tab and the app show.
 *
 * Top Dog stays on the slim rule (current #1 in a pool of two or more): the XP
 * calculation is not given the pool size, so it never awards it, and Top Dog's
 * notifications must not change here. When the XP calculation is unavailable,
 * `full` is null and the slim set is stored, as before.
 * See drafts/2026-12-09_store_the_full_badge_set_plan.md.
 */
export function storedBadgeIds(full: string[] | null, slim: string[]): string[] {
  if (!full) return slim
  const out = [...new Set(full)]
  if (slim.includes('top_dog') && !out.includes('top_dog')) out.push('top_dog')
  return out
}

/**
 * The badges to ANNOUNCE now: in the current set, not in the last snapshot, and
 * never unlocked by this entry before (no `badge_unlocks` row).
 *
 * ⚠ ONCE PER BADGE, EVER. Diffing against the snapshot alone announced a badge
 * again every time it dropped out of the set and came back. And when the stored
 * set became the full set, that diff would have announced Dark Horse to 2,295
 * people months after the World Cup — the catch-up records those badges in
 * `badge_unlocks` first, and this rule keeps them silent.
 * Disclosure gate: "We tell you the first time you unlock a badge."
 */
export function badgesToAnnounce(args: {
  earned: string[]
  previous: string[]
  everUnlocked: ReadonlySet<string>
}): string[] {
  return args.earned.filter((id) => !args.previous.includes(id) && !args.everUnlocked.has(id))
}
