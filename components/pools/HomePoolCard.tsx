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
//
// A pool with its own design gets card "A · Full colour" (Ryan, 2026-12-20): the same content on
// its main colour, the logo on a white tile beside the name, the accent on the picks ring. Each
// piece takes `brand` and draws itself in white; the card sits in `.dark-scope`.
// =============================================================

import Link from 'next/link'
import { CompetitionRail } from '@/components/competitions/CompetitionRail'
import { PersonFace } from '@/components/avatar/PersonFace'
import { ProgressRing } from '@/components/ui/ProgressRing'
import { getCompetitionColor } from '@/lib/design/competitionColor'
import { designGradient, designShade } from '@/lib/pools/design'
import type { HomeCardFace, HomeCardView } from '@/lib/pools/homeCard'
import type { WebPoolCard } from '@/lib/pools/webCard'
import { BrandMark, CardName } from './cardParts'

type Brand = NonNullable<WebPoolCard['brand']>

export function HomePoolCard({
  card,
  unreadCount = 0,
  pinned = false,
}: {
  card: WebPoolCard
  /** Unread Banter messages — the red count beside the name, as in the app. */
  unreadCount?: number
  /** The member pinned this pool: the pin at the card's top right (pool order, 2026-12-20). */
  pinned?: boolean
}) {
  // ⚠ `flex-none` and a fixed 244 × 180, so the row scrolls rather than squeezing
  // the cards; `snap-start` so a swipe lands on a card's edge, as in the app.
  const frame = 'flex flex-none w-[244px] h-[180px] snap-start overflow-hidden rounded-card shadow-card active:opacity-85 transition-opacity'
  const brand = card.brand
  if (brand) {
    return (
      <Link
        href={`/pools/${card.poolId}`}
        className={`dark-scope ${frame} flex-col gap-2 p-3`}
        style={{ background: designGradient(brand.color) }}
      >
        <HomeCardTitle name={card.poolName} unreadCount={unreadCount} brand={brand} league={card.externalLeagueId} pinned={pinned} />
        <HomeCardRank home={card.home} brand={brand} />
        <div className="flex-1" />
        <HomeCardFooter card={card} accent={brand.accent ?? '#FFFFFF'} brand={brand} />
      </Link>
    )
  }

  return (
    <Link
      href={`/pools/${card.poolId}`}
      className={`${frame} bg-surface dark:shadow-none dark:border dark:border-border-subtle`}
    >
      <CompetitionRail externalLeagueId={card.externalLeagueId} size="compact" />

      <div className="flex flex-1 min-w-0 flex-col">
        <div className="flex flex-1 min-h-0 flex-col gap-2 p-3">
          <HomeCardTitle name={card.poolName} unreadCount={unreadCount} pinned={pinned} />
          <HomeCardRank home={card.home} />
          <div className="flex-1" />
          <HomeCardFooter card={card} accent={getCompetitionColor(card.externalLeagueId)} />
        </div>
      </div>
    </Link>
  )
}

/** The pool's name on up to two lines, with the unread Banter count beside it — and a design's logo before it. */
export function HomeCardTitle({
  name,
  unreadCount,
  brand,
  league = null,
  pinned = false,
  menuSpace = false,
}: {
  name: string
  unreadCount: number
  brand?: Brand
  /** The pool's competition, for the tile's league-logo fallback. */
  league?: number | null
  /** Pinned: the pin in the top right corner; the name wraps beside it (CardName). */
  pinned?: boolean
  /** Leave room at the right for the desktop card's ⋯ (PinnableCard). */
  menuSpace?: boolean
}) {
  const unread = unreadCount > 0 && (
    <span className="mt-0.5 min-w-[20px] h-[18px] px-[5px] rounded-[9px] bg-danger-fill text-on-danger text-[10px] font-bold flex items-center justify-center shrink-0">
      {unreadCount > 99 ? '99+' : unreadCount}
    </span>
  )
  return (
    <div className={`flex gap-1.5 ${brand ? 'items-center gap-2' : 'items-start'}`}>
      {brand && <BrandMark brand={brand} size={22} pad={2} fallback={name} league={league} />}
      <CardName
        name={name}
        className={`line-clamp-2 text-base leading-5 font-bold ${brand ? 'text-white' : 'text-ink'}`}
        pinned={pinned}
        onBrand={!!brand}
        trailing={unread || null}
        reserve={menuSpace}
      />
    </div>
  )
}

/** The rank, large, with "of N" beside it. */
export function HomeCardRank({ home, brand }: { home: HomeCardView; brand?: Brand }) {
  const rankTone = brand ? (home.rankMuted ? 'text-white/60' : 'text-white') : home.rankMuted ? 'text-muted' : 'text-ink'
  return (
    <div className="flex items-baseline gap-1">
      <span className={`font-mono font-bold text-[32px] leading-9 ${rankTone}`}>
        {home.rank}
      </span>
      {home.of && <span className={`text-sm font-medium ${brand ? 'text-white/70' : 'text-muted'}`}>{home.of}</span>}
    </div>
  )
}

/** The faces and "+N", against the picks ring and the points. */
export function HomeCardFooter({ card, accent, brand }: { card: WebPoolCard; accent: string; brand?: Brand }) {
  return (
    <div className="flex items-center justify-between">
      {/* On the colour, each face's ring is the colour where the faces sit (low on the gradient). */}
      <Faces faces={card.home.faces} more={card.home.more} ring={brand ? designShade(brand.color, 0.62) : undefined} />
      <div className="flex items-center gap-1.5">
        <ProgressRing
          completed={card.ring.completed}
          total={card.ring.total}
          singleDecision={card.ring.singleDecision}
          accent={accent}
          onBrand={!!brand}
        />
        <span className={`text-[11px] leading-[14px] font-bold ${brand ? 'text-white/80' : 'text-muted'}`}>{card.home.points}</span>
      </div>
    </div>
  )
}

/** 24px faces, overlapping by 6, each in a 1.5px ring of the card's own surface — the app's stack. */
function Faces({ faces, more, ring }: { faces: HomeCardFace[]; more: number; ring?: string }) {
  return (
    <span className="flex items-center">
      {faces.map((f, i) => (
        <span
          key={f.userId}
          className={`inline-flex rounded-pill border-[1.5px] ${ring ? '' : 'border-surface'}`}
          style={{ marginLeft: i === 0 ? 0 : -6, ...(ring ? { borderColor: ring } : {}) }}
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
      {more > 0 && <span className={`ml-1 text-[10px] font-bold ${ring ? 'text-white/70' : 'text-muted'}`}>+{more}</span>}
    </span>
  )
}
