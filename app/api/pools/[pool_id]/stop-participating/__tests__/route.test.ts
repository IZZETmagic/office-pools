// POST /api/pools/:pool_id/stop-participating — retire your entries, and the pool re-ranks.
// Pinned: the re-rank happens HERE, on the server, after the entries are retired (until
// 2026-12-08 nothing re-ranked: the website never asked and the app's relative fetch never
// arrived); nothing retired means nothing to re-rank; a failed re-rank is logged, not reported
// as a failed stop; a failed retire re-ranks nothing; and a non-member is not found.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  caller: 'boss',
  db: null as null | { client: never; tables: Record<string, Array<Record<string, unknown>>> },
  retire: { retired: 2, entryIds: ['e1', 'e2'], error: null as string | null },
  order: [] as string[],
}))

vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ data: { userData: { user_id: h.caller } }, error: null }) }))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => h.db!.client }))
vi.mock('@/lib/entries/retire', () => ({
  retireEntries: vi.fn(async () => { h.order.push('retire'); return h.retire }),
}))
vi.mock('@/lib/scoring', () => ({
  recalculatePool: vi.fn(async () => { h.order.push('rerank'); return { success: true } }),
}))

import { POST } from '../route'
import { retireEntries } from '@/lib/entries/retire'
import { recalculatePool } from '@/lib/scoring'
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'

const stop = async () => {
  const res = await POST({} as NextRequest, { params: Promise.resolve({ pool_id: 'p1' }) })
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  h.caller = 'boss'
  h.db = fakeDb({ pool_members: [{ member_id: 'm-boss', pool_id: 'p1', user_id: 'boss', role: 'admin' }] }) as never
  h.retire = { retired: 2, entryIds: ['e1', 'e2'], error: null }
  h.order = []
  vi.mocked(retireEntries).mockClear()
  vi.mocked(recalculatePool).mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('stopping participation re-ranks the pool on the server', () => {
  it('retires the entries, then re-ranks this pool', async () => {
    expect(await stop()).toEqual({ status: 200, body: { removed_entries: 2 } })
    expect(recalculatePool).toHaveBeenCalledWith({ poolId: 'p1' })
    expect(h.order).toEqual(['retire', 'rerank'])
  })

  it('nothing retired, nothing to re-rank', async () => {
    h.retire = { retired: 0, entryIds: [], error: null }
    expect(await stop()).toEqual({ status: 200, body: { removed_entries: 0 } })
    expect(recalculatePool).not.toHaveBeenCalled()
  })

  it('a failed re-rank is logged, not reported — the entries ARE retired', async () => {
    vi.mocked(recalculatePool).mockResolvedValueOnce({ success: false, error: 'boom' } as never)
    expect(await stop()).toEqual({ status: 200, body: { removed_entries: 2 } })
    expect(console.error).toHaveBeenCalled()
  })

  it('a failed retire re-ranks nothing', async () => {
    h.retire = { retired: 0, entryIds: [], error: 'db down' }
    expect((await stop()).status).toBe(500)
    expect(recalculatePool).not.toHaveBeenCalled()
  })

  it('a non-member is not found, and nothing is retired or re-ranked', async () => {
    h.caller = 'stranger'
    expect((await stop()).status).toBe(404)
    expect(retireEntries).not.toHaveBeenCalled()
    expect(recalculatePool).not.toHaveBeenCalled()
  })
})
