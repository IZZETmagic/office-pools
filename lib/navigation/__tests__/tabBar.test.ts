import { describe, expect, it } from 'vitest'

import { TAB_BAR, showsTabBar, tabForPath } from '../tabBar'

// Guard for the website's phone tab bar (design review Decision 20). The bar lists the app's tabs
// that exist on the website, in the app's order, and shows on those four pages ONLY.

describe('TAB_BAR', () => {
  it('is Home · Pools · Activity · Profile, in the app order', () => {
    expect(TAB_BAR.map((t) => t.label)).toEqual(['Home', 'Pools', 'Activity', 'Profile'])
  })
  it('keeps Home at /dashboard so saved links still work', () => {
    expect(TAB_BAR[0].href).toBe('/dashboard')
  })
})

describe('showsTabBar', () => {
  it.each(['/dashboard', '/pools', '/activity', '/profile', '/pools/'])('shows on %s', (path) => {
    expect(showsTabBar(path)).toBe(true)
  })

  it.each([
    // Inside a pool or a crew — the app opens these on top of the tabs.
    '/pools/abc123',
    '/pools/abc123/admin',
    '/crews/xyz',
    // Public and signed-out pages.
    '/',
    '/login',
    '/signup',
    '/join/ABCD1234',
    '/play/demo/pool',
    '/pricing',
    '/faq',
    // Admin is never a tab.
    '/admin/super',
    null,
  ])('does not show on %s', (path) => {
    expect(showsTabBar(path)).toBe(false)
  })

  it('names the current tab', () => {
    expect(tabForPath('/activity')).toBe('activity')
    expect(tabForPath('/dashboard')).toBe('home')
  })
})
