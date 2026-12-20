import type { Metadata } from 'next'
import { LANDING_PAGE_ROBOTS } from './searchVisibility'

// Every page under /play — each pool's landing page, its join page, and any
// added later — is hidden from search engines by default. See searchVisibility.ts.
export const metadata: Metadata = {
  robots: LANDING_PAGE_ROBOTS,
}

export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
