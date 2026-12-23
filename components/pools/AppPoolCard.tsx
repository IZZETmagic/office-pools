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
//
// A pool with its own design (Customize Design) gets card "A · Full colour" (Ryan, 2026-12-20): the
// whole card in its main colour, the logo on a white tile, the banner name over the pool name, the
// SAME chips, numbers and status line in white, the accent on the picks ring and the status mark.
// It sits in `.dark-scope` so the result dots and the amber take their dark shades on the colour.
// A LIGHT design (option A, 2026-12-22) writes all of it in dark words instead, on a lighter strip, in
// `.light-scope` — every colour comes from `designLook` (cardLook), so nothing here is fixed white.
// =============================================================

import Link from 'next/link'
import { Fragment } from 'react'
import { ProgressRing } from '@/components/ui/ProgressRing'
import { Icon } from '@/components/ui/Icon'
import { CompetitionRail } from '@/components/competitions/CompetitionRail'
import { getCompetitionColor } from '@/lib/design/competitionColor'
import { designGradient, type DesignLook } from '@/lib/pools/design'
import type { WebCardCell, WebPoolCard } from '@/lib/pools/webCard'
import { BrandMark, CardChips, CardName, CardStatusLine, ClubCrest, cardLook, lookScope } from './cardParts'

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
  pinned = false,
  menuSpace = false,
}: {
  card: WebPoolCard
  /** Unread Banter messages — the red count beside the name, as in the app. */
  unreadCount?: number
  /** Staggers the fade-up. */
  index?: number
  /** The member pinned this pool: the pin at the card's top right (pool order, 2026-12-20). */
  pinned?: boolean
  /** Leave room at the right for the ⋯ that shows on hover (PinnableCard). */
  menuSpace?: boolean
}) {
  if (card.brand) {
    return (
      <FullColourPoolCard card={card} brand={card.brand} unreadCount={unreadCount} index={index} pinned={pinned} menuSpace={menuSpace} />
    )
  }
  const accent = getCompetitionColor(card.externalLeagueId)
  return (
    <Link
      href={`/pools/${card.poolId}`}
      className="flex h-full overflow-hidden rounded-card bg-surface shadow-card dark:shadow-none dark:border dark:border-border-subtle hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] transition-all duration-200 animate-fade-up"
      style={{ animationDelay: `${index * 0.06}s` }}
    >
      <CompetitionRail externalLeagueId={card.externalLeagueId} size="default" />

      <div className="flex flex-1 min-w-0 flex-col">
        <div className="flex flex-1 flex-col gap-3 p-3">
          {/* Name, then the chips */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <CardName
                name={card.poolName}
                className="truncate text-base leading-5 font-bold text-ink"
                pinned={pinned}
                reserve={menuSpace}
                trailing={
                  unreadCount > 0 ? (
                    <span className="min-w-[22px] h-5 px-1.5 rounded-pill bg-danger-fill text-on-danger text-[11px] font-bold flex items-center justify-center shrink-0">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  ) : null
                }
              />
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

/** Card "A · Full colour": the same content as the card above, on the pool's own colour. */
function FullColourPoolCard({
  card,
  brand,
  unreadCount,
  index,
  pinned,
  menuSpace,
}: {
  card: WebPoolCard
  brand: NonNullable<WebPoolCard['brand']>
  unreadCount: number
  index: number
  pinned: boolean
  menuSpace: boolean
}) {
  const look = cardLook(card)!
  const unread =
    unreadCount > 0 ? (
      <span className="min-w-[22px] h-5 px-1.5 rounded-pill bg-danger-fill text-on-danger text-[11px] font-bold flex items-center justify-center shrink-0">
        {unreadCount > 99 ? '99+' : unreadCount}
      </span>
    ) : null
  return (
    <Link
      href={`/pools/${card.poolId}`}
      className={`${lookScope(look)} flex h-full flex-col gap-3 overflow-hidden rounded-card p-3.5 shadow-card hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] transition-all duration-200 animate-fade-up`}
      style={{ animationDelay: `${index * 0.06}s`, background: designGradient(brand.color, brand.accent) }}
    >
      {/* The logo, the banner name over the pool name, the unread count */}
      <div className="flex items-center gap-3">
        <BrandMark brand={brand} size={34} pad={3} fallback={card.poolName} league={card.externalLeagueId} />
        <div className="flex-1 min-w-0">
          {brand.name && (
            <p className="truncate text-[10px] leading-[13px] font-extrabold uppercase tracking-[1px]" style={{ color: look.soft }}>
              {brand.name}
            </p>
          )}
          {pinned || menuSpace ? (
            // The pin and the unread count in the corner, as on the plain card (CardName). The ⋯ sits on
            // this line, not the banner name's (PoolsClient's buttonAt), so the banner name runs full width.
            <div className="flex gap-1.5">
              <CardName
                name={card.poolName}
                className="truncate text-base leading-5 font-bold"
                style={{ color: look.text }}
                pinned={pinned}
                look={look}
                reserve={menuSpace}
                trailing={unread}
              />
            </div>
          ) : (
            <h4 className="truncate text-base leading-5 font-bold" style={{ color: look.text }}>{card.poolName}</h4>
          )}
        </div>
        {!(pinned || menuSpace) && unread}
      </div>

      <CardChips card={card} onBrand />

      {/* The same stat strip: white on a darker band, or dark words on a lighter one */}
      <div className="flex items-center gap-1 rounded-control py-3 px-2" style={{ backgroundColor: look.strip }}>
        {card.cells.map((cell, i) => (
          <Fragment key={`${cell.kind}-${i}`}>
            {i > 0 && <span aria-hidden="true" className="w-px self-stretch" style={{ backgroundColor: look.divider }} />}
            <Cell cell={cell} card={card} accent={look.mark} look={look} />
          </Fragment>
        ))}
      </div>

      <div className="mt-auto flex items-center gap-1">
        <CardStatusLine card={card} onBrand />
      </div>
    </Link>
  )
}

/** A strip figure's type: Geist Mono 13, as the app's BlockShell. */
const CELL_FIGURE = 'font-mono text-[13px] font-bold leading-4 truncate max-w-full'

function Cell({ cell, card, accent, look = null }: { cell: WebCardCell; card: WebPoolCard; accent: string; look?: DesignLook | null }) {
  if (cell.kind === 'value') {
    const tone = look ? '' : cell.muted ? 'text-muted' : 'text-ink'
    return (
      <span className="flex flex-1 min-w-0 flex-col items-center gap-1">
        <span
          className={`inline-flex items-center gap-[3px] ${CELL_FIGURE} ${tone}`}
          style={look ? { color: cell.muted ? look.muted : look.text } : undefined}
        >
          {cell.icon === 'trophy' && <Icon name="trophy.fill" size={11} />}
          {cell.value}
        </span>
        <Caption look={look}>{cell.caption}</Caption>
      </span>
    )
  }
  if (cell.kind === 'club') {
    // Last Man Standing: the club you are backing, as its crest (Ryan, 2026-12-23).
    if (!cell.crest) {
      return (
        <span className="flex flex-1 min-w-0 flex-col items-center gap-1">
          <span className={`${CELL_FIGURE} ${look ? '' : 'text-ink'}`} style={look ? { color: look.text } : undefined}>{cell.name}</span>
          <Caption look={look}>Club</Caption>
        </span>
      )
    }
    return (
      <span className="flex flex-1 min-w-0 flex-col items-center gap-1">
        <ClubCrest url={cell.crest} name={cell.name} size={18} />
        <Caption look={look}>{cell.caption}</Caption>
      </span>
    )
  }
  if (cell.kind === 'pick') {
    // In the round with no club yet: an empty ring in amber, where the crest will go.
    return (
      <span className="flex flex-1 min-w-0 flex-col items-center gap-1">
        <span aria-hidden="true" className={`block h-[18px] w-[18px] rounded-pill border-[2.5px] ${look?.due ? '' : 'border-warning-500'}`} style={look?.due ? { borderColor: look.due } : undefined} />
        <Caption look={look}>{cell.caption}</Caption>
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
                className={`block w-[7px] h-[7px] rounded-pill ${colour || look ? '' : 'bg-mist'}`}
                style={colour ? { backgroundColor: colour } : look ? { backgroundColor: look.emptyDot } : undefined}
              />
            )
          })}
        </span>
        <Caption look={look}>{cell.caption}</Caption>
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
        onBrand={!!look}
        track={look?.ringTrack}
        labelColour={look?.text}
      />
      <Caption look={look}>{cell.caption}</Caption>
    </span>
  )
}

function Caption({ children, look = null }: { children: React.ReactNode; look?: DesignLook | null }) {
  return (
    <span className={`text-[10px] leading-[13px] font-medium truncate max-w-full ${look ? '' : 'text-muted'}`} style={look ? { color: look.caption } : undefined}>
      {children}
    </span>
  )
}
