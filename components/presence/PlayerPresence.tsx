'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { isStaffPath } from '@/lib/staff/path'
import { PresenceProvider } from './PresenceProvider'

/** Presence, everywhere but the staff portal: working there isn't being online as a player. */
export function PlayerPresence({ children }: { children: ReactNode }) {
  if (isStaffPath(usePathname())) return <>{children}</>
  return <PresenceProvider>{children}</PresenceProvider>
}
