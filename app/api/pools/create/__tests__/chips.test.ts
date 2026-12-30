// POST /api/pools/create and Showdown chips: a new Showdown pool has them from its first matchweek, no other
// game does, and nobody is recorded as having turned them on, because nobody's rules changed.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

import { fakeDb } from '../../../../../lib/crews/__tests__/fakeDb'

const h = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ data: { userData: { user_id: 'boss' } }, error: null }) }))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => h.client }))
vi.mock('@/lib/poolRoundStates', () => ({ seedPoolRoundStates: async () => ({ error: null }) }))

import { POST } from '../route'

const FIRST_DUEL = 21
let db: ReturnType<typeof fakeDb>

beforeEach(() => {
  db = fakeDb({
    league_seasons: [{ season_id: 's1', external_provider: 'api_football', external_league_id: '39', external_season: '2026' }],
    tournaments: [{ tournament_id: 't1', external_provider: 'api_football', external_league_id: '39', external_season: '2026' }],
    league_matchweeks: [20, 21, 22].map((n) => ({
      season_id: 's1', matchweek_number: n, fixture_count: 10,
      lock_at: `9999-01-${n}T14:00:00Z`, first_kickoff_at: `9999-01-${n}T15:00:00Z`, last_kickoff_at: `9999-01-${n}T20:00:00Z`,
    })),
    users: [{ user_id: 'boss', username: 'boss' }],
  }, { league_showdown_first_matchweek_for: FIRST_DUEL })
  h.client = db.client
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

const create = async (over: Record<string, unknown>) => {
  await POST({ json: async () => ({ pool_name: 'Monday Grief', league_season_id: 's1', ...over }) } as NextRequest)
  expect(db.tables.pools, 'no pool was made').toHaveLength(1)
  return db.tables.pools[0]
}

describe('a new pool', () => {
  it('of Showdown has chips from its first duel', async () => {
    const pool = await create({ league_mode: 'showdown', league_start_matchweek: 20 })
    expect([pool.league_start_matchweek, pool.league_chips_from]).toEqual([FIRST_DUEL, FIRST_DUEL])
    expect(pool.league_chips_set_at ?? null).toBeNull()
    expect(pool.league_chips_set_by ?? null).toBeNull()
  })

  it.each(['pickem', 'last_man_standing', 'table'])('of %s has none', async (league_mode) => {
    expect((await create({ league_mode, league_start_matchweek: 20 })).league_chips_from).toBeNull()
  })
})
