import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DOT_FRESH_MS,
  __resetActivityDotForTests,
  publishActivityDot,
  refreshActivityDot,
  releaseActivityDot,
} from '../useActivityDot'

// The dot's store: at most one request a minute, shared by every caller, and the Activity page's own
// answer wins over the server's while the page is open.

function answer(dot: boolean) {
  return vi.fn(async () => new Response(JSON.stringify({ dot }), { status: 200 }))
}

describe('the Activity dot store', () => {
  beforeEach(() => __resetActivityDotForTests())
  afterEach(() => vi.unstubAllGlobals())

  it('asks once, then not again within a minute', async () => {
    const fetch = answer(true)
    vi.stubGlobal('fetch', fetch)
    const t = Date.now()
    await refreshActivityDot(t)
    await refreshActivityDot(t + 1_000)
    expect(fetch).toHaveBeenCalledTimes(1)
    await refreshActivityDot(Date.now() + DOT_FRESH_MS + 1)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('shares one request between callers that mount together', async () => {
    const fetch = answer(false)
    vi.stubGlobal('fetch', fetch)
    await Promise.all([refreshActivityDot(), refreshActivityDot()])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('does not ask while the Activity page owns the answer', async () => {
    const fetch = answer(true)
    vi.stubGlobal('fetch', fetch)
    publishActivityDot(false)
    await refreshActivityDot(Date.now() + DOT_FRESH_MS * 10)
    expect(fetch).not.toHaveBeenCalled()
  })

  it("keeps the page's last answer as fresh after the page closes", async () => {
    const fetch = answer(true)
    vi.stubGlobal('fetch', fetch)
    publishActivityDot(false)
    releaseActivityDot()
    await refreshActivityDot()
    expect(fetch).not.toHaveBeenCalled()
  })
})
