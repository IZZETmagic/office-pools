// The development-build request counter (lib/devRequestLog.ts): how a request
// becomes a key, and the one line a burst prints. Under vitest `__DEV__` is
// undefined, so `record` itself is a no-op here — which is the release-build
// behaviour, and is checked too.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { record, requestKey, summarise } from '../devRequestLog'

const BASE = 'https://ujthamlehjyubbzxbnes.supabase.co'

describe('requestKey', () => {
  it('names a table read without its filters', () => {
    expect(
      requestKey(`${BASE}/rest/v1/pool_messages?select=*&pool_id=eq.0b2f`, undefined),
    ).toBe('GET rest/pool_messages')
  })

  it('names a write and an rpc', () => {
    expect(requestKey(`${BASE}/rest/v1/pool_members?pool_id=eq.1`, 'patch')).toBe(
      'PATCH rest/pool_members',
    )
    expect(requestKey(`${BASE}/rest/v1/rpc/delete_pool_message`, 'POST')).toBe(
      'POST rpc/delete_pool_message',
    )
  })

  it('names auth and storage calls', () => {
    expect(requestKey(`${BASE}/auth/v1/user`, 'GET')).toBe('GET auth/user')
    expect(requestKey(`${BASE}/storage/v1/object/sign/banter/x.jpg`, 'POST')).toBe(
      'POST storage/object',
    )
  })

  it('folds ids out of a website API route', () => {
    expect(
      requestKey(
        'https://sportpool.io/api/pools/5e0c7a3e-1b2c-4d5e-8f90-123456789abc/league?v=2',
        undefined,
      ),
    ).toBe('GET api/pools/:id/league')
    expect(requestKey('https://sportpool.io/api/pools/abc/matchweek-picks/12', 'GET')).toBe(
      'GET api/pools/abc/matchweek-picks/:id',
    )
  })

  it('accepts a URL object and survives garbage', () => {
    expect(requestKey(new URL(`${BASE}/rest/v1/users?x=1`), 'GET')).toBe('GET rest/users')
    expect(requestKey('not a url', 'GET')).toBe('GET ?')
  })
})

describe('summarise', () => {
  it('orders by count, marks repeats, and says how long the burst took', () => {
    const byKey = new Map([
      ['GET rest/users', 4],
      ['GET rest/pool_messages', 6],
      ['GET auth/user', 1],
    ])
    expect(summarise(11, byKey, 1430)).toBe(
      '[requests] 11 in 1.4s: GET rest/pool_messages ×6, GET rest/users ×4, GET auth/user',
    )
  })

  it('names eight endpoints and counts the rest', () => {
    const byKey = new Map(Array.from({ length: 10 }, (_, i) => [`GET rest/t${i}`, 1] as const))
    const line = summarise(10, byKey, 900)
    expect(line).toMatch(/GET rest\/t7, … 2 more$/)
    expect(line).not.toMatch(/t8|t9/)
  })
})

describe('record outside a development build', () => {
  afterEach(() => vi.useRealTimers())

  it('counts and prints nothing', () => {
    vi.useFakeTimers()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    record(`${BASE}/rest/v1/users`, 'GET')
    vi.advanceTimersByTime(5000)
    expect(log).not.toHaveBeenCalled()
    log.mockRestore()
  })
})
