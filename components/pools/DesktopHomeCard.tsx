'use client'

// =============================================================
// The website's Home card from tablet width up
// =============================================================
// Ryan, 2026-12-16: "I think I want to create a pool card specifically for the web home version…
// the current pool card types would not work on the desktop web home tab version." He chose the
// app's Home card, "just a little wider to fit three pools to a row" (2026-12-17; canvas
// https://claude.ai/artifact/JsYL83YMrmntY3gakYj6XA, plan drafts/2026-12-17_desktop_home_card_plan.md).
// Decision 22 amended a second time: phones keep the sideways Home row (HomePoolCard), tablets
// and desktops get this card in a grid, and the Pools page keeps the Pools-tab card (AppPoolCard).
//
// ⚠ BUILT FROM THE OTHER TWO CARDS' PIECES, NOT A THIRD COPY. The rank, the faces and the ring
// are HomePoolCard's own (its exported pieces); the chips row and the status line are the Pools
// card's (./cardParts.tsx). Only the frame is new: the full-size competition rail (a desktop card
// can afford it — see CompetitionRail's SIZES), a fluid width, and the Pools card's hover.
// It reads nothing the other cards don't: every value comes from `WebPoolCard`.
//
// A pool with its own design gets card "A · Full colour" (Ryan, 2026-12-20), built from the same
// pieces with `brand` passed, so each draws itself in the design's words (white, or dark on a light design).
// =============================================================

import Link from 'next/link'
import { CompetitionRail } from '@/components/competitions/CompetitionRail'
import { getCompetitionColor } from '@/lib/design/competitionColor'
import { designGradient, designLook } from '@/lib/pools/design'
import type { WebPoolCard } from '@/lib/pools/webCard'
import { CardChips, CardStatusLine, lookScope } from './cardParts'
import { HomeCardFooter, HomeCardRank, HomeCardTitle } from './HomePoolCard'

export function DesktopHomeCard({
  card,
  unreadCount = 0,
  index = 0,
  pinned = false,
  menuSpace = false,
}: {
  card: WebPoolCard
  /** Unread Banter messages — the red count beside the name, as in the app. */
  unreadCount?: number
  /** Staggers the fade-up, as on the Pools page. */
  index?: number
  /** The member pinned this pool: the pin at the card's top right (pool order, 2026-12-20). */
  pinned?: boolean
  /** Leave room at the right for the ⋯ that shows on hover (PinnableCard). */
  menuSpace?: boolean
}) {
  const frame =
    'flex h-full min-h-[196px] overflow-hidden rounded-card shadow-card hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] transition-all [transition-duration:var(--motion-base)] animate-fade-up'
  const brand = card.brand
  if (brand) {
    return (
      <Link
        href={`/pools/${card.poolId}`}
        className={`${lookScope(designLook(brand.color, brand.accent))} ${frame} flex-col gap-2 p-3`}
        style={{ animationDelay: `${index * 0.06}s`, background: designGradient(brand.color, brand.accent) }}
      >
        <HomeCardTitle name={card.poolName} unreadCount={unreadCount} brand={brand} league={card.externalLeagueId} pinned={pinned} menuSpace={menuSpace} />
        <CardChips card={card} onBrand />
        <HomeCardRank home={card.home} brand={brand} />
        <div className="flex-1" />
        <HomeCardFooter card={card} accent={designLook(brand.color, brand.accent).mark} brand={brand} />
        <div className="flex items-center gap-1">
          <CardStatusLine card={card} onBrand />
        </div>
      </Link>
    )
  }

  const accent = getCompetitionColor(card.externalLeagueId)
  return (
    <Link
      href={`/pools/${card.poolId}`}
      className={`${frame} bg-surface dark:shadow-none dark:border dark:border-border-subtle`}
      style={{ animationDelay: `${index * 0.06}s` }}
    >
      <CompetitionRail externalLeagueId={card.externalLeagueId} size="default" />

      <div className="flex flex-1 min-w-0 flex-col">
        <div className="flex flex-1 flex-col gap-2 p-3">
          <HomeCardTitle name={card.poolName} unreadCount={unreadCount} pinned={pinned} menuSpace={menuSpace} />
          <CardChips card={card} />
          <HomeCardRank home={card.home} />
          <div className="flex-1" />
          <HomeCardFooter card={card} accent={accent} />
          <div className="flex items-center gap-1">
            <CardStatusLine card={card} />
          </div>
        </div>
      </div>
    </Link>
  )
}
