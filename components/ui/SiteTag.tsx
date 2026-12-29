'use client'

import { GoogleTagManager } from '@next/third-parties/google'
import { usePathname } from 'next/navigation'
import { isStaffPath } from '@/lib/staff/path'

/** The Google tag, everywhere but the staff portal: its addresses carry people's and pools' ids. */
export function SiteTag({ gtmId }: { gtmId: string }) {
  if (isStaffPath(usePathname())) return null
  return <GoogleTagManager gtmId={gtmId} />
}
