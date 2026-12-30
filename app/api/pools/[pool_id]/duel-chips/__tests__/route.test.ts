// GET and POST /api/pools/:pool_id/duel-chips. Pinned: a stranger gets nothing; the signed-in person is who the
// database is told is playing, whatever the request says; every refusal comes back with its reason and the
// chips as they now stand; and a chip that was played is never reported as failed.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  member: true,
  answer: { data: { ok: true }, error: null } as { data: unknown; error: { message: string } | null },
  rpc: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  read: { chips: { startsAt: 1, played: [] }, error: null } as { chips: unknown; error: string | null },
}))

vi.mock('@/lib/auth', () => ({
  requireAuth: async () => {
    const chain: object = new Proxy({}, {
      get: (_t, verb: string) => verb === 'maybeSingle'
        ? async () => ({ data: h.member ? { member_id: 'm1' } : null, error: null })
        : () => chain,
    })
    return { data: { supabase: { from: () => chain }, userData: { user_id: 'mia' } }, error: null }
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createAdminClient: () => ({ rpc: async (fn: string, args: Record<string, unknown>) => { h.rpc.push({ fn, args }); return h.answer } }),
}))
vi.mock('@/lib/league/readDuelChips', () => ({ readDuelChips: async () => h.read }))
vi.mock('@/lib/api-perf', () => ({ withPerfLogging: (_name: string, fn: unknown) => fn }))

import { GET, POST } from '../route'

const DUEL = '11111111-1111-4111-8111-111111111111'
const ENTRY = '22222222-2222-4222-8222-222222222222'
const params = { params: Promise.resolve({ pool_id: '33333333-3333-4333-8333-333333333333' }) }
const post = async (body: unknown) => {
  const res = await POST({ json: async () => { if (body === undefined) throw new Error('no body'); return body } } as NextRequest, params)
  return { status: res.status, body: await res.json() }
}
const get = async () => {
  const res = await GET({} as NextRequest, params)
  return { status: res.status, body: await res.json() }
}
const stakes = { duelId: DUEL, entryId: ENTRY, chip: 'stakes' }

beforeEach(() => {
  h.member = true
  h.answer = { data: { ok: true }, error: null }
  h.rpc = []
  h.read = { chips: { startsAt: 1, played: [] }, error: null }
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('reading', () => {
  it('gives a member the pool’s chips', async () => {
    expect(await get()).toEqual({ status: 200, body: h.read.chips })
  })
  it('a stranger is refused, and a fault is not "no chips"', async () => {
    h.member = false
    expect((await get()).status).toBe(403)
    h.member = true
    h.read = { chips: { startsAt: null, played: [] }, error: 'gone' }
    expect((await get()).status).toBe(500)
  })
})

describe('playing', () => {
  it('tells the database who is signed in, not who the request says', async () => {
    expect(await post({ ...stakes, userId: 'someone-else' })).toEqual({ status: 200, body: { ok: true, chips: h.read.chips } })
    expect(h.rpc).toEqual([{
      fn: 'league_play_duel_chip',
      args: { p_duel_id: DUEL, p_entry_id: ENTRY, p_user_id: 'mia', p_chip: 'stakes', p_fixture_number: null },
    }])
  })
  it('passes on the called-out match', async () => {
    await post({ ...stakes, chip: 'call', fixtureNumber: 194 })
    expect(h.rpc[0].args).toMatchObject({ p_chip: 'call', p_fixture_number: 194 })
  })
  it.each(['closed', 'already_played', 'match_taken', 'needs_four', 'used_this_half'])('refused: %s', async (reason) => {
    h.answer = { data: { ok: false, reason }, error: null }
    expect(await post(stakes)).toEqual({ status: 409, body: { ok: false, reason, chips: h.read.chips } })
  })
  it('somebody else’s entry', async () => {
    h.answer = { data: { ok: false, reason: 'not_your_entry' }, error: null }
    expect((await post(stakes)).status).toBe(403)
  })
  it('a stranger never reaches the database', async () => {
    h.member = false
    expect((await post(stakes)).status).toBe(403)
    expect(h.rpc).toEqual([])
  })
  it.each([
    undefined, null, {}, { ...stakes, chip: 'gauntlet' }, { ...stakes, duelId: 'x' }, { ...stakes, entryId: 7 },
    { ...stakes, chip: 'call', fixtureNumber: '194' }, { ...stakes, chip: 'call', fixtureNumber: 1.5 },
  ])('nonsense is turned away: %j', async (body) => {
    expect((await post(body)).status).toBe(400)
    expect(h.rpc).toEqual([])
  })
  it('a database fault is not a refusal', async () => {
    h.answer = { data: null, error: { message: 'gone' } }
    expect((await post(stakes)).status).toBe(500)
  })
  it('played, but the list could not be read back: it still worked', async () => {
    h.read = { chips: { startsAt: null, played: [] }, error: 'gone' }
    expect(await post(stakes)).toEqual({ status: 200, body: { ok: true, chips: null } })
  })
})
