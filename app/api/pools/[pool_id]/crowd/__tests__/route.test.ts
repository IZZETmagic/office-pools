// GET /api/pools/:pool_id/crowd — a database error is an error, not "no crowd figures".
// Pinned: a failed read answers 500 and is NOT cached, so the next request reads again (it
// used to drop the error, return [] and cache that for 45 s for everyone in the pool); a good
// read is cached and shared; a non-member is refused before anything is read.
//
// `unstable_cache` is faked with Next's relevant behaviour: it keeps what a read RETURNS and
// keeps nothing when the read throws.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  caller: 'mia',
  db: null as null | { client: never },
  rpc: [] as Array<{ data: unknown; error: { message: string } | null }>,
  rpcCalls: 0,
  cache: new Map<string, unknown>(),
  cacheOn: true,
}))

vi.mock('@/lib/auth', () => ({
  requireAuth: async () => ({ data: { supabase: h.db!.client, userData: { user_id: h.caller, is_super_admin: false } }, error: null }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createAdminClient: () => ({
    rpc: async () => { h.rpcCalls++; return h.rpc.shift() ?? { data: [], error: null } },
  }),
}))
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => Promise<unknown>, keyParts: string[]) => async () => {
    const k = keyParts.join('|')
    if (h.cache.has(k)) return h.cache.get(k)
    const v = await fn() // a throw leaves the cache untouched, as in Next
    h.cache.set(k, v)
    return v
  },
}))
vi.mock('@/lib/poolData', () => ({
  POOL_CACHE_TTL_SECONDS: 45,
  poolBulkCacheTag: (id: string) => `pool-bulk-${id}`,
  isPoolCacheEnabled: async () => h.cacheOn,
}))
vi.mock('@/lib/api-perf', () => ({ withPerfLogging: (_name: string, fn: unknown) => fn }))

import { GET } from '../route'
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'

const ROW = { match_id: 'm1', home_pct: 50, draw_pct: 25, away_pct: 25 }

const read = async () => {
  const res = await GET({} as NextRequest, { params: Promise.resolve({ pool_id: 'p1' }) })
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  h.caller = 'mia'
  h.db = fakeDb({ pool_members: [{ member_id: 'm-mia', pool_id: 'p1', user_id: 'mia' }] }) as never
  h.rpc = []
  h.rpcCalls = 0
  h.cache = new Map()
  h.cacheOn = true
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('a failed read is not cached as "no figures"', () => {
  it('answers 500, and the next request reads again and gets the figures', async () => {
    h.rpc = [{ data: null, error: { message: 'canceling statement due to statement timeout' } }, { data: [ROW], error: null }]
    expect((await read()).status).toBe(500)
    expect(await read()).toEqual({ status: 200, body: { aggregate: [ROW] } })
    expect(h.rpcCalls).toBe(2)
  })

  it('fails the same way with the cache switched off', async () => {
    h.cacheOn = false
    h.rpc = [{ data: null, error: { message: 'boom' } }]
    expect((await read()).status).toBe(500)
  })
})

describe('a good read', () => {
  it('is cached and shared', async () => {
    h.rpc = [{ data: [ROW], error: null }]
    expect(await read()).toEqual({ status: 200, body: { aggregate: [ROW] } })
    expect(await read()).toEqual({ status: 200, body: { aggregate: [ROW] } })
    expect(h.rpcCalls).toBe(1)
  })

  it('an empty pool is an empty answer, not an error', async () => {
    h.rpc = [{ data: null, error: null }]
    expect(await read()).toEqual({ status: 200, body: { aggregate: [] } })
  })
})

describe('who can read it', () => {
  it('a non-member is refused before anything is read', async () => {
    h.caller = 'stranger'
    expect((await read()).status).toBe(403)
    expect(h.rpcCalls).toBe(0)
  })
})
