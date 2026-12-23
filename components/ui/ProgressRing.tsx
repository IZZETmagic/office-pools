// How far through the current decision a member is — the app's ProgressRing
// (mobile/components/ui/ProgressRing.tsx), on the web, for the pool card (design review Decision 22).
//
// ⚠ AN ARC, NOT A BORDER: 3 of 10 and 9 of 10 must look different before the number is read.
// ⚠ `singleDecision` IS NOT `total === 1`: Table and Last Man Standing are one decision a season,
// and the server says which it is. A single decision shows no count, only empty or done.

import type { CSSProperties } from 'react'

import { colourOnSurface } from '@/lib/design/colourOnSurface'
import { palette } from '@/lib/design/tokens'

import { Icon } from './Icon'

export function ProgressRing({
  completed,
  total,
  singleDecision,
  accent,
  size = 22,
  stroke = 2.5,
  onBrand = false,
  track,
  labelColour,
}: {
  completed: number
  total: number
  singleDecision: boolean
  /** The competition's colour, or a branded pool's brand. */
  accent: string
  size?: number
  stroke?: number
  /**
   * On a full-colour card (Customize Design): the arc is the accent exactly as chosen — the card is
   * always the pool's own dark colour, so there is no page surface to lift it against — and the
   * track is a faint white.
   */
  onBrand?: boolean
  /** On a full-colour card: the faint track, and the count's colour (the design's words). Today's white when unset. */
  track?: string
  labelColour?: string
}) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const isComplete = total > 0 && completed >= total
  const pct = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0
  const label = !isComplete && !singleDecision && completed > 0 ? String(completed) : null
  // ⚠ THE ARC IS LIFTED TO 3:1 ON THE CARD, KEEPING ITS HUE, as the app's ring is (colour fixes,
  // 2026-12-16). On the dark card the Premier League, Ligue 1 and Champions League colours measured
  // about 1.1:1. The theme is a class on <html>, not something this component knows, so both answers
  // are worked out here and CSS picks one.
  const ringStyle = {
    width: size,
    height: size,
    '--ring-light': onBrand ? accent : colourOnSurface(accent, palette.surface.light, 3),
    '--ring-dark': onBrand ? accent : colourOnSurface(accent, palette.surface.dark, 3),
  } as CSSProperties
  return (
    <span className="relative inline-flex items-center justify-center" style={ringStyle}>
      <svg width={size} height={size} className="absolute inset-0" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          className={onBrand ? undefined : 'stroke-mist'}
          stroke={onBrand ? (track ?? 'rgba(255,255,255,0.18)') : undefined}
          strokeWidth={stroke}
          fill="none"
        />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            className="[stroke:var(--ring-light)] dark:[stroke:var(--ring-dark)]"
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - pct)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      {isComplete ? (
        <span className="relative inline-flex text-[var(--ring-light)] dark:text-[var(--ring-dark)]">
          <Icon name="checkmark" size={Math.round(size * 0.5)} weight="bold" />
        </span>
      ) : label ? (
        <span className="relative font-bold text-ink leading-none" style={{ fontSize: Math.max(8, Math.round(size * 0.34)), ...(labelColour ? { color: labelColour } : {}) }}>
          {label}
        </span>
      ) : null}
      <span className="sr-only">
        {isComplete ? 'Picks done' : singleDecision ? 'Not picked yet' : `${completed} of ${total} picked`}
      </span>
    </span>
  )
}
