// GET /api/me/trophies. The reader does not ask who is calling, so the door does: the subject is always the
// signed-in member, and a fault is a 500, never an empty shelf.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ signedIn: true, read: vi.fn() }))

vi.mock('@/lib/auth', () => ({
  requireAuth: async () =>
    h.signedIn
      ? { data: { userData: { user_id: 'mia' } }, error: null }
      : { data: null, error: Response.json({ error: 'Unauthorized' }, { status: 401 }) },
}))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => 'admin' }))
vi.mock('@/lib/api-perf', () => ({ withPerfLogging: (_name: string, fn: unknown) => fn }))
vi.mock('@/lib/league/readTrophies', () => ({ readRoomTrophies: h.read }))

import { GET } from '../route'

const get = async () => {
  const res = await (GET as unknown as () => Promise<Response>)()
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  h.signedIn = true
  h.read.mockReset().mockResolvedValue([{ id: 'on_fire' }])
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('your trophies', () => {
  it('are the caller’s own', async () => {
    expect(await get()).toEqual({ status: 200, body: { trophies: [{ id: 'on_fire' }] } })
    expect(h.read.mock.calls).toEqual([['admin', 'mia']])
  })

  it('are read for nobody who is not signed in', async () => {
    h.signedIn = false
    expect((await get()).status).toBe(401)
    expect(h.read).not.toHaveBeenCalled()
  })

  it('are a 500 when they cannot be read, not an empty shelf', async () => {
    h.read.mockRejectedValue(new Error('boom'))
    expect((await get()).status).toBe(500)
  })
})
