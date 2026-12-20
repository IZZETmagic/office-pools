import type { Metadata } from 'next'
import { LANDING_PAGE_ROBOTS } from '@/app/play/searchVisibility'

// The TV board shows members' names like the landing page, so it is hidden from search engines the
// same way (Customize Design decision 2). /tv/demo isn't in the sitemap and inherits this too.
export const metadata: Metadata = {
  title: 'TV Leaderboard | SportPool',
  robots: LANDING_PAGE_ROBOTS,
}

export default function TVLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
