// The app's World Cup leaderboard body (lib/pools/worldCupLeaderboard.ts), item 9 step 7. Pinned:
// it turns the shared pool read into the response the app already draws, with the same quirks the
// route had (zeros for an entry with no stats row, padded form dots), rows in rank order, the shared
// award rules, and no awards at all for a bracket picker pool.

import { describe, expect, it } from 'vitest'

import type { PoolSharedData } from '@/lib/poolData'

import { buildWorldCupLeaderboard } from '../worldCupLeaderboard'

type Shared = Pick<PoolSharedData, 'members' | 'entryStats' | 'matches' | 'matchdayMVP'>

const entry = (entry_id: string, member_id: string, over: Record<string, unknown> = {}) => ({
  entry_id,
  member_id,
  entry_name: '',
  entry_number: 1,
  has_submitted_predictions: true,
  total_points: 0,
  point_adjustment: 0,
  current_rank: null,
  previous_rank: null,
  match_points: 0,
  bonus_points: 0,
  scored_total_points: 0,
  duel_points: 0,
  ...over,
})

const member = (member_id: string, name: string, entries: ReturnType<typeof entry>[]) => ({
  member_id,
  pool_id: 'p',
  user_id: `u-${member_id}`,
  role: 'player',
  joined_at: '2026-06-01T00:00:00Z',
  entry_fee_paid: false,
  users: { user_id: `u-${member_id}`, username: name.toLowerCase(), full_name: name, avatar_colour: null, avatar_build: null },
  entries,
})

const stats = (entry_id: string, over: Record<string, unknown> = {}) => ({
  entry_id,
  hit_rate: 50,
  exact_count: 0,
  total_completed: 10,
  contrarian_wins: 0,
  crowd_agreement_pct: 0,
  total_xp: 100,
  current_level: 2,
  highest_level_reached: 2,
  last_five: ['exact', 'miss'],
  current_streak: { type: 'none', length: 0 },
  ...over,
})

const match = (match_number: number, over: Record<string, unknown> = {}) => ({
  match_id: `m${match_number}`,
  match_number,
  match_date: `2026-06-${String(10 + match_number).padStart(2, '0')}T18:00:00Z`,
  status: 'scheduled',
  is_completed: false,
  ...over,
})

function shared(): Shared {
  return {
    members: [
      member('ma', 'Ana', [
        entry('a1', 'ma', {
          entry_name: 'Ana FC',
          current_rank: 2,
          previous_rank: 1,
          match_points: 40,
          bonus_points: 5,
          scored_total_points: 45,
        }),
      ]),
      member('mb', 'Ben', [
        entry('b1', 'mb', { current_rank: 1, previous_rank: 3, match_points: 50, bonus_points: 0, scored_total_points: 50 }),
      ]),
      // No stats row: zeros and no form, as the route always returned.
      member('mc', 'Cy', [entry('c1', 'mc', { current_rank: 3, previous_rank: 2, match_points: 9, scored_total_points: 9 })]),
    ],
    entryStats: [
      stats('a1', { contrarian_wins: 3, exact_count: 4, current_streak: { type: 'hot', length: 3 } }),
      stats('b1', { contrarian_wins: 3, crowd_agreement_pct: 70 }),
    ],
    matches: [
      match(1, { is_completed: true, status: 'completed' }),
      match(2, { is_completed: true, status: 'completed' }),
      match(3, { status: 'live' }),
      match(4),
    ],
    matchdayMVP: { entry_id: 'b1', match_points: 8, match_number: 2 },
  } as unknown as Shared
}

const WC = { prediction_mode: 'full_tournament', league_season_id: null }

describe('buildWorldCupLeaderboard', () => {
  it('lists every entry in rank order with its stored points', () => {
    const body = buildWorldCupLeaderboard(WC, shared())
    expect(body.entries.map((e) => [e.entry_id, e.current_rank, e.total_points])).toEqual([
      ['b1', 1, 50],
      ['a1', 2, 45],
      ['c1', 3, 9],
    ])
    expect(body.entries[1]).toMatchObject({
      entry_name: 'Ana FC',
      full_name: 'Ana',
      username: 'ana',
      user_id: 'u-ma',
      match_points: 40,
      bonus_points: 5,
      level: 2,
      total_xp: 100,
    })
  })

  it('pads form to five and gives an entry with no stats row the zeros the app expects', () => {
    const body = buildWorldCupLeaderboard(WC, shared())
    const ana = body.entries.find((e) => e.entry_id === 'a1')!
    expect(ana.last_five).toEqual(['no_pick', 'no_pick', 'no_pick', 'exact', 'miss'])
    const cy = body.entries.find((e) => e.entry_id === 'c1')!
    expect(cy).toMatchObject({ last_five: [], match_points: 0, bonus_points: 0, total_points: 9, level: 1 })
  })

  it('names winners by the shared rules, the better place taking a tie', () => {
    const body = buildWorldCupLeaderboard(WC, shared())
    const by = (type: string) => body.awards.find((a) => a.type === type)?.entry_id
    expect(by('mvp')).toBe('b1')
    // a1 and b1 tie on 3 contrarian wins; b1 is first on the board.
    expect(by('contrarian')).toBe('b1')
    expect(by('sharpshooter')).toBe('a1')
    expect(body.awards.find((a) => a.type === 'hot')).toMatchObject({ label: 'On Fire (3)', emoji: '🔥' })
    // The app's naming: the entry name, else the member's name.
    expect(body.superlatives.find((s) => s.type === 'sharpshooter')).toMatchObject({
      name: 'Ana FC',
      detail: '4 exact scores',
      emoji: '🎯',
    })
    expect(body.superlatives.find((s) => s.type === 'climber')).toMatchObject({ name: 'Ben', detail: 'Up 2 places' })
  })

  it('gives a bracket picker pool no awards', () => {
    const body = buildWorldCupLeaderboard({ prediction_mode: 'bracket_picker', league_season_id: null }, shared())
    expect(body.awards).toEqual([])
    expect(body.superlatives).toEqual([])
    expect(body.entries).toHaveLength(3)
  })

  it('reports the matchday MVP and progress from the same read', () => {
    const body = buildWorldCupLeaderboard(WC, shared())
    expect(body.matchday_mvp).toEqual({
      entry_id: 'b1',
      entry_name: '',
      full_name: 'Ben',
      match_points: 8,
      match_number: 2,
    })
    expect(body.matchday_info).toEqual({
      last_match_number: 2,
      // The live match is not "next".
      next_match_date: '2026-06-14T18:00:00Z',
      completed_count: 2,
      total_count: 4,
    })
  })

  it('drops a matchday MVP whose entry is not on the board', () => {
    const s = shared()
    s.matchdayMVP = { entry_id: 'gone', match_points: 8, match_number: 2 }
    expect(buildWorldCupLeaderboard(WC, s).matchday_mvp).toBeNull()
  })
})
