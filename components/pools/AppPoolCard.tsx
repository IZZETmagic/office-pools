// =============================================================
// THE POOL CARD — the app's Pools-tab card, on the website
// =============================================================
// Design review Decision 22 (Ryan, 2026-12-14): the website's card matches the app's Pools-tab card
// exactly (mobile/components/pools/PoolListItem.tsx). It is the Pools page's card. Home has its own
// since 2026-12-16/17 (Decision 22 amended): HomePoolCard on phones, DesktopHomeCard from tablet up.
// The chips row and status line live in ./cardParts.tsx, shared with DesktopHomeCard.
// Ryan confirmed what the old website card lost: the lock time, the action button, the labels
// above the numbers, the Showdown "You vs opponent" band, the face stack (now the member count) and
// the admin invite nudge.
//
// Draws a `WebPoolCard` (lib/pools/webCard.ts), which the page builds on the server from the app's
// own card data through the shared rules — so this file decides nothing about what a game shows,
// only how it's laid out. Spacing, radii and type sizes are the app card's, in the app's tokens.
// =============================================================

import Link from 'next/link'
import { Fragment } from 'react'
import { ProgressRing } from '@/components/ui/ProgressRing'
import { CompetitionRail } from '@/components/competitions/CompetitionRail'
import { getCompetitionColor } from '@/lib/design/competitionColor'
import type { WebCardCell, WebPoolCard } from '@/lib/pools/webCard'
import { CardChips, CardStatusLine } from './cardParts'

/** The app's result-dot colours (PoolListItem's FORM_COLOR), so a dot means the same on both. */
const FORM_COLOR: Record<string, string> = {
  // The shared tier colours, which have a darker light-mode shade (v2 step 2): the old fixed
  // hex values were 1.9–2.3:1 on the card's grey strip.
  exact: 'var(--sp-tier-exact)',
  winner_gd: 'var(--sp-tier-winner-gd)',
  winner: 'var(--sp-tier-winner)',
  miss: 'var(--danger-600)',
}
/** Showdown's duel dots — NOT the accuracy tiers. A bye is faint: nothing happened. */
const DUEL_COLOR: Record<string, string> = {
  won: 'var(--sp-duel-won)',
  tied: 'var(--sp-duel-tied)',
  lost: 'var(--danger-600)',
  bye: 'var(--sp-tier-none)',
}

export function AppPoolCard({
  card,
  unreadCount = 0,
  index = 0,
}: {
  card: WebPoolCard
  /** Unread Banter messages — the red count beside the name, as in the app. */
  unreadCount?: number
  /** Staggers the fade-up. */
  index?: number
}) {
  const accent = card.brand ? card.brand.color : getCompetitionColor(card.externalLeagueId)
  return (
    <Link
      href={`/pools/${card.poolId}`}
      className="flex h-full overflow-hidden rounded-card bg-surface shadow-card dark:shadow-none dark:border dark:border-border-subtle hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] transition-all duration-200 animate-fade-up"
      style={{
        animationDelay: `${index * 0.06}s`,
        // A branded pool's card takes a wash of its colour, as in the app.
        ...(card.brand ? { backgroundColor: `${card.brand.color}0D` } : {}),
      }}
    >
      {/* A branded pool shows its banner instead of the band — one identity per card. */}
      {!card.brand && <CompetitionRail externalLeagueId={card.externalLeagueId} size="default" />}

      <div className="flex flex-1 min-w-0 flex-col">
        {card.brand && (
          <div className="flex items-center gap-1 px-3 py-1.5" style={{ backgroundColor: card.brand.color }}>
            {card.brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- the brand's own uploaded logo, 16px
              <img src={card.brand.logoUrl} alt="" className="w-4 h-4 rounded-[3px] object-cover" />
            ) : card.brand.emoji ? (
              <span className="text-xs leading-none" aria-hidden="true">{card.brand.emoji}</span>
            ) : null}
            <span className="text-[11px] font-bold text-white tracking-[0.3px] truncate">{card.brand.name}</span>
          </div>
        )}

        <div className="flex flex-1 flex-col gap-3 p-3">
          {/* Name, then the chips */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <h4 className="flex-1 min-w-0 truncate text-base leading-5 font-bold text-ink">{card.poolName}</h4>
              {unreadCount > 0 && (
                <span className="min-w-[22px] h-5 px-1.5 rounded-pill bg-danger-fill text-on-danger text-[11px] font-bold flex items-center justify-center shrink-0">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </div>
            <CardChips card={card} />
          </div>

          {/* The stat strip — what it holds is the game's (lib/pools/appCardBlocks.ts) */}
          <div className="flex items-center gap-1 rounded-control bg-snow py-3 px-2">
            {card.cells.map((cell, i) => (
              <Fragment key={`${cell.kind}-${i}`}>
                {i > 0 && <span aria-hidden="true" className="w-px self-stretch bg-silver/25" />}
                <Cell cell={cell} card={card} accent={accent} />
              </Fragment>
            ))}
          </div>

          {/* The status line */}
          <div className="mt-auto flex items-center gap-1">
            <CardStatusLine card={card} />
          </div>
        </div>
      </div>
    </Link>
  )
}

function Cell({ cell, card, accent }: { cell: WebCardCell; card: WebPoolCard; accent: string }) {
  if (cell.kind === 'value') {
    return (
      <span className="flex flex-1 min-w-0 flex-col items-center gap-1">
        <span className={`font-mono text-[13px] font-bold leading-4 truncate max-w-full ${cell.muted ? 'text-muted' : 'text-ink'}`}>
          {cell.value}
        </span>
        <Caption>{cell.caption}</Caption>
      </span>
    )
  }
  if (cell.kind === 'dots') {
    const paint = cell.palette === 'duel' ? DUEL_COLOR : FORM_COLOR
    return (
      <span className="flex flex-1 min-w-0 flex-col items-center gap-1">
        <span className="flex h-[18px] items-center gap-[3px]" aria-label={`${cell.caption}: ${cell.dots.join(', ') || 'none yet'}`}>
          {Array.from({ length: 5 }).map((_, i) => {
            const r = cell.dots[i]
            const colour = r ? paint[r] : undefined
            return (
              <span
                key={i}
                aria-hidden="true"
                className={`block w-[7px] h-[7px] rounded-pill ${colour ? '' : 'bg-mist'}`}
                style={colour ? { backgroundColor: colour } : undefined}
              />
            )
          })}
        </span>
        <Caption>{cell.caption}</Caption>
      </span>
    )
  }
  return (
    <span className="flex flex-1 min-w-0 flex-col items-center gap-1">
      <ProgressRing
        completed={card.ring.completed}
        total={card.ring.total}
        singleDecision={card.ring.singleDecision}
        accent={accent}
      />
      <Caption>{cell.caption}</Caption>
    </span>
  )
}

function Caption({ children }: { children: React.ReactNode }) {
  return <span className="text-[10px] leading-[13px] font-medium text-muted truncate max-w-full">{children}</span>
}
