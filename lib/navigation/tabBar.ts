// The website's phone tab bar — which pages it lists, and which pages it shows on
// (design review Decision 20, 2026-12-14: "A, four tabs now").
//
// ⚠ THE FOUR TOP-LEVEL PAGES ONLY, NAMED HERE. The bar shows on Home, Pools, Activity and Profile —
// the app's tabs — and on nothing else: not inside a pool or a crew (the app opens those ON TOP of
// the tabs, with a back arrow), not on the landing page, sign-in, or a public join page. A page
// added later doesn't get the bar by accident; it has to be put here. Pool pages also already pin
// three things to the bottom of a phone screen (the predictions submit bar, the admin Save bars and
// the Banter message box), which a bar would sit on top of.
//
// Results joins as a fifth tab once the website has a Results page (Decision 20, "later").
//
// PURE — guarded by __tests__/tabBar.test.ts.

export type TabKey = 'home' | 'pools' | 'activity' | 'profile'

export const TAB_BAR: ReadonlyArray<{ key: TabKey; href: string; label: string }> = [
  // The page is called Home everywhere (Decision 20); its address stays /dashboard so saved links
  // keep working.
  { key: 'home', href: '/dashboard', label: 'Home' },
  { key: 'pools', href: '/pools', label: 'Pools' },
  { key: 'activity', href: '/activity', label: 'Activity' },
  { key: 'profile', href: '/profile', label: 'Profile' },
]

/** The tab a page belongs to, or null when the page doesn't show the bar. Exact paths only. */
export function tabForPath(pathname: string | null | undefined): TabKey | null {
  if (!pathname) return null
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return TAB_BAR.find((t) => t.href === path)?.key ?? null
}

/** Whether the bar is on screen for this page (at phone width — the bar itself hides above it). */
export function showsTabBar(pathname: string | null | undefined): boolean {
  return tabForPath(pathname) !== null
}
