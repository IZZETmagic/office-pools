'use client'

// The website's phone tab bar — the app's tab bar, on the web (design review Decision 20,
// 2026-12-14). Home · Pools · Activity · Profile; Results joins once the website has a Results page.
//
// ⚠ HISTORY: built 2026-03-12 (bfb6e04e) for home-screen users only, dropped from app/layout.tsx two
// days later by accident (46c7c4f5), and given Activity in October (eb4733f9) without anyone noticing
// it never rendered. Now it shows for every phone-width visitor, on the four pages named in
// lib/navigation/tabBar.ts and nowhere else.
//
// Matches the app (mobile/app/(tabs)/_layout.tsx): the same Hugeicons — outline at stroke 2.5,
// solid on the current tab — the same primary / slate colours (`primary-600` and `muted` are the
// app's exact values in both modes), labels under the icons, and a short primary line over the
// current tab. The Activity dot is Decision 19's.

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { HugeiconsIcon } from '@hugeicons/react'
import { ChampionIcon, Home03Icon, Notification01Icon, UserCircleIcon } from '@hugeicons/core-free-icons'
import {
  ChampionIcon as ChampionSolidIcon,
  Home03Icon as Home03SolidIcon,
  Notification01Icon as Notification01SolidIcon,
  UserCircleIcon as UserCircleSolidIcon,
} from '@hugeicons-pro/core-solid-rounded'
import { TAB_BAR, tabForPath, type TabKey } from '@/lib/navigation/tabBar'
import { useActivityDot } from '@/lib/activity/useActivityDot'
import { ACTIVITY_DOT_LABEL } from '@/lib/activity/dotRule'
import { ActivityDot } from './ActivityDot'

const ICONS: Record<TabKey, { outline: typeof Home03Icon; solid: typeof Home03Icon }> = {
  home: { outline: Home03Icon, solid: Home03SolidIcon },
  pools: { outline: ChampionIcon, solid: ChampionSolidIcon },
  activity: { outline: Notification01Icon, solid: Notification01SolidIcon },
  profile: { outline: UserCircleIcon, solid: UserCircleSolidIcon },
}

/** The bar's height above the iPhone home indicator — the pages' bottom space matches it. */
const BAR_HEIGHT = 'h-14'

export function BottomNav() {
  const current = tabForPath(usePathname())
  if (!current) return null
  return <TabBar current={current} />
}

// Split out so the dot's read only runs on pages that show the bar.
function TabBar({ current }: { current: TabKey }) {
  const activityDot = useActivityDot()
  return (
    <>
      {/* The pages' last row scrolls clear of the bar: the same height, in the page's own flow. */}
      <div aria-hidden="true" className={`sm:hidden ${BAR_HEIGHT} mb-[env(safe-area-inset-bottom)]`} />
      <nav
        aria-label="Main"
        className="sm:hidden fixed bottom-0 inset-x-0 z-50 bg-surface border-t border-border-subtle pb-[env(safe-area-inset-bottom)] [transform:translateZ(0)]"
      >
        <ul className={`flex ${BAR_HEIGHT}`}>
          {TAB_BAR.map((tab) => {
            const active = tab.key === current
            const icons = ICONS[tab.key]
            const dot = tab.key === 'activity' && activityDot
            return (
              <li key={tab.key} className="relative flex-1">
                {active && (
                  <span aria-hidden="true" className="absolute top-0 left-1/2 -translate-x-1/2 w-11 h-0.5 bg-primary-600" />
                )}
                <Link
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  title={tab.key === 'activity' ? ACTIVITY_DOT_LABEL : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 w-full h-full transition-colors ${
                    active ? 'text-primary-600' : 'text-muted hover:text-ink'
                  }`}
                >
                  <span className="relative inline-flex">
                    {/* As components/ui/Icon.tsx: colour from currentColor, no stroke on a solid glyph. */}
                    <HugeiconsIcon
                      icon={active ? icons.solid : icons.outline}
                      size={24}
                      strokeWidth={active ? undefined : 2.5}
                      aria-hidden
                      focusable={false}
                    />
                    {dot && <ActivityDot className="absolute -top-0.5 -right-0.5" />}
                  </span>
                  <span className="text-[11px] font-semibold leading-none">{tab.label}</span>
                  {dot && <span className="sr-only">{ACTIVITY_DOT_LABEL}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </>
  )
}
