// =============================================================
// Pieces two pool cards share: the chips row and the status line
// =============================================================
// Moved out of AppPoolCard.tsx (the Pools-tab card) when the desktop Home card took them too
// (Ryan, 2026-12-17: the app's Home card, three across, with the chips and status line added —
// drafts/2026-12-17_desktop_home_card_plan.md). One copy, so the two cards cannot word or colour
// a status differently.
// =============================================================

import type { CSSProperties } from 'react'
import { Icon } from '@/components/ui/Icon'
import { getModeChip, getModeName } from '@/lib/design/poolMode'
import type { WebPoolCard } from '@/lib/pools/webCard'

/** ADMIN, the finished label, the game pill and the member count. */
export function CardChips({ card }: { card: WebPoolCard }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {card.isAdmin && <Chip tone="primary">ADMIN</Chip>}
      {card.finishedLabel && <Chip tone="success">{card.finishedLabel.toUpperCase()}</Chip>}
      <span
        className="mode-pill rounded-pill px-2 py-0.5 text-[10px] font-bold tracking-[0.5px]"
        style={getModeChip(card.predictionMode, card.leagueMode) as CSSProperties}
      >
        {getModeName(card.predictionMode, card.leagueMode)}
      </span>
      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted">
        <Icon name="person.2.fill" size={11} />
        {card.memberCount}
        <span className="sr-only"> members</span>
      </span>
    </div>
  )
}

/** The app's caption style: 11px, bold, uppercase, spaced. */
const STATUS_TEXT = 'text-[11px] leading-[14px] font-bold uppercase tracking-[1.5px]'

/** Predictions needed, picks open, submitted, or the finished pool's line. */
export function CardStatusLine({ card }: { card: WebPoolCard }) {
  const s = card.status
  if (card.finishedLabel) {
    return (
      <>
        <span className="text-muted inline-flex"><Icon name="trophy.fill" size={14} /></span>
        <span className={`${STATUS_TEXT} text-muted`}>{card.finishedLabel} &middot; final standings</span>
      </>
    )
  }
  if (s.kind === 'needed') {
    return (
      <>
        <span aria-hidden="true" className="w-2 h-2 rounded-pill bg-warning-500" />
        {/* ⚠ A READABLE AMBER (Decision 22's note): #F59E0B text on white is 2.15:1. warning-700 is
            #B45309 in light (5.0:1); in dark it stays the app's #FBBF24 (warning-500 there). The app
            makes the same change in the same release, so the two still match. */}
        <span className={`${STATUS_TEXT} text-warning-700 dark:text-warning-500`}>Predictions needed</span>
      </>
    )
  }
  if (s.kind === 'open') {
    return (
      <>
        <span aria-hidden="true" className="w-2 h-2 rounded-pill bg-muted" />
        <span className={`${STATUS_TEXT} text-muted`}>Picks open</span>
      </>
    )
  }
  return (
    <>
      <span className="text-green-text inline-flex"><Icon name="checkmark.circle.fill" size={14} solid /></span>
      <span className={`${STATUS_TEXT} text-muted`}>Submitted</span>
    </>
  )
}

function Chip({ tone, children }: { tone: 'primary' | 'success'; children: React.ReactNode }) {
  return (
    <span
      className={`rounded-pill px-2 py-0.5 text-[10px] font-bold tracking-[0.5px] ${
        tone === 'primary' ? 'bg-primary-600/12 text-primary-text' : 'bg-success-500/14 text-green-text'
      }`}
    >
      {children}
    </span>
  )
}
