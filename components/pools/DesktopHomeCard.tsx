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
// =============================================================

import Link from 'next/link'
import { CompetitionRail } from '@/components/competitions/CompetitionRail'
import { getCompetitionColor } from '@/lib/design/competitionColor'
import type { WebPoolCard } from '@/lib/pools/webCard'
import { CardChips, CardStatusLine } from './cardParts'
import { HomeCardBrandBanner, HomeCardFooter, HomeCardRank, HomeCardTitle } from './HomePoolCard'

export function DesktopHomeCard({
  card,
  unreadCount = 0,
  index = 0,
}: {
  card: WebPoolCard
  /** Unread Banter messages — the red count beside the name, as in the app. */
  unreadCount?: number
  /** Staggers the fade-up, as on the Pools page. */
  index?: number
}) {
  const accent = card.brand ? card.brand.color : getCompetitionColor(card.externalLeagueId)
  return (
    <Link
      href={`/pools/${card.poolId}`}
      className="flex h-full min-h-[196px] overflow-hidden rounded-card bg-surface shadow-card dark:shadow-none dark:border dark:border-border-subtle hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] transition-all [transition-duration:var(--motion-base)] animate-fade-up"
      style={{
        animationDelay: `${index * 0.06}s`,
        // A branded pool's card takes a wash of its colour, as in the app.
        ...(card.brand ? { backgroundColor: `${card.brand.color}0D` } : {}),
      }}
    >
      {/* A branded pool shows its banner instead of the rail — one identity per card. */}
      {!card.brand && <CompetitionRail externalLeagueId={card.externalLeagueId} size="default" />}

      <div className="flex flex-1 min-w-0 flex-col">
        {card.brand && <HomeCardBrandBanner brand={card.brand} />}

        <div className="flex flex-1 flex-col gap-2 p-3">
          <HomeCardTitle name={card.poolName} unreadCount={unreadCount} />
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
