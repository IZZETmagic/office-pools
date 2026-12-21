// =============================================================
// What a card shows of a member's pin (pool order step 5, 2026-12-20)
// =============================================================
// ⚠ A COPY of the website's lib/pools/pinView.ts, import-free like mobile/lib/poolOrder.ts, and held
// to it by lib/pools/__tests__/pinView.test.ts: the two must answer alike.
// - "Pin to top" / "Unpin" on an open pool, offered when the member has two or more open pools.
//   A pinned pool can always be unpinned.
// - A pinned pool that finishes drops to the finished group; its pin is kept, and does nothing — so
//   a finished card shows no pin and no menu row.
// =============================================================

export type PinView = {
  /** The pin mark shows: pinned, and not finished. */
  pinned: boolean
  /** "Pin to top" / "Unpin" is offered on this card. */
  canPin: boolean
}

type PinFacts = { status: string; pinnedAt: string | null }

const finished = (p: PinFacts) => p.status === 'completed'

/** The member's open pools — the ones a pin can move. */
export function openPoolCount(pools: PinFacts[]): number {
  return pools.filter((p) => !finished(p)).length
}

export function pinView(pool: PinFacts, openCount: number): PinView {
  const pinned = !finished(pool) && !!pool.pinnedAt
  return { pinned, canPin: !finished(pool) && (openCount >= 2 || pinned) }
}
