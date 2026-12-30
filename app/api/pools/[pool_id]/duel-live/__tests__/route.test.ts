// GET /api/pools/:pool_id/duel-live?matchweek=N with chips. Pinned: a pool without chips answers exactly as it
// did and asks for nothing more; with chips, each side's number is its DUEL score, so an app that knows nothing
// about chips still shows the right header; a week whose picks are still open gives nothing away.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const PAST = '2026-01-01T12:00:00Z'
const FUTURE = '2099-01-01T12:00:00Z'
const h = vi.hoisted(() => ({
  chipsFrom: null as number | null,
  lockAt: '',
  scores: {} as Record<string, unknown>,
  asked: [] as string[],
}))

vi.mock('@/lib/auth', () => ({
  requireAuth: async () => ({ data: { supabase: table(), userData: { user_id: 'mia' } }, error: null }),
}))
const rows: Record<string, () => unknown> = {
  pool_members: () => ({ member_id: 'm1' }),
  pools: () => ({ pool_id: 'p1', league_season_id: 's1', league_mode: 'showdown', league_chips_from: h.chipsFrom }),
  league_matchweeks: () => ({ matchweek_id: 'mw20', lock_at: h.lockAt }),
  league_fixtures: () => [],
}
function table() {
  return {
    from: (name: string) => {
      const answer = { data: rows[name](), error: null }
      const chain: object = new Proxy({}, {
        get: (_t, verb: string) => verb === 'then'
          ? (ok: (v: unknown) => unknown) => Promise.resolve(answer).then(ok)
          : verb === 'maybeSingle' ? async () => answer : () => chain,
      })
      return chain
    },
  }
}
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => table() }))
vi.mock('@/lib/league/duels', () => ({
  readMatchweekPoints: async () => ({ points: new Map([['a', 300], ['b', 200], ['c', 150]]), perFixture: new Map(), error: null }),
}))
vi.mock('@/lib/league/readDuelChips', () => ({
  readDuelScores: async () => { h.asked.push('scores'); return h.scores },
}))

import { GET } from '../route'

const read = async () => {
  const res = await GET(new Request('http://x/api?matchweek=20'), { params: Promise.resolve({ pool_id: 'p1' }) })
  return { status: res.status, body: await res.json() }
}
const side = (score: number) => ({ picks: 0, room: null, call: 0, score, effect: null, effectEntryId: null })

beforeEach(() => {
  h.chipsFrom = null
  h.lockAt = PAST
  h.asked = []
  h.scores = { scores: new Map([['d1', { a: side(400), b: side(250) }]]), byEntry: new Map([['a', 400], ['b', 250]]), error: null }
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('the live duel score', () => {
  it('a pool without chips: the picks, and no extra read', async () => {
    const { status, body } = await read()
    expect(status).toBe(200)
    expect(body.points).toEqual({ a: 300, b: 200, c: 150 })
    expect(body.duels).toEqual({})
    expect(h.asked).toEqual([])
  })
  it('with chips: the duel score for anyone in a duel, the picks for anyone else', async () => {
    h.chipsFrom = 1
    const { body } = await read()
    expect(body.points).toEqual({ a: 400, b: 250, c: 150 })
    expect(body.duels.d1.a.score).toBe(400)
  })
  it('a matchweek before the first with chips needs none of it', async () => {
    h.chipsFrom = 21
    expect((await read()).body.points).toEqual({ a: 300, b: 200, c: 150 })
    expect(h.asked).toEqual([])
  })
  it('picks still open: nothing about the duels', async () => {
    h.chipsFrom = 1
    h.lockAt = FUTURE
    const { body } = await read()
    expect(body.duels).toEqual({})
    expect(h.asked).toEqual([])
  })
  it('a fault keeps the picks on screen', async () => {
    h.chipsFrom = 1
    h.scores = { scores: new Map(), byEntry: new Map(), error: 'gone' }
    const { status, body } = await read()
    expect(status).toBe(200)
    expect(body.points).toEqual({ a: 300, b: 200, c: 150 })
  })
})
