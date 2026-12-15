// How far through the current decision a member is — the app's ProgressRing
// (mobile/components/ui/ProgressRing.tsx), on the web, for the pool card (design review Decision 22).
//
// ⚠ AN ARC, NOT A BORDER: 3 of 10 and 9 of 10 must look different before the number is read.
// ⚠ `singleDecision` IS NOT `total === 1`: Table and Last Man Standing are one decision a season,
// and the server says which it is. A single decision shows no count, only empty or done.

import { Icon } from './Icon'

export function ProgressRing({
  completed,
  total,
  singleDecision,
  accent,
  size = 22,
  stroke = 2.5,
}: {
  completed: number
  total: number
  singleDecision: boolean
  /** The competition's colour, or a branded pool's brand. */
  accent: string
  size?: number
  stroke?: number
}) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const isComplete = total > 0 && completed >= total
  const pct = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0
  const label = !isComplete && !singleDecision && completed > 0 ? String(completed) : null
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} className="stroke-mist" strokeWidth={stroke} fill="none" />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={accent}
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
        <span style={{ color: accent }} className="relative inline-flex">
          <Icon name="checkmark" size={Math.round(size * 0.5)} weight="bold" />
        </span>
      ) : label ? (
        <span className="relative font-bold text-ink leading-none" style={{ fontSize: Math.max(8, Math.round(size * 0.34)) }}>
          {label}
        </span>
      ) : null}
      <span className="sr-only">
        {isComplete ? 'Picks done' : singleDecision ? 'Not picked yet' : `${completed} of ${total} picked`}
      </span>
    </span>
  )
}
