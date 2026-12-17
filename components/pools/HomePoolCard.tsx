'use client'

// =============================================================
// The app's HOME card, on the website — for the phone Home row
// =============================================================
// Ryan, 2026-12-16: "The pool cards on the mobile web view should be the same
// cards used on the mobile app and scroll horizontally." An amendment to
// Decision 22 for phone widths. From tablet up, Home draws DesktopHomeCard
// (2026-12-17), built from this card's pieces; the Pools page keeps the
// Pools-tab card (`AppPoolCard`).
//
// ⚠ A COPY OF mobile/components/home/PoolCard.tsx, MEASURE FOR MEASURE —
// 244 × 180, the compact competition rail, the name on up to two lines with
// the unread count, the rank large, then three faces and "+N" against the
// picks ring and the points. What it SHOWS is decided once in
// lib/pools/homeCard.ts, whose test also reads the app card's source, so the
// two cannot drift apart quietly.
//
// Its pieces are exported for DesktopHomeCard (Ryan, 2026-12-17: the same card, three across on
// desktop), so the two Home cards draw the rank, the faces and the ring from one place.
// =============================================================

import Link from 'next/link'
import { CompetitionRail } from '@/components/competitions/CompetitionRail'
import { PersonFace } from '@/components/avatar/PersonFace'
import { ProgressRing } from '@/components/ui/ProgressRing'
import { getCompetitionColor } from '@/lib/design/competitionColor'
import type { HomeCardFace, HomeCardView } from '@/lib/pools/homeCard'
import type { WebPoolCard } from '@/lib/pools/webCard'

export function HomePoolCard({
  card,
  unreadCount = 0,
}: {
  card: WebPoolCard
  /** Unread Banter messages — the red count beside the name, as in the app. */
  unreadCount?: number
}) {
  const accent = card.brand ? card.brand.color : getCompetitionColor(card.externalLeagueId)

  return (
    <Link
      href={`/pools/${card.poolId}`}
      // ⚠ `flex-none` and a fixed 244 × 180, so the row scrolls rather than squeezing
      // the cards; `snap-start` so a swipe lands on a card's edge, as in the app.
      className="flex flex-none w-[244px] h-[180px] snap-start overflow-hidden rounded-card bg-surface shadow-card dark:shadow-none dark:border dark:border-border-subtle active:opacity-85 transition-opacity"
      style={card.brand ? { backgroundColor: `${card.brand.color}0D` } : undefined}
    >
      {/* A branded pool shows its banner instead of the rail — one identity per card. */}
      {!card.brand && <CompetitionRail externalLeagueId={card.externalLeagueId} size="compact" />}

      <div className="flex flex-1 min-w-0 flex-col">
        {card.brand && <HomeCardBrandBanner brand={card.brand} />}

        <div className="flex flex-1 min-h-0 flex-col gap-2 p-3">
          <HomeCardTitle name={card.poolName} unreadCount={unreadCount} />
          <HomeCardRank home={card.home} />
          <div className="flex-1" />
          <HomeCardFooter card={card} accent={accent} />
        </div>
      </div>
    </Link>
  )
}

/** A branded pool's banner, in place of the competition rail. */
export function HomeCardBrandBanner({ brand }: { brand: NonNullable<WebPoolCard['brand']> }) {
  return (
    <div className="flex items-center gap-1 px-2.5 py-2" style={{ backgroundColor: brand.color }}>
      {brand.logoUrl ? (
        <img src={brand.logoUrl} alt="" className="w-4 h-4 rounded-[3px] object-cover" />
      ) : brand.emoji ? (
        <span className="text-xs leading-none" aria-hidden="true">{brand.emoji}</span>
      ) : null}
      <span className="text-[11px] font-bold text-white tracking-[0.3px] truncate">{brand.name}</span>
    </div>
  )
}

/** The pool's name on up to two lines, with the unread Banter count beside it. */
export function HomeCardTitle({ name, unreadCount }: { name: string; unreadCount: number }) {
  return (
    <div className="flex items-start gap-1.5">
      <h4 className="flex-1 min-w-0 line-clamp-2 text-base leading-5 font-bold text-ink">{name}</h4>
      {unreadCount > 0 && (
        <span className="mt-0.5 min-w-[20px] h-[18px] px-[5px] rounded-[9px] bg-danger-fill text-on-danger text-[10px] font-bold flex items-center justify-center shrink-0">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </div>
  )
}

/** The rank, large, with "of N" beside it. */
export function HomeCardRank({ home }: { home: HomeCardView }) {
  return (
    <div className="flex items-baseline gap-1">
      <span className={`font-mono font-bold text-[32px] leading-9 ${home.rankMuted ? 'text-muted' : 'text-ink'}`}>
        {home.rank}
      </span>
      {home.of && <span className="text-sm font-medium text-muted">{home.of}</span>}
    </div>
  )
}

/** The faces and "+N", against the picks ring and the points. */
export function HomeCardFooter({ card, accent }: { card: WebPoolCard; accent: string }) {
  return (
    <div className="flex items-center justify-between">
      <Faces faces={card.home.faces} more={card.home.more} />
      <div className="flex items-center gap-1.5">
        <ProgressRing
          completed={card.ring.completed}
          total={card.ring.total}
          singleDecision={card.ring.singleDecision}
          accent={accent}
        />
        <span className="text-[11px] leading-[14px] font-bold text-muted">{card.home.points}</span>
      </div>
    </div>
  )
}

/** 24px faces, overlapping by 6, each in a 1.5px ring of the card's own surface — the app's stack. */
function Faces({ faces, more }: { faces: HomeCardFace[]; more: number }) {
  return (
    <span className="flex items-center">
      {faces.map((f, i) => (
        <span
          key={f.userId}
          className="inline-flex rounded-pill border-[1.5px] border-surface"
          style={{ marginLeft: i === 0 ? 0 : -6 }}
        >
          <PersonFace
            person={{
              user_id: f.userId,
              full_name: f.fullName,
              avatar_build: f.avatarBuild,
              avatar_colour: f.avatarColour,
            }}
            size={24}
          />
        </span>
      ))}
      {more > 0 && <span className="ml-1 text-[10px] font-bold text-muted">+{more}</span>}
    </span>
  )
}
