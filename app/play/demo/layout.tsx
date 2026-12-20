import type { Metadata } from 'next'
import { DEMO_PAGE_ROBOTS } from '../searchVisibility'

export const metadata: Metadata = {
  title: 'Demo Pool',
  description: 'Try SportPool with a live demo. See how predictions, leaderboards, and scoring work for the FIFA World Cup 2026.',
  // /play hides its pages from search (../layout.tsx); the demo is marketing and opts back in.
  robots: DEMO_PAGE_ROBOTS,
}

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
