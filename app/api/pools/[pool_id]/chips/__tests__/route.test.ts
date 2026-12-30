// GET and PATCH /api/pools/:pool_id/chips, the admin's switch. Pinned: only an admin of the pool; the database
// is told who is signed in, whatever the request says; members are told about a real change and about nothing
// else; and a switch that moved is never reported as if it had not.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const STATE = { from: null as number | null, locked: false, next: 21 as number | null }
const h = vi.hoisted(() => ({
  role: 'admin' as string | null,
  set: null as unknown,
  state: null as unknown,
  rpc: [] as Array<{ fn: string; args: unknown }>,
  notice: vi.fn(async (_admin: unknown, _change: unknown) => [7, 8]),
  sendQueued: vi.fn((_ids: number[]) => {}),
  invalidate: vi.fn((_pool: string) => {}),
}))

vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ data: { userData: { user_id: 'boss' } }, error: null }) }))
vi.mock('@/lib/supabase/server', () => ({
  createAdminClient: () => {
    const chain: object = new Proxy({}, {
      get: (_t, verb: string) => verb === 'maybeSingle'
        ? async () => ({ data: h.role ? { role: h.role } : null, error: null })
        : () => chain,
    })
    return {
      from: () => chain,
      rpc: async (fn: string, args: unknown) => {
        h.rpc.push({ fn, args })
        const data = fn === 'league_set_pool_chips' ? h.set : h.state
        return data instanceof Error ? { data: null, error: { message: data.message } } : { data, error: null }
      },
    }
  },
}))
vi.mock('@/lib/pools/chipsNotice', () => ({ queueChipsNotice: h.notice }))
vi.mock('@/lib/notifications/sendQueued', () => ({ sendQueued: h.sendQueued }))
vi.mock('@/lib/poolData', () => ({ invalidatePoolCache: h.invalidate }))
vi.mock('@/lib/api-perf', () => ({ withPerfLogging: (_name: string, fn: unknown) => fn }))

import { GET, PATCH } from '../route'

const params = { params: Promise.resolve({ pool_id: 'p1' }) }
const patch = async (body: unknown) => {
  const res = await PATCH({ json: async () => { if (body === undefined) throw new Error('no body'); return body } } as NextRequest, params)
  return { status: res.status, body: await res.json() }
}
const get = async () => {
  const res = await GET({} as NextRequest, params)
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  h.role = 'admin'
  h.set = { ok: true, from: 21, changed: true, set_at: 'T1', set_by: 'boss' }
  h.state = { ...STATE, from: 21 }
  h.rpc = []
  h.notice.mockClear().mockResolvedValue([7, 8])
  h.sendQueued.mockClear()
  h.invalidate.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('who may', () => {
  it.each([[null], ['player']])('a %s is refused, and nothing is asked of the database', async (role) => {
    h.role = role
    expect((await get()).status).toBe(403)
    expect((await patch({ on: true })).status).toBe(403)
    expect(h.rpc).toEqual([])
  })
})

describe('reading', () => {
  it('says where the switch stands', async () => {
    expect(await get()).toEqual({ status: 200, body: { from: 21, locked: false, next: 21 } })
  })
  it('a fault is not "off"', async () => {
    h.state = new Error('gone')
    expect((await get()).status).toBe(500)
  })
})

describe('turning it', () => {
  it('turns it as whoever is signed in, then tells the others', async () => {
    expect(await patch({ on: true, userId: 'someone-else' })).toEqual({
      status: 200, body: { ok: true, told: true, chips: { from: 21, locked: false, next: 21 } },
    })
    expect(h.rpc[0]).toEqual({ fn: 'league_set_pool_chips', args: { p_pool_id: 'p1', p_on: true, p_user_id: 'boss' } })
    expect(h.notice.mock.calls[0][1]).toEqual({ poolId: 'p1', actorId: 'boss', on: true, setAt: 'T1' })
    expect(h.sendQueued).toHaveBeenCalledWith([7, 8])
    expect(h.invalidate).toHaveBeenCalledWith('p1')
  })

  it('off is told too', async () => {
    h.set = { ok: true, from: null, changed: true, set_at: 'T2', set_by: 'boss' }
    await patch({ on: false })
    expect(h.notice.mock.calls[0][1]).toEqual({ poolId: 'p1', actorId: 'boss', on: false, setAt: 'T2' })
  })

  // The first answer may have been lost, or its notice may have failed. The queue drops whoever already has it.
  it('asking for what is already so tells anybody the first try missed, as the same change', async () => {
    h.set = { ok: true, from: 21, changed: false, set_at: 'T1', set_by: 'other-admin' }
    expect((await patch({ on: true })).body.told).toBe(true)
    expect(h.notice.mock.calls.map((c) => c[1])).toEqual([{ poolId: 'p1', actorId: 'other-admin', on: true, setAt: 'T1' }])
    h.notice.mockRejectedValueOnce(new Error('queue still down'))
    expect((await patch({ on: true })).body.told).toBe(false)
  })

  it.each([
    ['chips since the pool was made', { set_at: null, set_by: null }],
    ['an admin whose account is gone', { set_at: 'T1', set_by: null }],
  ])('%s: there is no change to tell', async (_case, set) => {
    h.set = { ok: true, from: 21, changed: false, ...set }
    expect((await patch({ on: true })).body).toMatchObject({ ok: true, told: true })
    expect(h.notice).not.toHaveBeenCalled()
  })

  it('a refusal says why and how things stand, and tells nobody', async () => {
    h.set = { ok: false, reason: 'started' }
    h.state = { from: 21, locked: true, next: 22 }
    expect(await patch({ on: false })).toEqual({
      status: 409, body: { ok: false, reason: 'started', chips: { from: 21, locked: true, next: 22 } },
    })
    expect(h.notice).not.toHaveBeenCalled()
  })

  it('members who could not be told do not undo the change, and the admin hears of it', async () => {
    h.notice.mockRejectedValueOnce(new Error('queue down'))
    const r = await patch({ on: true })
    expect([r.status, r.body.ok, r.body.told]).toEqual([200, true, false])
  })

  it('a change that worked is not a failure when the read after it fails', async () => {
    h.state = new Error('gone')
    expect(await patch({ on: true })).toEqual({ status: 200, body: { ok: true, told: true, chips: null } })
  })

  it('needs to be told which way', async () => {
    for (const body of [undefined, null, {}, { on: 'yes' }]) expect((await patch(body)).status).toBe(400)
    expect(h.rpc).toEqual([])
  })

  it('a database fault changes nothing and says so', async () => {
    h.set = new Error('gone')
    expect((await patch({ on: true })).status).toBe(500)
    expect(h.notice).not.toHaveBeenCalled()
  })
})
