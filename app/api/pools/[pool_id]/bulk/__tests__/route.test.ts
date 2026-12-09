// GET /api/pools/:pool_id/bulk — a LEAGUE pool's path (2026-12-09, recommendation 4 step 4).
// Pinned: a league pool never touches the World Cup tables or the cache switch, and reads the
// pool once; its picks go through the same reveal gate as before — an open week's rival picks
// (scorelines AND taps) are withheld from a member and from the league pool's admin, a super
// admin who has not joined sees everything; a retired entry is out; and the door still refuses
// a stranger. The response keeps the `outcomes` key older app builds read.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  caller: 'mia',
  superAdmin: false,
  db: null as null | { client: never },
  tablesRead: [] as string[],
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
  const db = fakeDb({
    pools: [
      { pool_id: 'p1', prediction_mode: 'league_pickem', prediction_deadline: FUTURE, tournament_id: 't-wc', league_season_id: 's1' },
    ],
    pool_members: [
      { member_id: 'm-mia', pool_id: 'p1', user_id: 'mia', role: 'member' },
      { member_id: 'm-ada', pool_id: 'p1', user_id: 'ada', role: 'admin' },
      { member_id: 'm-zed', pool_id: 'p1', user_id: 'zed', role: 'member' },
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
      { fixture_id: 'f2a', matchweek_id: 'mw2', season_id: 's1' },
    ],
    league_predictions: [
      score('e-mia', 'f1a', 2, 1), score('e-mia', 'f2a', 1, 3),
      score('e-ada', 'f1a', 1, 1), score('e-ada', 'f2a', 2, 0),
      tap('e-zed', 'f1a', 'away'), tap('e-zed', 'f2a', 'home'),
      score('e-gone', 'f1a', 9, 9),
    ],
    league_match_scores: [
      { entry_id: 'e-mia', fixture_id: 'f1a', pool_id: 'p1', fixture_number: 1, score_type: 'exact', total_points: 5 },
      { entry_id: 'e-gone', fixture_id: 'f1a', pool_id: 'p1', fixture_number: 1, score_type: 'miss', total_points: 0 },
    ],
  }) as unknown as { client: { from: (t: string) => unknown } }
  // Record every table the route reads, through the one client both paths share.
  const from = db.client.from.bind(db.client)
  db.client.from = (t: string) => {
    h.tablesRead.push(t)
    return from(t)
  }
  return db as never
}

const read = async (pool = 'p1') => {
  const req = { url: `http://test/api/pools/${pool}/bulk` } as NextRequest
  const res = await GET(req, { params: Promise.resolve({ pool_id: pool }) })
  return { status: res.status, body: await res.json() }
}
const who = (rows: Array<{ entry_id: string; match_id: string }>) =>
  rows.map((r) => `${r.entry_id}:${r.match_id}`).sort()

beforeEach(() => {
  h.caller = 'mia'
  h.superAdmin = false
  h.tablesRead = []
  h.db = seed()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('what a league pool reads', () => {
  it('never touches the World Cup tables or the cache switch, and reads the pool once', async () => {
    const { status } = await read()
    expect(status).toBe(200)
    for (const t of ['predictions', 'match_scores', 'shadow_match_scores', 'matches', 'pool_round_states', 'sync_settings']) {
      expect(h.tablesRead).not.toContain(t)
    }
    expect(h.tablesRead.filter((t) => t === 'pools')).toHaveLength(1)
  })
})

describe('the reveal gate, unchanged', () => {
  it("shows a member everyone's locked-week picks but only their own open-week ones", async () => {
    const { body } = await read()
    expect(who(body.predictions)).toEqual(['e-ada:f1a', 'e-mia:f1a', 'e-mia:f2a'])
    expect(who(body.outcomes)).toEqual(['e-zed:f1a'])
  })

  it("does not let the league pool's admin see a rival's open-week picks", async () => {
    h.caller = 'ada'
    const { body } = await read()
    expect(who(body.predictions)).toEqual(['e-ada:f1a', 'e-ada:f2a', 'e-mia:f1a'])
    expect(who(body.outcomes)).toEqual(['e-zed:f1a'])
  })

  it('shows everything to a super admin who has not joined the pool', async () => {
    h.caller = 'support'
    h.superAdmin = true
    const { status, body } = await read()
    expect(status).toBe(200)
    expect(who(body.predictions)).toEqual(['e-ada:f1a', 'e-ada:f2a', 'e-mia:f1a', 'e-mia:f2a'])
    expect(who(body.outcomes)).toEqual(['e-zed:f1a', 'e-zed:f2a'])
  })

  it('leaves out a retired entry, from picks and from scores', async () => {
    h.caller = 'support'
    h.superAdmin = true
    const { body } = await read()
    expect(who(body.predictions).some((k) => k.startsWith('e-gone'))).toBe(false)
    expect(body.matchScores.map((s: { entry_id: string }) => s.entry_id)).toEqual(['e-mia'])
  })
})

describe('the response shape older app builds read', () => {
  it('keeps predictions, matchScores and outcomes', async () => {
    const { body } = await read()
    expect(Object.keys(body).sort()).toEqual(['matchScores', 'outcomes', 'predictions'])
  })
})

describe('the door', () => {
  it('refuses someone who is not in the pool', async () => {
    h.caller = 'stranger'
    expect((await read()).status).toBe(403)
  })
})
