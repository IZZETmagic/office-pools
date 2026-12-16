// safeRedirectPath (lib/safeRedirect.ts) — second full review R2-11. Only a path on this site
// may follow a sign-in, sign-up or auth callback; everything else is the dashboard.

import { describe, expect, it } from 'vitest'
import { DEFAULT_AFTER_SIGN_IN, safeRedirectPath } from '../safeRedirect'
import { INVITE_PAGE } from '../crews/inviteLink'

describe('safeRedirectPath keeps same-site paths', () => {
  it.each([
    ['/dashboard', '/dashboard'],
    ['/pools/abc?tab=leaderboard', '/pools/abc?tab=leaderboard'],
    ['/pools/abc?tab=1#banter', '/pools/abc?tab=1#banter'],
    [INVITE_PAGE, INVITE_PAGE],
    ['  /activity  ', '/activity'],
    ['/%2F%2Fevil.com', '/%2F%2Fevil.com'], // an encoded path on THIS site, not another host
  ])('%s → %s', (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected)
  })
})

describe('safeRedirectPath refuses anything that leaves the site', () => {
  it.each([
    'https://evil.com',
    'http://evil.com/dashboard',
    '//evil.com',
    '//evil.com/dashboard',
    '/\\evil.com',
    '\\\\evil.com',
    '.evil.com',
    '@evil.com',
    'evil.com',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,hi',
    '/\tevil.com',
    '/\n/evil.com',
    '',
    '   ',
  ])('%j → the dashboard', (input) => {
    expect(safeRedirectPath(input)).toBe(DEFAULT_AFTER_SIGN_IN)
  })

  it('null and undefined fall back', () => {
    expect(safeRedirectPath(null)).toBe(DEFAULT_AFTER_SIGN_IN)
    expect(safeRedirectPath(undefined)).toBe(DEFAULT_AFTER_SIGN_IN)
  })

  it('honours a different fallback', () => {
    expect(safeRedirectPath('https://evil.com', '/pools')).toBe('/pools')
  })

  it('the callback composition stays on the origin for every refused input', () => {
    const origin = 'https://sportpool.io'
    for (const next of ['.evil.com', '@evil.com', '//evil.com', '/\\evil.com']) {
      expect(new URL(safeRedirectPath(next), origin).origin).toBe(origin)
    }
  })
})
