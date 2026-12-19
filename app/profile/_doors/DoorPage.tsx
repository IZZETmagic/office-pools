// One Profile door's page: a back arrow to the hub beside the door's title, then what it holds.
// The app's twin is the SettingsHeader every Profile sub-page opens with (a back chevron and the
// title); the arrow is the website's own from the avatar studio (app/profile/avatar/AvatarStudio.tsx).
//
// ⚠ THE BREADCRUMB IS NOT ENOUGH ON ITS OWN. "SportPool / Profile / Trophy Room" sits small in the
// header and reads as a label, not a control — Ryan, 2026-12-19: "once you go into the tiles there
// is no back navigation?". The arrow is the way out; the breadcrumb stays as the second one.

import Link from 'next/link'

import { AppHeader } from '@/components/ui/AppHeader'
import { Icon } from '@/components/ui/Icon'
import type { Door } from '@/lib/profile/doors'

export function DoorPage({
  door,
  isSuperAdmin,
  subtitle,
  children,
}: {
  door: Door
  isSuperAdmin: boolean
  /** One line under the title. Left out where the page's own first line already says it. */
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-surface-secondary">
      <AppHeader
        isSuperAdmin={isSuperAdmin}
        breadcrumbs={[{ label: 'Profile', href: '/profile' }, { label: door.title }]}
      />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="mb-5">
          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              aria-label="Back to Profile"
              className="w-9 h-9 -ml-2 shrink-0 rounded-control flex items-center justify-center text-ink hover:bg-surface-tertiary transition-colors"
            >
              <Icon name="chevron.left" size={22} weight="bold" />
            </Link>
            <h1 className="text-24 font-black text-ink">{door.title}</h1>
          </div>
          {subtitle ? <p className="text-14 text-muted mt-1 pl-9">{subtitle}</p> : null}
        </div>
        {children}
      </main>
    </div>
  )
}
