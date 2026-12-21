// =============================================================
// THE ORDER A MEMBER'S POOLS COME IN — Home and the Pools tab
// =============================================================
// ⚠ A COPY of the website's `lib/pools/poolOrder.ts` — the app is a separate npm project and cannot
// import it. `lib/pools/__tests__/poolOrderMirror.guard.test.ts` (web) runs the same pools through
// both, so keep this file free of imports: the test loads it as it is. The reasoning lives there.
//
// Ryan, 2026-12-20: one order for Home and Pools, website and app —
//   1. pinned pools (step 3; nobody can pin yet), in the same order among themselves;
//   2. pools wanting picks NOW (owed AND asked), half done first, then the soonest lock;
//   3. the other open pools, next to lock first; then upcoming, then closed;
//   4. finished pools last, newest joined first.
// No automatic place for designed pools, and unread Banter no longer moves a card.
// The facts come from `orderFactsOfSummary` (lib/poolSummary.ts).
// =============================================================

/** The Pools tab's sort choices: Smart, Joined, Name, Points. */
export type PoolSort = 'smart' | 'newest' | 'name' | 'points';

/** Everything the order reads. */
export type PoolOrderFacts = {
  name: string;
  status: string;
  joinedAt: string;
  totalPoints: number;
  /** Picks are wanted now: owed AND asked (`isAskingForPicks`). */
  askingForPicks: boolean;
  /** Some of the current picks are in. */
  picksStarted: boolean;
  /** When the current picks lock; null when nothing locks. */
  nextLock: string | null;
  /** When this member pinned the pool (`pool_pins`, migration 221); null for a pool not pinned. */
  pinnedAt: string | null;
};

const STATUS_RANK: Record<string, number> = { open: 0, active: 0, upcoming: 1, closed: 2 };

function isFinished(p: PoolOrderFacts): boolean {
  return p.status === 'completed';
}

function time(iso: string | null): number {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? NaN : t;
}

/** A lock still ahead; a past or missing one counts as none. */
function upcomingLock(p: PoolOrderFacts, now: number): number {
  const t = time(p.nextLock);
  return Number.isNaN(t) || t < now ? Infinity : t;
}

function byName(a: PoolOrderFacts, b: PoolOrderFacts): number {
  return a.name.localeCompare(b.name);
}

function byJoinedNewest(a: PoolOrderFacts, b: PoolOrderFacts): number {
  return (time(b.joinedAt) || 0) - (time(a.joinedAt) || 0);
}

/** The comparator for `sort`, as of `now`. Finished always last; pinned (not finished) always first. */
export function comparePools(sort: PoolSort = 'smart', now: number = Date.now()) {
  return (a: PoolOrderFacts, b: PoolOrderFacts): number => {
    const aDone = isFinished(a);
    const bDone = isFinished(b);
    if (aDone !== bDone) return aDone ? 1 : -1;

    if (!aDone) {
      const aPin = a.pinnedAt !== null;
      const bPin = b.pinnedAt !== null;
      if (aPin !== bPin) return aPin ? -1 : 1;
    }

    if (sort === 'newest') return byJoinedNewest(a, b) || byName(a, b);
    if (sort === 'name') return byName(a, b);
    if (sort === 'points') return b.totalPoints - a.totalPoints || byName(a, b);

    // Smart.
    if (aDone) return byJoinedNewest(a, b) || byName(a, b);

    const rank = (STATUS_RANK[a.status] ?? 0) - (STATUS_RANK[b.status] ?? 0);
    if (rank !== 0) return rank;

    if (a.askingForPicks !== b.askingForPicks) return a.askingForPicks ? -1 : 1;
    if (a.askingForPicks && a.picksStarted !== b.picksStarted) return a.picksStarted ? -1 : 1;

    const lock = upcomingLock(a, now) - upcomingLock(b, now);
    if (lock !== 0 && !Number.isNaN(lock)) return lock;

    return byName(a, b);
  };
}
