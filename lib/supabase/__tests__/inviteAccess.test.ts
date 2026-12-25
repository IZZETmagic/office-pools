// The proxy and invites: /join/CODE opens without an account, everything it guarded before still asks
// for one, and someone already signed in who lands on sign-up goes on to the invite.

import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ user: null as { email: string } | null }))
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: auth.user } }) } }),
}))

import { updateSession } from '../middleware'

const ORIGIN = 'https://sportpool.io'
async function landing(path: string): Promise<string | null> {
  const res = await updateSession(new NextRequest(`${ORIGIN}${path}`))
  const to = res.headers.get('location')
  if (!to) return null
  expect(new URL(to).origin).toBe(ORIGIN)
  return new URL(to).pathname + new URL(to).search
}

describe('signed out', () => {
  beforeEach(() => void (auth.user = null))

  it('the invite and its picture open', async () => {
    expect(await landing('/join/ABC123')).toBeNull()
    expect(await landing('/join/ABC123/opengraph-image')).toBeNull()
  })

  it.each(['/dashboard', '/pools', '/pools/abc', '/profile', '/crews/abc'])('%s still asks for an account', async (path) => {
    expect(await landing(path)).toBe(`/login?redirectTo=${encodeURIComponent(path)}`)
  })
})

describe('signed in', () => {
  beforeEach(() => void (auth.user = { email: 'someone@example.com' }))

  it.each(['/signup', '/login'])('%s on the way to an invite goes on to it', async (page) => {
    expect(await landing(`${page}?redirectTo=${encodeURIComponent('/join/ABC123')}`)).toBe('/join/ABC123')
  })

  it.each(['/', '/login', '/signup', '/login?redirectTo=https%3A%2F%2Fevil.com', '/login?redirectTo=%2F%2Fevil.com'])('%s goes to the dashboard', async (path) => {
    expect(await landing(path)).toBe('/dashboard')
  })

  it('the invite opens', async () => {
    expect(await landing('/join/ABC123')).toBeNull()
  })
})
