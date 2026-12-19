// =============================================================
// One door on the Profile hub — the website's twin of the app's
// =============================================================
// mobile/components/profile/HubTile.tsx: an icon in a soft tint of the door's colour, the title, a
// one-line teaser read from the page it opens, and a chevron. Two shapes here, both from the
// options canvas Ryan chose on 2026-12-19 (option D):
//   - `HubTile`: the app's tile. On a phone it IS the app's (two to a row, 124 tall); from `sm` up
//     it grows into the big feature tile.
//   - `HubRow`: the compact settings row the desktop hub uses for Account, Notifications, Archived
//     Pools and Help & Legal, so the settings read as settings beside the four big features.
//
// ⚠ A door with no `href` is a page not built yet: full weight, the app's "SOON" chip, and no link
// — "visibly part of the plan, never a door into an empty screen" (the app's rule).
//
// ⚠ THE TINT IS INLINE, NOT A CLASS. The colour is the door's (`--sp-primary`, `--sp-amber` …) at
// the shared 12% (`--tint-soft`, lib/design/tokens.ts `tints.soft`), mixed by the browser — a
// built Tailwind class per colour would be five classes to keep in step with the app's one rule.
// =============================================================

import Link from 'next/link'

import { Icon } from '@/components/ui/Icon'
import type { Door } from '@/lib/profile/doors'

const tintStyle = (tint: Door['tint']) => ({
  background: `color-mix(in srgb, var(--sp-${tint}) var(--tint-soft), transparent)`,
  color: `var(--sp-${tint})`,
})

function Chip({ label }: { label: string }) {
  return (
    <span className="rounded-inset bg-mist px-1.5 py-0.5 text-10 font-black tracking-[0.08em] text-muted">
      {label}
    </span>
  )
}

/** The link when the door is built; a plain box, labelled as coming soon, when it is not. */
function DoorBox({
  door,
  className,
  children,
}: {
  door: Door
  className: string
  children: React.ReactNode
}) {
  if (!door.href) {
    return (
      <div className={className} aria-label={`${door.title}, coming soon`} role="group">
        {children}
      </div>
    )
  }
  return (
    <Link href={door.href} className={`${className} hover:bg-mist/40 transition-colors`}>
      {children}
    </Link>
  )
}

export function HubTile({ door, teaser, className = '' }: { door: Door; teaser: string; className?: string }) {
  return (
    <DoorBox
      door={door}
      className={`flex flex-col justify-between gap-4 min-h-[124px] sm:min-h-[172px] p-3.5 sm:p-6
        rounded-control sm:rounded-card bg-surface border border-border-subtle ${className}`}
    >
      <span className="flex items-start justify-between">
        <span
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-chip flex items-center justify-center shrink-0"
          style={tintStyle(door.tint)}
        >
          <Icon name={door.icon} size={18} weight="semibold" />
        </span>
        {door.href ? (
          <Icon name="chevron.right" size={12} weight="semibold" className="text-muted" />
        ) : (
          <Chip label="SOON" />
        )}
      </span>
      <span className="block">
        <span className="block text-16 sm:text-18 font-black text-ink">{door.title}</span>
        <span className="mt-0.5 block text-12 sm:text-13 font-semibold leading-snug text-muted line-clamp-2">
          {teaser}
        </span>
      </span>
    </DoorBox>
  )
}

/** `className` carries the display (default `flex`), so a caller can hide it below a width without a clash. */
export function HubRow({ door, teaser, className = 'flex' }: { door: Door; teaser: string; className?: string }) {
  return (
    <DoorBox
      door={door}
      className={`items-center gap-3 p-4 rounded-card bg-surface border border-border-subtle ${className}`}
    >
      <span className="w-9 h-9 rounded-chip flex items-center justify-center shrink-0" style={tintStyle(door.tint)}>
        <Icon name={door.icon} size={17} weight="semibold" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-16 font-black text-ink">{door.title}</span>
        <span className="block text-12 font-semibold leading-snug text-muted line-clamp-2">{teaser}</span>
      </span>
      {door.href ? (
        <Icon name="chevron.right" size={12} weight="semibold" className="text-muted shrink-0" />
      ) : (
        <Chip label="SOON" />
      )}
    </DoorBox>
  )
}
