// The website's pool cards, from the read its pages already make (design review Decision 22).
//
// Server-only in practice: it maps `readPoolCards` output through `toAppPoolCard` — the exact card
// the app is sent — and then to what the website draws. Kept apart from lib/pools/webCard.ts so a
// client component importing that file's types never pulls the card read in.

import { toAppPoolCard, type AppPoolRow } from './appCards'
import type { PoolCardFields } from './cardRead'
import { toWebPoolCard, type WebPoolCard } from './webCard'

/**
 * One website card per card read, in order. `readPoolCards` returns one card per membership, in
 * the order it was given them, so `entriesByIndex[i]` belongs to `cards[i]` — as in
 * `readAppPoolCards`. Unread counts are drawn by the page itself (live), so they aren't here.
 */
export function toWebPoolCards(
  cards: ReadonlyArray<AppPoolRow & PoolCardFields>,
  entriesByIndex: ReadonlyArray<ReadonlyArray<unknown> | null | undefined>,
): WebPoolCard[] {
  return cards.map((card, i) =>
    toWebPoolCard(toAppPoolCard(card, { entryCount: (entriesByIndex[i] ?? []).length, unreadBanterCount: 0 })),
  )
}
