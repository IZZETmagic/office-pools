// =============================================================
// THE ORDER A MEMBER'S POOLS COME IN — Home and Pools, website and app
// =============================================================
// Ryan, 2026-12-20 (drafts/2026-12-20_pool_order_and_pins_plan.md, step 1): one rule for the four
// lists. They had four — the website's Home and Pools page, the app's Home and Pools tab — so the same
// person saw their pools in different orders on the app and the phone website.
//
//   1. Pinned pools (step 3; nobody can pin yet), among themselves in the same order as the rest.
//   2. Pools wanting picks NOW (`isAskingForPicks`: owed AND asked — owed is not asked): half done
//      before untouched, then the soonest lock.
//   3. The other open pools, next to lock first; then upcoming, then closed.
//   4. Finished pools last (Home already hides them), newest joined first.
//
// Gone on purpose: designed pools first (a rule from when design was paid — Customize Design is free
// now, and it put a FINISHED designed pool above every open one), and unread Banter moving cards (the
// badge already says someone wrote; a card that jumps while you look at the list is worse).
//
// Disclosure gate: "Pools that need your picks come first, then the next to lock; you can pin any
// pool to the top." Nothing hidden.
//
// ⚠ MIRRORED in mobile/lib/poolOrder.ts — the app cannot import lib/. `poolOrderMirror.guard.test.ts`
// runs the same pools through both. `comparePools` below the line must stay identical in behaviour.
// =============================================================

import type { AppPoolCard } from './appCards'
import { isAskingForPicks, poolNeedsPredictions } from './picksStatus'

/** The Pools screens' sort choices — the app's sheet's: Smart, Joined, Name, Points. */
export type PoolSort = 'smart' | 'newest' | 'name' | 'points'

/** Everything the order reads, and nothing else — so both platforms can build it and a test can too. */
export type PoolOrderFacts = {
  name: string
  status: string
  joinedAt: string
  totalPoints: number
  /** Picks are wanted now: owed AND asked (`isAskingForPicks`). A league pool owing next week's picks
   *  while this week is still being played is not asked yet. */
  askingForPicks: boolean
  /** Some of the current picks are in. */
  picksStarted: boolean
  /** When the current picks lock; a league pool's is the open matchweek's. Null when nothing locks. */
  nextLock: string | null
  /** When this member pinned the pool (`pool_pins`, migration 221); null for a pool not pinned. */
  pinnedAt: string | null
}

/** A card's order facts, from the app card the website already builds — the same inputs the card's
 *  own foot reads (`cardStatus`), so a card saying "Predictions needed" is one this order lifts. */
export function orderFactsOf(card: AppPoolCard): PoolOrderFacts {
  const needsPredictions = poolNeedsPredictions({
    entryCount: card.entryCount,
    predictionMode: card.predictionMode,
    leagueHasSubmitted: card.leagueHasSubmitted,
    progressiveUnsubmitted: card.openRoundUnsubmitted,
    entryHasSubmitted: card.bestEntrySubmitted,
  })
  return {
    name: card.poolName,
    status: card.status,
    joinedAt: card.joinedAt,
    totalPoints: card.totalPoints,
    askingForPicks: isAskingForPicks({ needsPredictions, picksDue: card.picksDue }),
    picksStarted: card.predictionsCompleted > 0,
    nextLock: card.predictionDeadline,
    pinnedAt: card.pinnedAt ?? null,
  }
}

// ---------------------------------------------------------------------------------------------
// The rule. ⚠ The app's copy (mobile/lib/poolOrder.ts) must answer exactly as this does.
// ---------------------------------------------------------------------------------------------

/** Open first, then upcoming, then closed; anything else with them. Finished is handled apart. */
const STATUS_RANK: Record<string, number> = { open: 0, active: 0, upcoming: 1, closed: 2 }

/** `isPoolFinished` without a phase: the lists have no tournament phase to hand. */
function isFinished(p: PoolOrderFacts): boolean {
  return p.status === 'completed'
}

function time(iso: string | null): number {
  const t = iso ? Date.parse(iso) : NaN
  return Number.isNaN(t) ? NaN : t
}

/** A lock still ahead; a past or missing one counts as none (it can't make anything urgent). */
function upcomingLock(p: PoolOrderFacts, now: number): number {
  const t = time(p.nextLock)
  return Number.isNaN(t) || t < now ? Infinity : t
}

function byName(a: PoolOrderFacts, b: PoolOrderFacts): number {
  return a.name.localeCompare(b.name)
}

function byJoinedNewest(a: PoolOrderFacts, b: PoolOrderFacts): number {
  return (time(b.joinedAt) || 0) - (time(a.joinedAt) || 0)
}

/**
 * The comparator for `sort`, as of `now` (passed so a test can pin it). Finished pools always go last;
 * pinned ones (not finished) always first; between them, the sort.
 */
export function comparePools(sort: PoolSort = 'smart', now: number = Date.now()) {
  return (a: PoolOrderFacts, b: PoolOrderFacts): number => {
    const aDone = isFinished(a)
    const bDone = isFinished(b)
    if (aDone !== bDone) return aDone ? 1 : -1

    if (!aDone) {
      const aPin = a.pinnedAt !== null
      const bPin = b.pinnedAt !== null
      if (aPin !== bPin) return aPin ? -1 : 1
    }

    if (sort === 'newest') return byJoinedNewest(a, b) || byName(a, b)
    if (sort === 'name') return byName(a, b)
    if (sort === 'points') return b.totalPoints - a.totalPoints || byName(a, b)

    // Smart.
    if (aDone) return byJoinedNewest(a, b) || byName(a, b)

    const rank = (STATUS_RANK[a.status] ?? 0) - (STATUS_RANK[b.status] ?? 0)
    if (rank !== 0) return rank

    if (a.askingForPicks !== b.askingForPicks) return a.askingForPicks ? -1 : 1
    // Half done before untouched: the half-done one is the one you lose by forgetting.
    if (a.askingForPicks && a.picksStarted !== b.picksStarted) return a.picksStarted ? -1 : 1

    const lock = upcomingLock(a, now) - upcomingLock(b, now)
    if (lock !== 0 && !Number.isNaN(lock)) return lock

    return byName(a, b)
  }
}
