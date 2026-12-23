// =============================================================
// Pieces two pool cards share: the chips row and the status line
// =============================================================
// Moved out of AppPoolCard.tsx (the Pools-tab card) when the desktop Home card took them too
// (Ryan, 2026-12-17: the app's Home card, three across, with the chips and status line added —
// drafts/2026-12-17_desktop_home_card_plan.md). One copy, so the two cards cannot word or colour
// a status differently.
// =============================================================

import type { CSSProperties } from 'react'
import { CompetitionMark } from '@/components/competitions/CompetitionRail'
import { Icon } from '@/components/ui/Icon'
import { hasCompetitionMark } from '@/lib/design/competitionMark'
import { designLook, designNeedsEdge, designText, type DesignLook } from '@/lib/pools/design'
import { getModeChip, getModeName } from '@/lib/design/poolMode'
import type { WebPoolCard } from '@/lib/pools/webCard'

/**
 * Every colour a full-colour card draws, from the pool's design (light designs, option A, 2026-12-22):
 * white words on a design that carries them, as always; dark words on a light one. Null on a plain card.
 */
export function cardLook(card: Pick<WebPoolCard, 'brand'>): DesignLook | null {
  return card.brand ? designLook(card.brand.color, card.brand.accent) : null
}

/**
 * The class a full-colour card sits in: `.dark-scope` gives the result dots and the amber their bright
 * dark-theme shades on a deep colour; `.light-scope` their darker light-theme shades on a light one.
 */
export function lookScope(look: DesignLook): string {
  const edge = designNeedsEdge(look, LIGHT_PAGE) ? ' ring-1 ring-inset ring-[rgba(27,35,64,0.12)] dark:ring-0' : ''
  return (look.light ? 'light-scope' : 'dark-scope') + edge
}

/**
 * The light theme's page (snow). A light card this close to it gets a hairline in the light theme only,
 * in DESIGN_EDGE (written out in the class above: Tailwind needs the literal; designLook.test.ts checks it).
 */
const LIGHT_PAGE = '#F7F8FC'

/** ADMIN, the finished label, the game pill and the member count. On a full-colour card, all in the design's words. */
export function CardChips({ card, onBrand = false }: { card: WebPoolCard; onBrand?: boolean }) {
  const look = onBrand ? cardLook(card) : null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {card.isAdmin && <Chip tone={look ? 'onBrand' : 'primary'} look={look}>ADMIN</Chip>}
      {card.finishedLabel && <Chip tone={look ? 'onBrand' : 'success'} look={look}>{card.finishedLabel.toUpperCase()}</Chip>}
      {look ? (
        <Chip tone="onBrand" look={look}>{getModeName(card.predictionMode, card.leagueMode)}</Chip>
      ) : (
        <span
          className="mode-pill rounded-pill px-2 py-0.5 text-[10px] font-bold tracking-[0.5px]"
          style={getModeChip(card.predictionMode, card.leagueMode) as CSSProperties}
        >
          {getModeName(card.predictionMode, card.leagueMode)}
        </span>
      )}
      <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${look ? '' : 'text-muted'}`} style={look ? { color: designText(look, 0.75) } : undefined}>
        <Icon name="person.2.fill" size={11} />
        {card.memberCount}
        <span className="sr-only"> members</span>
      </span>
    </div>
  )
}

/** The app's caption style: 11px, bold, uppercase, spaced. */
const STATUS_TEXT = 'text-[11px] leading-[14px] font-bold uppercase tracking-[1.5px]'

/**
 * Predictions needed, picks open, submitted, or the finished pool's line. On a full-colour card the
 * words are the design's (78% when quiet) and its mark — the accent where it shows — marks the dot or tick.
 */
export function CardStatusLine({ card, onBrand = false }: { card: WebPoolCard; onBrand?: boolean }) {
  const s = card.status
  const look = onBrand ? cardLook(card) : null
  const quiet = look ? '' : 'text-muted'
  const quietStyle = look ? { color: look.quiet } : undefined
  const mark = look?.mark
  if (card.finishedLabel) {
    return (
      <>
        <span className={`${quiet} inline-flex`} style={quietStyle}><Icon name="trophy.fill" size={14} /></span>
        <span className={`${STATUS_TEXT} ${quiet}`} style={quietStyle}>{card.finishedLabel} &middot; final standings</span>
      </>
    )
  }
  if (s.kind === 'out') {
    // Last Man Standing, knocked out of this round: it used to say "Submitted".
    return (
      <>
        <span className={`${quiet} inline-flex`} style={quietStyle}><Icon name="xmark.circle.fill" size={14} /></span>
        <span className={`${STATUS_TEXT} ${quiet}`} style={quietStyle}>{s.matchweek != null ? `Out · matchweek ${s.matchweek}` : 'Out'}</span>
      </>
    )
  }
  if (s.kind === 'needed') {
    return (
      <>
        <span aria-hidden="true" className="w-2 h-2 rounded-pill bg-warning-500" style={look?.due ? { backgroundColor: look.due } : undefined} />
        {/* ⚠ A READABLE AMBER (Decision 22's note): #F59E0B text on white is 2.15:1. warning-700 is
            #B45309 in light (5.0:1); in dark it stays the app's #FBBF24 (warning-500 there). The app
            makes the same change in the same release, so the two still match. */}
        <span className={`${STATUS_TEXT} ${look ? '' : 'text-warning-700 dark:text-warning-500'}`} style={look ? { color: look.text } : undefined}>Predictions needed</span>
      </>
    )
  }
  if (s.kind === 'open') {
    return (
      <>
        <span aria-hidden="true" className={`w-2 h-2 rounded-pill ${mark ? '' : 'bg-muted'}`} style={mark ? { backgroundColor: mark } : undefined} />
        <span className={`${STATUS_TEXT} ${quiet}`} style={quietStyle}>Picks open</span>
      </>
    )
  }
  return (
    <>
      <span className="text-green-text inline-flex" style={mark ? { color: mark } : undefined}><Icon name="checkmark.circle.fill" size={14} solid /></span>
      <span className={`${STATUS_TEXT} ${quiet}`} style={quietStyle}>Submitted</span>
    </>
  )
}


/**
 * A club's crest from the feed, square, `size` px — Last Man Standing's club on the pool cards
 * (option A, Ryan 2026-12-23). The cards' one other picture, beside BrandMark's logo.
 */
export function ClubCrest({ url, name, size }: { url: string; name: string; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- a feed crest, as the match forms draw them
  return <img src={url} alt={name} className="block object-contain" style={{ width: size, height: size }} />
}

function Chip({ tone, look = null, children }: { tone: 'primary' | 'success' | 'onBrand'; look?: DesignLook | null; children: React.ReactNode }) {
  return (
    <span
      className={`rounded-pill px-2 py-0.5 text-[10px] font-bold tracking-[0.5px] ${
        tone === 'primary' ? 'bg-primary-600/12 text-primary-text' : tone === 'success' ? 'bg-success-500/14 text-green-text' : ''
      }`}
      style={tone === 'onBrand' && look ? { backgroundColor: look.chip, color: look.text } : undefined}
    >
      {children}
    </span>
  )
}

/**
 * A design's mark on its full-colour card: the logo on a near-white tile, else the emoji on a faint
 * tile, else the pool's LEAGUE logo in the design's words (Ryan, 2026-12-20: "when an icon or image is
 * not selected then we should put the league logo there"), else the first letter of the banner name or
 * of `fallback` (the pool's name). `size` is the picture; the tile adds `pad` around it. On a light
 * design the logo's tile gets a hairline, so a white tile doesn't melt into a pale card.
 */
export function BrandMark({
  brand,
  size,
  pad,
  fallback = '',
  league = null,
}: {
  brand: NonNullable<WebPoolCard['brand']>
  size: number
  pad: number
  fallback?: string
  /** The pool's competition (`tournaments.external_league_id`), for the league-logo fallback. */
  league?: number | null
}) {
  const box = size + pad * 2
  const radius = Math.round(size * 0.24)
  const look = designLook(brand.color, brand.accent)
  if (brand.logoUrl) {
    return (
      <span
        className="grid shrink-0 place-items-center"
        style={{
          width: box,
          height: box,
          borderRadius: radius + pad,
          backgroundColor: look.logoTile,
          boxShadow: look.logoEdge ? `inset 0 0 0 1px ${look.logoEdge}` : undefined,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the pool's own uploaded logo */}
        <img src={brand.logoUrl} alt="" className="object-cover" style={{ width: size, height: size, borderRadius: radius }} />
      </span>
    )
  }
  if (!brand.emoji && hasCompetitionMark(league)) {
    return (
      <span aria-hidden="true" className="grid shrink-0 place-items-center" style={{ width: box, height: box, borderRadius: radius + pad, backgroundColor: look.tile }}>
        <CompetitionMark externalLeagueId={league} width={Math.round(size * 0.78)} height={Math.round(size * 0.78)} ink={look.text} />
      </span>
    )
  }
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center font-black"
      style={{ width: box, height: box, borderRadius: radius + pad, fontSize: Math.round(size * 0.6), backgroundColor: look.tile, color: look.text }}
    >
      {brand.emoji ?? (brand.name.trim() || fallback.trim()).charAt(0).toUpperCase()}
    </span>
  )
}

// -------------------------------------------------------------
// A pinned pool (pool order step 4, Ryan 2026-12-20)
// -------------------------------------------------------------

/** The small pin a pinned pool's card carries. Quiet on a plain card, in the design's words on its colour. */
export function PinMark({ look = null }: { look?: DesignLook | null }) {
  return (
    <span className={look ? 'inline-flex' : 'inline-flex text-muted'} style={look ? { color: designText(look, 0.8) } : undefined}>
      <Icon name="pin.fill" solid size={14} aria-label="Pinned" />
    </span>
  )
}

/**
 * The pool's name, and — when pinned — the pin in the card's top right corner. The pin never leaves
 * that corner (Ryan, 2026-12-21: "keep it in the top-right corner and not put it below the name… when
 * there's no pin there… the name can go the full way… If it is pinned, then the name will wrap because
 * that space will be taken up"). So the name gives up the corner only to what is in it: the pin, and
 * `trailing` (the unread count) just before it. With neither, the name runs the full width.
 *
 * `reserve`: the card has the desktop ⋯ (PinnableCard), which shows in that same corner while the card
 * is hovered. The pin and count step aside for it; with nothing in the corner, the end of the name's
 * first line fades out under it instead (`.under-pin-menu`, globals.css) — the name keeps its width.
 *
 * A fragment: the card's own row lays out the name and the corner, as the cards always drew them.
 */
export function CardName({
  name,
  className,
  style,
  pinned,
  look = null,
  trailing = null,
  reserve = false,
}: {
  name: string
  /** The name's own type and clamp: `truncate …` or `line-clamp-2 …`. */
  className: string
  /** The name's colour on a full-colour card (the design's words). */
  style?: React.CSSProperties
  pinned: boolean
  /** A full-colour card's design: the pin takes its words. */
  look?: DesignLook | null
  trailing?: React.ReactNode
  reserve?: boolean
}) {
  const corner = pinned || !!trailing
  return (
    <>
      <h4 className={`flex-1 min-w-0 ${reserve && !corner ? 'under-pin-menu ' : ''}${className}`} style={style}>{name}</h4>
      {corner && (
        <span
          className={`flex h-5 shrink-0 self-start items-center gap-1.5${
            reserve ? ' transition-opacity md:pointer-fine:group-hover/pin:opacity-0' : ''
          }`}
        >
          {trailing}
          {pinned && <PinMark look={look} />}
        </span>
      )}
    </>
  )
}
