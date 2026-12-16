// /auth/callback sends someone on after a real sign-in. It used to build `${origin}${next}`, so
// `next=.evil.com` landed on sportpool.io.evil.com (second full review, R2-11). Now only a path
// on this site is followed.

import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession: async () => ({ error: null }) } }),
}))

import { GET } from '../route'

const ORIGIN = 'https://sportpool.io'
async function landing(next: string | null): Promise<URL> {
  const url = new URL(`${ORIGIN}/auth/callback`)
  url.searchParams.set('code', 'abc')
  if (next !== null) url.searchParams.set('next', next)
  const res = await GET(new Request(url))
  return new URL(res.headers.get('location') as string)
}

describe('/auth/callback stays on the site', () => {
  it.each(['.evil.com', '@evil.com', '//evil.com', 'https://evil.com', '/\\evil.com'])('next=%s → the dashboard', async (next) => {
    const to = await landing(next)
    expect(to.origin).toBe(ORIGIN)
    expect(to.pathname).toBe('/dashboard')
  })

  it('a same-site path is kept, query included', async () => {
    const to = await landing('/pools/abc?tab=leaderboard')
    expect(to.origin).toBe(ORIGIN)
    expect(`${to.pathname}${to.search}`).toBe('/pools/abc?tab=leaderboard')
  })

  it('no next → the dashboard', async () => {
    expect((await landing(null)).pathname).toBe('/dashboard')
  })
})
