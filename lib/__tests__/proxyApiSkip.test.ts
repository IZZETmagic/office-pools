// The proxy skips its own Auth lookup on API routes ONLY where the tester gate
// is off (2026-12-09, recommendation 11). Pinned: production skips `/api/*` and
// nothing else; anywhere the gate is armed, `/api/*` still runs through the
// proxy so an uninvited account still gets the gate's 403; and the skip can't
// be reached by a path that merely starts with "api".

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { proxySkipsApiRoute } from '../proxyApiSkip'

const ALLOW = 'sam@example.com,@sportpool.io'

describe('production', () => {
  it('skips API routes', () => {
    expect(proxySkipsApiRoute('/api/pools/p1/bulk', 'production', undefined)).toBe(true)
    expect(proxySkipsApiRoute('/api/activity', 'production', ALLOW)).toBe(true)
  })

  it('never skips a page', () => {
    for (const p of ['/', '/login', '/dashboard', '/pools/p1', '/profile', '/apiary', '/api']) {
      expect(proxySkipsApiRoute(p, 'production', undefined)).toBe(false)
    }
  })
})

describe('wherever the tester gate is armed', () => {
  it('keeps API routes in the proxy on a preview with an allowlist', () => {
    expect(proxySkipsApiRoute('/api/pools/p1/bulk', 'preview', ALLOW)).toBe(false)
  })

  it('keeps API routes in the proxy in local dev with an allowlist', () => {
    expect(proxySkipsApiRoute('/api/activity', undefined, ALLOW)).toBe(false)
  })

  it('skips on a preview with no allowlist, where the gate is off anyway', () => {
    expect(proxySkipsApiRoute('/api/activity', 'preview', '')).toBe(true)
  })
})

describe('proxy.ts', () => {
  const src = readFileSync(resolve(process.cwd(), 'proxy.ts'), 'utf8')
  const body = src.slice(src.indexOf('export async function proxy'))

  it('checks the design harness BEFORE the API skip, so the 404 never depends on it', () => {
    expect(body.indexOf('isBlockedHarnessPath')).toBeGreaterThan(-1)
    expect(body.indexOf('isBlockedHarnessPath')).toBeLessThan(body.indexOf('proxySkipsApiRoute'))
  })

  it('decides the skip from the server environment, not from the request', () => {
    expect(body).toMatch(/proxySkipsApiRoute\(request\.nextUrl\.pathname, process\.env\.VERCEL_ENV, process\.env\.TESTER_ALLOWLIST\)/)
  })
})
