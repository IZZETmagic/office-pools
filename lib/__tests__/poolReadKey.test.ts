// =============================================================
// Item 9, step 6 (part 2): the pool page's cache key.
// =============================================================
// With a read key, the cache entry is keyed on it and lives for the 15-minute
// backstop. Without one (the read failed, or migration 209 isn't applied) the
// page must behave exactly as before: the old key and the 45-second timer.
// =============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: Array<{ keyParts: string[]; revalidate: number | undefined; tags: string[] | undefined }> = []
let rpcResult: { data: unknown; error: { message: string } | null } = { data: '7.3', error: null }
let cacheEnabled = true

vi.mock('next/cache', () => ({
  unstable_cache: (_fn: unknown, keyParts: string[], opts: { revalidate?: number; tags?: string[] }) => {
    calls.push({ keyParts, revalidate: opts?.revalidate, tags: opts?.tags })
    return async () => ({ cached: true })
  },
  revalidateTag: () => {},
}))

vi.mock('@/lib/supabase/server', () => ({
  createAdminClient: () => ({
    rpc: async (name: string) => {
      expect(name).toBe('pool_read_key')
      return rpcResult
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { setting_value: cacheEnabled }, error: null }) }),
      }),
    }),
  }),
}))

const { getPoolData, POOL_CACHE_TTL_SECONDS, POOL_VERSIONED_TTL_SECONDS } = await import('@/lib/poolData')

beforeEach(() => {
  calls.length = 0
  rpcResult = { data: '7.3', error: null }
  cacheEnabled = true
})

describe('getPoolData', () => {
  it('keys the cache on the read key and keeps it for the backstop', async () => {
    await getPoolData('pool-1')
    expect(calls).toEqual([
      { keyParts: ['pool-shared-data', 'pool-1', '7.3'], revalidate: POOL_VERSIONED_TTL_SECONDS, tags: ['pool-data-pool-1'] },
    ])
    expect(POOL_VERSIONED_TTL_SECONDS).toBe(900)
  })

  it('a new key is a new cache entry', async () => {
    await getPoolData('pool-1')
    rpcResult = { data: '8.3', error: null }
    await getPoolData('pool-1')
    expect(calls.map((c) => c.keyParts[2])).toEqual(['7.3', '8.3'])
  })

  it('falls back to the old key and the 45-second timer when the key read fails', async () => {
    rpcResult = { data: null, error: { message: 'function pool_read_key does not exist' } }
    await getPoolData('pool-1')
    expect(calls).toEqual([
      { keyParts: ['pool-shared-data', 'pool-1'], revalidate: POOL_CACHE_TTL_SECONDS, tags: ['pool-data-pool-1'] },
    ])
    expect(POOL_CACHE_TTL_SECONDS).toBe(45)
  })

  it('treats a non-string answer as no key', async () => {
    rpcResult = { data: 7, error: null }
    await getPoolData('pool-1')
    expect(calls[0].keyParts).toEqual(['pool-shared-data', 'pool-1'])
  })
})
