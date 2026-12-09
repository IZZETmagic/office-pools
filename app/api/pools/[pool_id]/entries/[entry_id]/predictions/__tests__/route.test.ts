// GET /api/pools/:pool_id/entries/:entry_id/predictions — one entry's picks, through the reveal
// gate. Since 2026-12-08 it is the only way the website's Results switcher, spectator sheets,
// entries list and the admin's "View predictions" read an entry (recommendation 4, step 2), so
// its door and its gate are pinned here: a rival's World Cup entry only after the deadline; your
// own at any time; a World Cup pool's admin in full; a league entry one LOCKED matchweek at a
// time, taps included, for the league admin too; a super admin who has not joined in full (as
// /bulk allowed); a stranger not at all.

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

const wcPick = (entry: string, match: string) => ({
  prediction_id: `${entry}-${match}`, entry_id: entry, match_id: match,
  predicted_home_score: 1, predicted_away_score: 0, predicted_home_pso: null, predicted_away_pso: null,
  predicted_winner_team_id: null,
})
const leagueScore = (entry: string, fixture: string) => ({
  prediction_id: `${entry}-${fixture}`, entry_id: entry, fixture_id: fixture,
  predicted_home_score: 2, predicted_away_score: 1, predicted_outcome: null,
})
const leagueTap = (entry: string, fixture: string) => ({
  prediction_id: `${entry}-${fixture}`, entry_id: entry, fixture_id: fixture,
  predicted_home_score: null, predicted_away_score: null, predicted_outcome: 'draw',
})
const user = (id: string) => ({ user_id: id, username: id, full_name: id.toUpperCase() })

function seed(wcDeadline: string) {
  return fakeDb({
    pools: [
      { pool_id: 'wc', tournament_id: 't1', prediction_mode: 'full_tournament', prediction_deadline: wcDeadline, league_season_id: null },
      { pool_id: 'lg', tournament_id: null, prediction_mode: 'league_pickem', prediction_deadline: FUTURE, league_season_id: 's1' },
    ],
    pool_members: [
      { member_id: 'wm-mia', pool_id: 'wc', user_id: 'mia', role: 'member', users: user('mia') },
      { member_id: 'wm-ada', pool_id: 'wc', user_id: 'ada', role: 'admin', users: user('ada') },
      { member_id: 'wm-zed', pool_id: 'wc', user_id: 'zed', role: 'member', users: user('zed') },
      { member_id: 'lm-mia', pool_id: 'lg', user_id: 'mia', role: 'member', users: user('mia') },
      { member_id: 'lm-ada', pool_id: 'lg', user_id: 'ada', role: 'admin', users: user('ada') },
      { member_id: 'lm-zed', pool_id: 'lg', user_id: 'zed', role: 'member', users: user('zed') },
    ],
    pool_entries: [
      { entry_id: 'w-mia', member_id: 'wm-mia', pool_id: 'wc', entry_name: 'Mia', entry_number: 1 },
      { entry_id: 'w-zed', member_id: 'wm-zed', pool_id: 'wc', entry_name: 'Zed', entry_number: 1 },
      { entry_id: 'l-mia', member_id: 'lm-mia', pool_id: 'lg', entry_name: 'Mia', entry_number: 1 },
      { entry_id: 'l-zed', member_id: 'lm-zed', pool_id: 'lg', entry_name: 'Zed', entry_number: 1 },
    ],
    predictions: [wcPick('w-zed', 'm1'), wcPick('w-zed', 'm2'), wcPick('w-mia', 'm1')],
    league_matchweeks: [
      { matchweek_id: 'mw1', season_id: 's1', matchweek_number: 1, lock_at: PAST },
      { matchweek_id: 'mw2', season_id: 's1', matchweek_number: 2, lock_at: FUTURE },
    ],
    league_fixtures: [
      { fixture_id: 'f1', matchweek_id: 'mw1', season_id: 's1' },
      { fixture_id: 'f2', matchweek_id: 'mw2', season_id: 's1' },
    ],
    league_predictions: [leagueScore('l-zed', 'f1'), leagueTap('l-zed', 'f2'), leagueTap('l-mia', 'f2')],
  }) as never
}

const read = async (pool: string, entry: string) => {
  const res = await GET({} as NextRequest, { params: Promise.resolve({ pool_id: pool, entry_id: entry }) })
  return { status: res.status, body: await res.json() }
}
const ids = (rows: Array<{ match_id: string }> | undefined) => (rows ?? []).map((r) => r.match_id).sort()

beforeEach(() => {
  h.caller = 'mia'
  h.superAdmin = false
  h.db = seed(PAST)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('a World Cup entry', () => {
  it("shows a rival's whole entry once the deadline has passed", async () => {
    const { status, body } = await read('wc', 'w-zed')
    expect(status).toBe(200)
    expect(ids(body.predictions)).toEqual(['m1', 'm2'])
  })

  it("withholds a rival's entry before the deadline, as locked", async () => {
    h.db = seed(FUTURE)
    expect(await read('wc', 'w-zed')).toMatchObject({ status: 403, body: { locked: true } })
  })

  it('shows your own entry before the deadline', async () => {
    h.db = seed(FUTURE)
    const { status, body } = await read('wc', 'w-mia')
    expect(status).toBe(200)
    expect(ids(body.predictions)).toEqual(['m1'])
  })

  it("shows the pool admin a member's entry before the deadline", async () => {
    h.db = seed(FUTURE)
    h.caller = 'ada'
    expect(ids((await read('wc', 'w-zed')).body.predictions)).toEqual(['m1', 'm2'])
  })
})

describe('a league entry', () => {
  it('shows a rival only the matchweeks that have locked', async () => {
    const { status, body } = await read('lg', 'l-zed')
    expect(status).toBe(200)
    expect(ids(body.predictions)).toEqual(['f1'])
    expect(body.outcomes).toEqual([])
  })

  it("does not let the league pool's admin see an open week early — a tap included", async () => {
    h.caller = 'ada'
    const { body } = await read('lg', 'l-zed')
    expect(ids(body.predictions)).toEqual(['f1'])
    expect(body.outcomes).toEqual([])
  })

  it('shows your own taps for the open week', async () => {
    const { body } = await read('lg', 'l-mia')
    expect(body.outcomes).toEqual([{ match_id: 'f2', outcome: 'draw' }])
  })
})

describe('the door', () => {
  it('lets a super admin who has not joined read the whole entry, as /bulk did', async () => {
    h.caller = 'support'
    h.superAdmin = true
    h.db = seed(FUTURE)
    const wc = await read('wc', 'w-zed')
    expect(wc.status).toBe(200)
    expect(ids(wc.body.predictions)).toEqual(['m1', 'm2'])
    const lg = await read('lg', 'l-zed')
    expect(ids(lg.body.predictions)).toEqual(['f1'])
    expect(lg.body.outcomes).toEqual([{ match_id: 'f2', outcome: 'draw' }])
  })

  it('refuses someone who is not in the pool, and not as "locked"', async () => {
    h.caller = 'stranger'
    const { status, body } = await read('wc', 'w-zed')
    expect(status).toBe(403)
    expect(body.locked).toBeUndefined()
  })

  it("will not read another pool's entry through this pool", async () => {
    expect((await read('wc', 'l-zed')).status).toBe(404)
  })
})
