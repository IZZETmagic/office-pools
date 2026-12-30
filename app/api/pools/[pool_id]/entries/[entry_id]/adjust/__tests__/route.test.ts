import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({ caller: 'dana', superAdmin: false, db: null as null | { client: never } }))
vi.mock('next/server', async (real) => ({ ...(await real<typeof import('next/server')>()), after: vi.fn() }))
vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ data: { userData: { user_id: h.caller, is_super_admin: h.superAdmin } }, error: null }) }))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => h.db!.client }))
vi.mock('@/lib/notifications/composers', () => ({ COMPOSERS: {} }))
vi.mock('@/lib/notifications/outbox', () => ({ dispatch: vi.fn(), enqueue: vi.fn(async () => [1]) }))

import { fakeDb } from '@/lib/crews/__tests__/fakeDb'
import { enqueue } from '@/lib/notifications/outbox'
import { POST } from '../route'

// Made-up people. Dana runs p1, Mia plays in it, Zoe runs p2.
const KEY = '00000000-0000-4000-8000-000000000001'
type Rules = Parameters<typeof fakeDb>[2]
function world(prediction_mode = 'league_pickem', league_mode: string | null = 'pickem', rules: Rules = {}) {
  const db = fakeDb({
    pool_members: [
      { member_id: 'm-dana', pool_id: 'p1', user_id: 'dana', role: 'admin' },
      { member_id: 'm-mia', pool_id: 'p1', user_id: 'mia', role: 'player' },
      { member_id: 'm-zoe', pool_id: 'p2', user_id: 'zoe', role: 'admin' },
    ],
    pool_entries: [{ entry_id: 'e1', user_id: 'mia', retired_at: null, point_adjustment: 0, pool_members: { pool_id: 'p1', pools: { prediction_mode, league_mode } } }],
    league_entry_totals: [{ entry_id: 'e1', pool_id: 'p1', match_points: 300, bonus_points: 0, point_adjustment: 0, total_points: 300 }],
    point_adjustments: [],
  }, {}, { unique: { point_adjustments: 'id' }, ...rules })
  h.db = db as never
  return db
}
const ask = async (body: unknown, pool_id = 'p1') => {
  const res = await POST({ json: async () => body } as NextRequest, { params: Promise.resolve({ pool_id, entry_id: 'e1' }) })
  return { status: res.status, body: await res.json() }
}
const good = { amount: 50, reason: ' Won the quiz ', key: KEY }

beforeEach(() => { vi.clearAllMocks(); h.caller = 'dana'; h.superAdmin = false })

describe('a pool admin adjusts points', () => {
  it.each(['pickem', 'showdown', 'table'])('a league pool (%s): the total the leaderboard reads', async (mode) => {
    const db = world('league_pickem', mode)
    expect(await ask(good)).toEqual({ status: 200, body: { adjusted: true, but: null } })
    expect(db.tables.league_entry_totals[0]).toMatchObject({ point_adjustment: 50, total_points: 350 })
    expect(db.tables.pool_entries[0].point_adjustment).toBe(0)
    expect(db.tables.point_adjustments[0]).toMatchObject({ amount: 50, reason: 'Won the quiz', created_by: 'dana', pool_id: 'p1' })
    expect(db.rpcCalls.map((c) => c.fn)).toEqual(['league_finalize_ranks'])
    expect(enqueue).toHaveBeenCalledTimes(1)
  })

  it('a World Cup pool: where it always went', async () => {
    const db = world('full_tournament', null)
    expect((await ask(good)).status).toBe(200)
    expect(db.tables.pool_entries[0]).toMatchObject({ point_adjustment: 50, adjustment_reason: 'Won the quiz' })
    expect(db.tables.league_entry_totals[0].total_points).toBe(300)
    expect(db.rpcCalls.map((c) => c.fn)).toEqual(['lite_recalc_entry'])
  })

  it('pressed twice adds once and tells them once', async () => {
    const db = world()
    await ask(good)
    expect(await ask(good)).toEqual({ status: 409, body: { error: 'That one’s already been added.' } })
    expect(db.tables.league_entry_totals[0].total_points).toBe(350)
    expect(enqueue).toHaveBeenCalledTimes(1)
  })

  it('refuses a player, another pool’s admin, and that admin using their own pool’s address', async () => {
    const db = world()
    for (const [who, pool, status] of [['mia', 'p1', 403], ['zoe', 'p1', 403], ['zoe', 'p2', 404]] as const) {
      h.caller = who
      expect((await ask(good, pool)).status).toBe(status)
    }
    // Being a super admin makes no difference
    h.caller = 'zoe'; h.superAdmin = true
    expect((await ask(good, 'p1')).status).toBe(403)
    expect(db.tables.point_adjustments).toEqual([])
  })

  it('refuses Last Man Standing, no reason, and a number that isn’t one', async () => {
    world('league_pickem', 'last_man_standing')
    expect((await ask(good)).body.error).toBe('Last Man Standing has no points.')
    const db = world()
    for (const bad of [{ ...good, reason: ' ' }, { ...good, amount: 0 }, { ...good, amount: '50' }, { ...good, amount: 10_001 }, { ...good, key: 'x' }, null]) {
      expect((await ask(bad)).status).toBe(400)
    }
    expect(db.tables.point_adjustments).toEqual([])
  })

  it('a total that can’t be written leaves no record and tells nobody', async () => {
    const db = world('league_pickem', 'pickem', { fail: (t, op) => (t === 'league_entry_totals' && op === 'update' ? 'no' : null) })
    expect((await ask(good)).status).toBe(500)
    expect(db.tables.point_adjustments).toEqual([])
    expect(enqueue).not.toHaveBeenCalled()
  })
})
