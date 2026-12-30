// =============================================================
// The app's pool cards (item 9, step 5) — the mapping and the route's reads.
// =============================================================
// `readPoolCards` is mocked: it has its own tests (cardRead.test.ts). What is
// tested here is what the app's route adds — the wire shape, the membership
// read, the unread counts and the streak.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const readPoolCardsMock = vi.fn()
vi.mock('@/lib/pools/cardRead', () => ({
  readPoolCards: (...args: unknown[]) => readPoolCardsMock(...args),
}))

import { readAppPoolCards, toAppPoolCard, type AppPoolRow } from '../appCards'
import type { PoolCardFields } from '../cardRead'

type Card = AppPoolRow & PoolCardFields

const card = (extra: Partial<Card> = {}): Card => ({
  pool_id: 'p1',
  pool_name: 'Office WC',
  pool_code: 'ABC123',
  status: 'completed',
  archived_at: null,
  is_private: true,
  prediction_mode: 'full_tournament',
  prediction_deadline: '2026-06-11T00:00:00Z',
  tournament_id: 'wc',
  league_mode: null,
  league_season_id: null,
  league_table_lock_at: null,
  league_start_matchweek: null,
  brand_name: null,
  brand_emoji: null,
  brand_color: null,
  brand_logo_url: null,
  role: 'member',
  joined_at: '2026-05-01T00:00:00Z',
  total_points: 147,
  current_rank: 3,
  highest_level: 4,
  has_submitted_predictions: true,
  picks_due: true,
  memberCount: 12,
  members: [{ user_id: 'u1', full_name: 'Ana Bell', username: 'ana', avatar_build: { hair: 2 }, avatar_colour: '#abc' }],
  totalEntries: 14,
  hasScoringStarted: true,
  totalMatches: 104,
  predictedMatches: 98,
  form: ['miss', 'winner', 'exact'],
  currentRoundLabel: null,
  externalLeagueId: 1,
  openMatchweekNumber: null,
  inPlayMatchweekNumber: null,
  matchweekCount: null,
  showdown: null,
  lms: null,
  table: null,
  best_entry_id: 'e1',
  best_entry_submitted: true,
  open_round_unsubmitted: false,
  accuracy: { totalCompleted: 104, exactCount: 11, correctCount: 52 },
  streak: 3,
  ...extra,
})

describe('toAppPoolCard', () => {
  it('a World Cup card: level named, form newest first, no league facts', () => {
    const out = toAppPoolCard(card(), { entryCount: 2, unreadBanterCount: 5 })
    expect(out.totalPoints).toBe(147)
    expect(out.currentRank).toBe(3)
    expect(out.level).toEqual({ number: 4, name: expect.any(String) })
    expect(out.level!.name.length).toBeGreaterThan(0)
    expect(out.formResults).toEqual(['exact', 'winner', 'miss'])
    expect(out.league).toBeNull()
    expect(out.isSingleDecision).toBe(false)
    expect(out.leagueHasSubmitted).toBeNull()
    expect(out.predictionsCompleted).toBe(98)
    expect(out.predictionsTotal).toBe(104)
    expect(out.entryCount).toBe(2)
    expect(out.unreadBanterCount).toBe(5)
    expect(out.isPrivate).toBe(true)
    expect(out.accuracyStats).toEqual({ totalCompleted: 104, exactCount: 11, correctCount: 52 })
    expect(out.members).toEqual([{ userId: 'u1', fullName: 'Ana Bell', avatarBuild: { hair: 2 }, avatarColour: '#abc' }])
  })

  it('does not mutate the card read\'s form', () => {
    const c = card()
    toAppPoolCard(c, { entryCount: 1, unreadBanterCount: 0 })
    expect(c.form).toEqual(['miss', 'winner', 'exact'])
  })

  it('a league card: no level, the league facts, the matchweek being played', () => {
    const out = toAppPoolCard(
      card({
        prediction_mode: 'league_pickem',
        league_mode: 'last_man_standing',
        highest_level: null,
        has_submitted_predictions: false,
        openMatchweekNumber: 16,
        inPlayMatchweekNumber: 15,
        matchweekCount: 38,
        lms: {
          roundsWon: 1,
          roundNumber: 2,
          clubsUsed: 7,
          clubPool: 20,
          survivorsLeft: 4,
          roundEntrants: 11,
          isEliminated: false,
        } as Card['lms'],
      }),
      { entryCount: 1, unreadBanterCount: 0 },
    )
    expect(out.level).toBeNull()
    expect(out.isSingleDecision).toBe(true)
    expect(out.leagueHasSubmitted).toBe(false)
    expect(out.league).toEqual({
      leagueMode: 'last_man_standing',
      openMatchweek: 16,
      inPlayMatchweek: 15,
      matchweekCount: 38,
      showdown: null,
      lms: { roundsWon: 1, roundNumber: 2, clubsUsed: 7, clubPool: 20, survivorsLeft: 4, roundEntrants: 11, isEliminated: false },
      table: null,
    })
  })

  it('no accuracy on the card read means none on the wire', () => {
    expect(toAppPoolCard(card({ accuracy: undefined }), { entryCount: 1, unreadBanterCount: 0 }).accuracyStats).toBeNull()
  })
})

// ---- readAppPoolCards: a fake client that records reads ----------------------

type Call = { table: string; filters: Array<[string, string, unknown]> }

function fakeClient(answers: Record<string, (c: Call) => { data?: unknown; count?: number | null; error?: unknown }>) {
  const calls: Call[] = []
  const from = (table: string) => {
    const call: Call = { table, filters: [] }
    calls.push(call)
    const builder: Record<string, unknown> = {}
    for (const n of ['select', 'eq', 'neq', 'is', 'gt', 'order', 'single']) {
      builder[n] = (...args: unknown[]) => {
        if (['eq', 'neq', 'is', 'gt'].includes(n)) call.filters.push([n, args[0] as string, args[1]])
        return builder
      }
    }
    builder.then = (resolve: (v: unknown) => void) => {
      const a = answers[table]?.(call) ?? { data: [] }
      resolve({ data: a.data ?? null, count: a.count ?? null, error: a.error ?? null })
    }
    return builder
  }
  return { client: { from } as unknown as SupabaseClient, calls }
}

const MEMBERSHIPS = [
  {
    role: 'admin',
    joined_at: '2026-10-01T00:00:00Z',
    last_read_at: '2026-12-09T10:00:00Z',
    pools: { pool_id: 'pl', archived_at: null },
    pool_entries: [{ entry_id: 'l1' }],
  },
  {
    role: 'member',
    joined_at: '2026-05-01T00:00:00Z',
    last_read_at: null,
    pools: { pool_id: 'wc', archived_at: null },
    pool_entries: [{ entry_id: 'w1' }, { entry_id: 'w2' }],
  },
]

beforeEach(() => {
  readPoolCardsMock.mockReset()
  readPoolCardsMock.mockImplementation(async (_s: unknown, _a: unknown, ms: Array<{ pools: { pool_id: string } }>) =>
    ms.map((m, i) => card({ pool_id: m.pools.pool_id, streak: i === 0 ? 1 : 6 })),
  )
})

describe('readAppPoolCards', () => {
  it('reads this member\'s pools, not archived, with the app\'s extras switched on', async () => {
    // The profile carries the email, so it's read with the server's client.
    const { client: admin, calls: adminCalls } = fakeClient({
      users: () => ({ data: { user_id: 'me', full_name: 'Ryan S', username: 'ry', email: 'x@y.z', created_at: '2026-01-01' } }),
    })
    const { client, calls } = fakeClient({
      pool_members: () => ({ data: MEMBERSHIPS }),
      pool_messages: (c) => ({ count: c.filters.some((f) => f[0] === 'gt') ? 2 : 9 }),
    })
    const out = await readAppPoolCards(client, admin as never, 'me')

    expect(adminCalls).toEqual([{ table: 'users', filters: [['eq', 'user_id', 'me']] }])
    expect(calls.map((c) => c.table)).not.toContain('users')
    const membersRead = calls.find((c) => c.table === 'pool_members')!
    expect(membersRead.filters).toContainEqual(['eq', 'user_id', 'me'])
    expect(membersRead.filters).toContainEqual(['is', 'pools.archived_at', null])

    const [, , ms, , options] = readPoolCardsMock.mock.calls[0]
    expect(ms).toHaveLength(2)
    // pinsOf: the caller's own pins (221), read with the service role.
    expect(options).toEqual({ faceAvatars: true, countFinishedPicks: true, accuracy: true, pinsOf: 'me' })

    expect(out.profile).toEqual({
      appUserId: 'me',
      fullName: 'Ryan S',
      username: 'ry',
      email: 'x@y.z',
      memberSince: '2026-01-01',
    })
    expect(out.cards.map((c) => c.poolId)).toEqual(['pl', 'wc'])
    expect(out.cards.map((c) => c.entryCount)).toEqual([1, 2])
    // Since last read where there is one; everything from others where there is not.
    expect(out.cards.map((c) => c.unreadBanterCount)).toEqual([2, 9])
    expect(out.bestStreak).toBe(6)

    // Unread: others' messages, not deleted, on the member's own client.
    const unread = calls.filter((c) => c.table === 'pool_messages')
    expect(unread).toHaveLength(2)
    for (const c of unread) {
      expect(c.filters).toContainEqual(['neq', 'user_id', 'me'])
      expect(c.filters).toContainEqual(['is', 'deleted_at', null])
    }
  })

  it('a member of no pools still gets their profile', async () => {
    readPoolCardsMock.mockResolvedValue([])
    const { client: admin } = fakeClient({
      users: () => ({ data: { user_id: 'me', full_name: null, username: null, email: null, created_at: null } }),
    })
    const { client } = fakeClient({ pool_members: () => ({ data: [] }) })
    const out = await readAppPoolCards(client, admin as never, 'me')
    expect(out.profile.appUserId).toBe('me')
    expect(out.cards).toEqual([])
    expect(out.bestStreak).toBe(0)
  })

  it('a failed membership read fails loudly rather than showing no pools', async () => {
    const { client: admin } = fakeClient({ users: () => ({ data: { user_id: 'me' } }) })
    const { client } = fakeClient({ pool_members: () => ({ error: { message: 'boom' } }) })
    await expect(readAppPoolCards(client, admin as never, 'me')).rejects.toThrow(/memberships/)
  })
})
