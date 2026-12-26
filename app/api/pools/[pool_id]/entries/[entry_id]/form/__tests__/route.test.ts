// GET /api/pools/:pool_id/entries/:entry_id/form — the league Form tab's numbers. The database functions
// do not ask who is calling (224), so what is pinned here is the door: your own entry in that pool and
// nobody else's, admins included, with the same 404 for every kind of "not yours"; a database fault is a
// 500, never an empty season; and a week that has not locked is not found.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  caller: 'mia',
  superAdmin: false,
  db: null as null | { client: never; rpcCalls: Array<{ fn: string; args: unknown }> },
  trophies: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({
  requireAuth: async () => ({
    data: { supabase: h.db!.client, userData: { user_id: h.caller, is_super_admin: h.superAdmin } },
    error: null,
  }),
}))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => h.db!.client }))
vi.mock('@/lib/league/readTrophies', () => ({ readFormTrophies: h.trophies }))
vi.mock('@/lib/api-perf', () => ({ withPerfLogging: (_name: string, fn: unknown) => fn }))

import { GET } from '../route'
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'

const FORM = { mode: 'showdown', depth: 'results', field: 12, weeks: [] }
const TROPHIES = { topDog: null, trophies: [] }
const WEEK = [{
  fixture: 151, result: 'winner', points: 100,
  home: { name: 'Manchester United', crestUrl: null }, away: { name: 'Arsenal', crestUrl: null },
}]

const seed = (answers: Record<string, unknown> = { league_entry_form: FORM, league_entry_form_week: WEEK }) =>
  fakeDb(
    {
      pool_members: [
        { member_id: 'm-mia', pool_id: 'p1', user_id: 'mia', role: 'admin' },
        { member_id: 'm-zed', pool_id: 'p1', user_id: 'zed', role: 'member' },
        { member_id: 'm-mia-2', pool_id: 'p2', user_id: 'mia', role: 'member' },
      ],
      pool_entries: [
        { entry_id: 'e-mia', pool_id: 'p1', member_id: 'm-mia' },
        { entry_id: 'e-zed', pool_id: 'p1', member_id: 'm-zed' },
        { entry_id: 'e-mia-2', pool_id: 'p2', member_id: 'm-mia-2' },
      ],
    },
    answers,
  ) as never

const read = async (entry: string, query = '', pool = 'p1') => {
  const req = { url: `http://test/api/pools/${pool}/entries/${entry}/form${query}` } as NextRequest
  const res = await GET(req, { params: Promise.resolve({ pool_id: pool, entry_id: entry }) })
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  h.caller = 'mia'
  h.superAdmin = false
  h.db = seed()
  h.trophies.mockReset().mockResolvedValue(TROPHIES)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('your own entry', () => {
  it('returns the season and its trophies, asked for by that pool and entry', async () => {
    expect(await read('e-mia')).toEqual({ status: 200, body: { form: FORM, trophies: TROPHIES } })
    expect(h.trophies.mock.calls.map((c) => c.slice(1, 3))).toEqual([['p1', 'e-mia']])
    expect(h.db!.rpcCalls).toEqual([{ fn: 'league_entry_form', args: { p_pool_id: 'p1', p_entry_id: 'e-mia' } }])
  })

  it('returns one week when a week is asked for, and does not read the season as well', async () => {
    // Club names go out short, once, here: the app has no copy of the rule.
    const fixtures = [{ ...WEEK[0], home: { name: 'Man United', crestUrl: null } }]
    expect(await read('e-mia', '?matchweek=16')).toEqual({ status: 200, body: { matchweek: 16, fixtures } })
    expect(h.db!.rpcCalls).toEqual([
      { fn: 'league_entry_form_week', args: { p_pool_id: 'p1', p_entry_id: 'e-mia', p_matchweek: 16 } },
    ])
    expect(h.trophies).not.toHaveBeenCalled()
  })

  it('trophies that fail to load cost the tab one card, not the season', async () => {
    h.trophies.mockRejectedValue(new Error('boom'))
    expect(await read('e-mia')).toEqual({ status: 200, body: { form: FORM, trophies: null } })
  })
})

describe('anybody else’s', () => {
  it.each([
    ['a rival in the same pool, even for its admin', 'e-zed', 'p1'],
    ['your entry in another pool', 'e-mia-2', 'p1'],
    ['an entry that does not exist', 'e-nobody', 'p1'],
    ['a pool you are not in', 'e-mia', 'p9'],
  ])('%s is a 404 and never reaches the database functions', async (_what, entry, pool) => {
    for (const query of ['', '?matchweek=16']) {
      expect(await read(entry, query, pool)).toEqual({ status: 404, body: { error: 'Not found' } })
    }
    expect(h.db!.rpcCalls).toEqual([])
    expect(h.trophies).not.toHaveBeenCalled()
  })

  it('a super admin gets no way round it', async () => {
    h.caller = 'boss'
    h.superAdmin = true
    expect((await read('e-mia')).status).toBe(404)
    expect(h.db!.rpcCalls).toEqual([])
  })
})

describe('nothing to show', () => {
  it('a game with no Form tab, or a week that has not locked, is a 404', async () => {
    h.db = seed({ league_entry_form: null, league_entry_form_week: null })
    expect((await read('e-mia')).status).toBe(404)
    expect((await read('e-mia', '?matchweek=17')).status).toBe(404)
  })

  it('a week with nothing in it is an empty list, not a 404', async () => {
    h.db = seed({ league_entry_form_week: [] })
    expect(await read('e-mia', '?matchweek=16')).toEqual({ status: 200, body: { matchweek: 16, fixtures: [] } })
  })

  it.each(['0', '-1', '1.5', 'abc', ''])('refuses matchweek=%s', async (value) => {
    expect((await read('e-mia', `?matchweek=${value}`)).status).toBe(400)
    expect(h.db!.rpcCalls).toEqual([])
  })

  it('a database fault is a 500, not an empty season', async () => {
    const broken = seed() as unknown as { client: { rpc: unknown }; rpcCalls: [] }
    broken.client.rpc = async () => ({ data: null, error: { message: 'boom' } })
    h.db = broken as never
    expect((await read('e-mia')).status).toBe(500)
    expect((await read('e-mia', '?matchweek=16')).status).toBe(500)
  })
})
