// =============================================================
// THE TROPHY ROOM'S RULES — the website's copy of the app's
// =============================================================
// Profile hub step 4 (drafts/2026-12-19_profile_web_hub_plan.md). The app's Trophy Room
// (mobile/app/profile/trophies.tsx) is two shelves built from `tallyBadges`, `badgeSource`,
// `formatBadgeName` and `podiumFinishes` in mobile/lib/profileHub.ts. The app cannot import lib/,
// so the website keeps this copy and lib/profile/__tests__/trophies.parity.test.ts runs both over
// the same rows and fails if they ever disagree. The reasoning is the app's, carried over.
//
// PURE — no React, no Supabase.
// =============================================================

/**
 * Badges that describe a CURRENT state rather than an achievement — `top_dog` is held while you
 * lead and handed on when you don't. Counting its unlocks would put a trophy on the shelf for
 * every afternoon somebody was top.
 */
export const TRANSIENT_BADGES = new Set(['top_dog'])

export type BadgeUnlockRow = {
  badgeId: string
  poolId: string
  poolName: string | null
  /** ISO timestamp. Null only in hand-built test rows. */
  unlockedAt?: string | null
  /** The member's entry that earned it. Null when the read could not see the entry. */
  entryName?: string | null
}

export type BadgeTally = {
  id: string
  count: number
  /** Distinct pools it was earned in, in first-seen order. */
  pools: { poolId: string; poolName: string | null }[]
  /** Every unlock, newest first — the tap-a-badge list. */
  unlocks: { poolId: string; poolName: string | null; unlockedAt: string | null; entryName: string | null }[]
}

/** One entry per badge, most-earned first, ties alphabetical. */
export function tallyBadges(rows: BadgeUnlockRow[]): BadgeTally[] {
  const byBadge = new Map<string, BadgeTally>()
  for (const row of rows) {
    if (TRANSIENT_BADGES.has(row.badgeId)) continue
    let tally = byBadge.get(row.badgeId)
    if (!tally) {
      tally = { id: row.badgeId, count: 0, pools: [], unlocks: [] }
      byBadge.set(row.badgeId, tally)
    }
    tally.count += 1
    tally.unlocks.push({
      poolId: row.poolId,
      poolName: row.poolName,
      unlockedAt: row.unlockedAt ?? null,
      entryName: row.entryName ?? null,
    })
    if (!tally.pools.some((p) => p.poolId === row.poolId)) {
      tally.pools.push({ poolId: row.poolId, poolName: row.poolName })
    }
  }
  for (const tally of byBadge.values()) {
    tally.unlocks.sort((a, b) => (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? ''))
  }
  return [...byBadge.values()].sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
}

export function formatBadgeName(id: string): string {
  return id
    .replace(/^bp_/, '')
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

/** Where a badge came from, as one short line: the pool, or "3 pools". */
export function badgeSource(tally: BadgeTally): string {
  if (tally.pools.length === 1) return tally.pools[0].poolName ?? '1 pool'
  return `${tally.pools.length} pools`
}

/** One row of a badge's sheet: a pool the badge was earned in. */
export type EarnedInRow = {
  poolId: string
  poolName: string | null
  /** The newest time it was earned in this pool. */
  unlockedAt: string | null
  /**
   * The member's entries that earned it, named only when two or more did. One entry needs no name;
   * two unnamed would read as the same pool listed twice (Ryan's "The Road To Glory" ×2, 2026-12-22).
   */
  entryNames: string[]
}

/** Where a badge was earned: one row per pool, newest first. */
export function earnedIn(tally: BadgeTally): EarnedInRow[] {
  const rows: EarnedInRow[] = []
  const names = new Map<string, Set<string>>()
  // `unlocks` is newest first, so the first unlock seen for a pool carries its newest date.
  for (const u of tally.unlocks) {
    if (!rows.some((r) => r.poolId === u.poolId)) {
      rows.push({ poolId: u.poolId, poolName: u.poolName, unlockedAt: u.unlockedAt, entryNames: [] })
      names.set(u.poolId, new Set())
    }
    if (u.entryName) names.get(u.poolId)!.add(u.entryName)
  }
  for (const row of rows) {
    const entries = [...names.get(row.poolId)!].sort((a, b) => a.localeCompare(b))
    row.entryNames = entries.length > 1 ? entries : []
  }
  return rows
}

// -------------------------------------------------------------
// Podium finishes
// -------------------------------------------------------------

/** The slice of a pool card the podium needs. */
export type PodiumPoolInput = {
  poolId: string
  poolName: string
  status: string
  leagueMode: string | null
  currentRank: number | null
  totalEntries: number
  memberCount: number
}

export type PodiumFinish = { poolId: string; poolName: string; rank: 1 | 2 | 3; field: number }

export type Podium = {
  first: number
  second: number
  third: number
  /** Best first, then by pool name. */
  finishes: PodiumFinish[]
}

/**
 * 1st, 2nd and 3rd place finishes across FINISHED pools. The rules, each one sayable in a tooltip:
 *   · Only finished pools (`status = 'completed'`). A live rank is not a finish.
 *   · Archived pools don't count — same rule as badges (migration 040).
 *   · ⚠⚠ Last Man Standing never counts. Its stored rank is entry_id order, so a "2nd" would be the
 *     order people joined. Excluded by mode, not by trusting a null.
 *   · You must have finished above at least one other entry. 1st of 1 is not a title, and 3rd of 3
 *     is last, not a podium.
 */
export function podiumFinishes(pools: PodiumPoolInput[], archivedIds: ReadonlySet<string>): Podium {
  const finishes: PodiumFinish[] = []
  for (const p of pools) {
    if (p.status !== 'completed') continue
    if (archivedIds.has(p.poolId)) continue
    if (p.leagueMode === 'last_man_standing') continue
    const rank = p.currentRank
    if (rank !== 1 && rank !== 2 && rank !== 3) continue
    const field = p.totalEntries || p.memberCount
    if (field <= rank) continue
    finishes.push({ poolId: p.poolId, poolName: p.poolName, rank, field })
  }
  finishes.sort((a, b) => a.rank - b.rank || a.poolName.localeCompare(b.poolName))
  return {
    first: finishes.filter((f) => f.rank === 1).length,
    second: finishes.filter((f) => f.rank === 2).length,
    third: finishes.filter((f) => f.rank === 3).length,
    finishes,
  }
}
