// =============================================================
// THE WEBSITE'S POOL CARD — the app's Pools-tab card, ready to draw
// =============================================================
// Design review Decision 22 (Ryan, 2026-12-14: "Match exactly"): one card on the website, on Home
// and the Pools page, and it is the app's Pools-tab card (mobile/components/pools/PoolListItem.tsx).
// Amended since: Home draws the app's Home card (`home` below) — HomePoolCard on phones,
// DesktopHomeCard from tablet up — and the Pools page keeps the Pools-tab card.
//
// Built on the SERVER from the app card itself (`toAppPoolCard`, the shape /api/me/pool-cards
// sends the phone), through the shared rules (appCardBlocks, picksStatus). Every string the card
// prints is decided here, so the browser only draws — and a number formatted on the server can't
// come out differently in a browser set to another locale.
//
// PURE — tested in __tests__/webCard.test.ts.
// =============================================================

import { homeCardView, type HomeCardView } from './homeCard'
import type { AppPoolCard } from './appCards'
import { poolCardBlocks } from './appCardBlocks'
import { cardStatus, type CardStatus } from './picksStatus'
import { isPoolFinished, poolStatusDisplay } from '@/lib/poolStatus'
import { resolveDesign } from './design'
import { orderFactsOf, type PoolOrderFacts } from './poolOrder'

/** One part of the stat strip: a value with a caption under it, five dots, or the picks ring. */
export type WebCardCell =
  | { kind: 'value'; value: string; caption: string; muted: boolean; icon?: 'trophy' }
  /** Last Man Standing: the club you are backing, as its crest (its name when the feed has no crest). */
  | { kind: 'club'; name: string; crest: string | null; caption: string }
  /** Last Man Standing, in the round with no club yet: an amber empty ring. */
  | { kind: 'pick'; caption: string }
  | { kind: 'dots'; caption: string; palette: 'form' | 'duel'; dots: string[] }
  | { kind: 'ring'; caption: string }

export type WebPoolCard = {
  poolId: string
  poolName: string
  externalLeagueId: number | null
  predictionMode: string
  leagueMode: string | null
  isAdmin: boolean
  memberCount: number
  /** A branded pool shows its banner instead of the competition band — the app's rule. */
  brand: { name: string; color: string; accent: string | null; logoUrl: string | null; emoji: string | null } | null
  /** The finished pool's label ("Completed"), or null while it is still being played. */
  finishedLabel: string | null
  cells: WebCardCell[]
  status: CardStatus
  ring: { completed: number; total: number; singleDecision: boolean }
  /** What the app's HOME card shows — the phone Home row (lib/pools/homeCard.ts). */
  home: HomeCardView
  /** What the lists sort by (lib/pools/poolOrder.ts) — the same facts the app sorts by. */
  order: PoolOrderFacts
}

export function toWebPoolCard(card: AppPoolCard): WebPoolCard {
  const design = resolveDesign({
    brand_name: card.brandName,
    brand_color: card.brandColor,
    brand_accent: card.brandAccent,
    brand_logo_url: card.brandLogoUrl,
    brand_emoji: card.brandEmoji,
  }, card.externalLeagueId)
  const finished = isPoolFinished({ status: card.status })
  return {
    poolId: card.poolId,
    poolName: card.poolName,
    externalLeagueId: card.externalLeagueId,
    predictionMode: card.predictionMode ?? '',
    leagueMode: card.leagueMode,
    isAdmin: card.role === 'admin',
    memberCount: card.memberCount,
    // The one rule (lib/pools/design.ts): any part saved makes a design; what isn't set falls back.
    brand: design,
    finishedLabel: finished ? poolStatusDisplay({ status: card.status }).label : null,
    cells: poolCardBlocks(card).map((b): WebCardCell => {
      if (b.kind === 'rank') {
        return b.show
          ? { kind: 'value', value: `#${b.rank}`, caption: `of ${b.totalEntries.toLocaleString('en-US')}`, muted: false }
          : { kind: 'value', value: '—', caption: 'Rank', muted: true }
      }
      if (b.kind === 'stat') return { kind: 'value', value: b.value, caption: b.sub ?? b.label, muted: !!b.muted, ...(b.icon ? { icon: b.icon } : {}) }
      if (b.kind === 'club') return { kind: 'club', name: b.name, crest: b.crest, caption: b.label }
      if (b.kind === 'pick') return { kind: 'pick', caption: b.label }
      if (b.kind === 'dots') return { kind: 'dots', caption: b.label, palette: b.palette, dots: b.dots }
      return { kind: 'ring', caption: b.label }
    }),
    status: cardStatus(card),
    ring: { completed: card.predictionsCompleted, total: card.predictionsTotal, singleDecision: card.isSingleDecision },
    home: homeCardView(card),
    order: orderFactsOf(card),
  }
}
