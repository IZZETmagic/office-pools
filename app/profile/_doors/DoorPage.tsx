// One Profile door's page: the header with "Profile › <door>" as its way back, the door's title,
// and what it holds. The app's twin is the SettingsHeader every Profile sub-page opens with.

import { AppHeader } from '@/components/ui/AppHeader'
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
          <h1 className="text-24 font-black text-ink">{door.title}</h1>
          {subtitle ? <p className="text-14 text-muted mt-1">{subtitle}</p> : null}
        </div>
        {children}
      </main>
    </div>
  )
}
