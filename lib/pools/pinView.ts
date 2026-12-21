// =============================================================
// What a card shows of a member's pin (pool order step 4, 2026-12-20)
// =============================================================
// Pure, so a test can hold the rules (lib/pools/__tests__/pinView.test.ts). usePoolPins applies it.
// - "Pin to top" / "Unpin" on an open pool, offered when the member has two or more open pools.
//   A pinned pool can always be unpinned.
// - A pinned pool that finishes drops to the finished group; its pin is kept, and does nothing — so
//   a finished card shows no pin and no menu.
// =============================================================

import type { PoolOrderFacts } from './poolOrder'

export type PinView = {
  /** The pin mark shows: pinned, and not finished. */
  pinned: boolean
  /** The menu is offered on this card. */
  canPin: boolean
}

type PinFacts = Pick<PoolOrderFacts, 'status' | 'pinnedAt'>

const finished = (p: PinFacts) => p.status === 'completed'

/** The member's open pools — the ones a pin can move. */
export function openPoolCount(pools: PinFacts[]): number {
  return pools.filter((p) => !finished(p)).length
}

export function pinView(pool: PinFacts, openCount: number): PinView {
  const pinned = !finished(pool) && !!pool.pinnedAt
  return { pinned, canPin: !finished(pool) && (openCount >= 2 || pinned) }
}
