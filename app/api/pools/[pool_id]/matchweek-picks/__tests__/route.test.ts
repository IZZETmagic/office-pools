// GET /api/pools/:pool_id/matchweek-picks?matchweek=N — one matchweek's picks, through the
// same reveal gate as /bulk. Pinned: a locked week shows everyone's picks for THAT week and
// no other; an open week shows only your own, to members AND to the league pool's admin
// (who plays the pool, so does not bypass the gate); a super admin who has not joined sees
// everything; Results-depth taps are gated exactly like scorelines; retired entries are out;
// and the door is the same as /bulk's (403 for a stranger, 404 for a World Cup pool).

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  caller: 'mia',
  superAdmin: false,
  db: null as null | { client: never },
}))

vi.mock('@/lib/auth', () => ({
  requireAuth: async () => ({
    data: { supabase: h.db!.client, userData: { user_id: h.caller, is_super_admin: h.superAdmin } },
    error: null,
  }),
}))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => h.db!.client }))
vi.mock('@/lib/api-perf', () => ({ withPerfLogging: (_name: string, fn: unknown) => fn }))

import { GET } from '../route'
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'

const PAST = '2026-01-01T12:00:00Z'
const FUTURE = '2099-01-01T12:00:00Z'

const score = (entry: string, fixture: string, h_: number, a: number) => ({
  prediction_id: `${entry}-${fixture}`, entry_id: entry, fixture_id: fixture,
  predicted_home_score: h_, predicted_away_score: a, predicted_outcome: null,
})
const tap = (entry: string, fixture: string, outcome: 'home' | 'draw' | 'away') => ({
  prediction_id: `${entry}-${fixture}`, entry_id: entry, fixture_id: fixture,
  predicted_home_score: null, predicted_away_score: null, predicted_outcome: outcome,
})

function seed() {
  return fakeDb({
    pools: [
      { pool_id: 'p1', prediction_mode: 'league_pickem', prediction_deadline: FUTURE, league_season_id: 's1' },
      { pool_id: 'wc', prediction_mode: 'full_tournament', prediction_deadline: PAST, league_season_id: null },
    ],
    pool_members: [
      { member_id: 'm-mia', pool_id: 'p1', user_id: 'mia', role: 'member' },
      { member_id: 'm-ada', pool_id: 'p1', user_id: 'ada', role: 'admin' },
      { member_id: 'm-zed', pool_id: 'p1', user_id: 'zed', role: 'member' },
      { member_id: 'm-wc', pool_id: 'wc', user_id: 'mia', role: 'member' },
    ],
    pool_entries: [
      { entry_id: 'e-mia', member_id: 'm-mia', pool_id: 'p1', retired_at: null },
      { entry_id: 'e-ada', member_id: 'm-ada', pool_id: 'p1', retired_at: null },
      { entry_id: 'e-zed', member_id: 'm-zed', pool_id: 'p1', retired_at: null },
      { entry_id: 'e-gone', member_id: 'm-zed', pool_id: 'p1', retired_at: PAST },
    ],
    league_matchweeks: [
      { matchweek_id: 'mw1', season_id: 's1', matchweek_number: 1, lock_at: PAST },
      { matchweek_id: 'mw2', season_id: 's1', matchweek_number: 2, lock_at: FUTURE },
    ],
    league_fixtures: [
      { fixture_id: 'f1a', matchweek_id: 'mw1', season_id: 's1' },
      { fixture_id: 'f1b', matchweek_id: 'mw1', season_id: 's1' },
      { fixture_id: 'f2a', matchweek_id: 'mw2', season_id: 's1' },
    ],
    league_predictions: [
      score('e-mia', 'f1a', 2, 1), score('e-mia', 'f1b', 0, 0), score('e-mia', 'f2a', 1, 3),
      score('e-ada', 'f1a', 1, 1), score('e-ada', 'f2a', 2, 0),
      tap('e-zed', 'f1a', 'away'), tap('e-zed', 'f2a', 'home'),
      score('e-gone', 'f1a', 9, 9),
    ],
  }) as never
}

const read = async (matchweek: string, pool = 'p1') => {
  const req = { url: `http://test/api/pools/${pool}/matchweek-picks?matchweek=${matchweek}` } as NextRequest
  const res = await GET(req, { params: Promise.resolve({ pool_id: pool }) })
  return { status: res.status, body: await res.json() }
}
const who = (rows: Array<{ entry_id: string; match_id: string }>) =>
  rows.map((r) => `${r.entry_id}:${r.match_id}`).sort()

beforeEach(() => {
  h.caller = 'mia'
  h.superAdmin = false
  h.db = seed()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('a locked matchweek', () => {
  it("shows everyone's picks for that week, and only that week", async () => {
    const { status, body } = await read('1')
    expect(status).toBe(200)
    expect(body.locked).toBe(true)
    expect(who(body.predictions)).toEqual(['e-ada:f1a', 'e-mia:f1a', 'e-mia:f1b'])
    expect(who(body.outcomes)).toEqual(['e-zed:f1a'])
    expect(body.predictions.find((p: { entry_id: string; match_id: string }) => p.entry_id === 'e-mia' && p.match_id === 'f1a'))
      .toEqual({ entry_id: 'e-mia', match_id: 'f1a', predicted_home_score: 2, predicted_away_score: 1 })
  })

  it('leaves out a retired entry', async () => {
    const { body } = await read('1')
    expect(who(body.predictions)).not.toContain('e-gone:f1a')
  })
})

describe('an open matchweek', () => {
  it("shows a member only their own picks — a rival's tap is withheld like a scoreline", async () => {
    const { status, body } = await read('2')
    expect(status).toBe(200)
    expect(body.locked).toBe(false)
    expect(who(body.predictions)).toEqual(['e-mia:f2a'])
    expect(body.outcomes).toEqual([])
  })

  it("does not let the league pool's admin see a rival's picks early", async () => {
    h.caller = 'ada'
    const { body } = await read('2')
    expect(who(body.predictions)).toEqual(['e-ada:f2a'])
    expect(body.outcomes).toEqual([])
  })

  it('shows everything to a super admin who has not joined the pool', async () => {
    h.caller = 'support'
    h.superAdmin = true
    const { status, body } = await read('2')
    expect(status).toBe(200)
    expect(who(body.predictions)).toEqual(['e-ada:f2a', 'e-mia:f2a'])
    expect(who(body.outcomes)).toEqual(['e-zed:f2a'])
  })
})

describe('the door', () => {
  it('refuses someone who is not in the pool', async () => {
    h.caller = 'stranger'
    expect((await read('1')).status).toBe(403)
  })

  it('needs a matchweek', async () => {
    expect((await read('')).status).toBe(400)
    expect((await read('0')).status).toBe(400)
    expect((await read('two')).status).toBe(400)
  })

  it('is for league pools only', async () => {
    expect((await read('1', 'wc')).status).toBe(404)
  })

  it('says so when the season has no such matchweek', async () => {
    expect((await read('99')).status).toBe(404)
  })
})
