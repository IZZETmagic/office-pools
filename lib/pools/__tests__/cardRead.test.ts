// =============================================================
// The shared pool card read (item 9, step 4).
// =============================================================
// The scoring and league readers are mocked: they have their own tests. What is
// tested here is what this read decides — the number, which entry it describes,
// and which reads it makes.

import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const scored = new Map<string, Record<string, unknown>>()
const leagueFacts = new Map<string, Record<string, unknown>>()
const entryFacts = new Map<string, { entryCount: number; hasScoring: boolean }>()
const shadowPools = new Set<string>()

vi.mock('@/lib/scoring/readSource', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/scoring/readSource')>()
  return {
    seasonTotalPoints: actual.seasonTotalPoints,
    getShadowReadPools: vi.fn(async () => shadowPools),
    readEntryScoring: vi.fn(async (_a: unknown, ids: string[]) => {
      const out = new Map()
      for (const id of ids) if (scored.has(id)) out.set(id, scored.get(id))
      return out
    }),
    readRecentForm: vi.fn(async () => ['exact', 'miss']),
  }
})
vi.mock('@/lib/league/poolCards', () => ({
  readLeagueCardFacts: vi.fn(async (_a: unknown, pools: Array<{ poolId: string; entryId: string | null }>) => {
    const out = new Map()
    for (const p of pools) if (leagueFacts.has(p.poolId)) out.set(p.poolId, { ...leagueFacts.get(p.poolId), entryId: p.entryId })
    return out
  }),
}))
vi.mock('@/lib/pools/entryFacts', () => ({
  readPoolEntryFacts: vi.fn(async () => entryFacts),
}))

import { cardTotalPoints, readPoolCards, type CardMembership } from '../cardRead'

// ---- a fake client: records every read, answers per table -------------------

type Call = { table: string; filters: Array<[string, string, unknown]>; head: boolean }

function fakeClient(tables: Record<string, (c: Call) => { data?: unknown; count?: number | null }>) {
  const calls: Call[] = []
  const from = (table: string) => {
    const call: Call = { table, filters: [], head: false }
    calls.push(call)
    const builder: Record<string, unknown> = {}
    const chain = (name: string) => (...args: unknown[]) => {
      if (name === 'select') call.head = Boolean((args[1] as { head?: boolean } | undefined)?.head)
      if (['eq', 'in', 'gt'].includes(name)) call.filters.push([name, args[0] as string, args[1]])
      return builder
    }
    for (const n of ['select', 'eq', 'in', 'gt', 'order', 'limit']) builder[n] = chain(n)
    builder.then = (resolve: (v: unknown) => void) => {
      const answer = tables[table]?.(call) ?? { data: [] }
      resolve({ data: answer.data ?? null, count: answer.count ?? null, error: null })
    }
    return builder
  }
  return { client: { from } as unknown as SupabaseClient, calls }
}

const pool = (pool_id: string, extra: Partial<CardMembership['pools']> = {}): CardMembership['pools'] => ({
  pool_id,
  status: 'open',
  archived_at: null,
  prediction_mode: 'full_tournament',
  prediction_deadline: '2026-06-11T00:00:00Z',
  tournament_id: 'wc',
  league_mode: null,
  league_season_id: null,
  league_table_lock_at: null,
  league_start_matchweek: null,
  ...extra,
})

const entry = (entry_id: string, extra: Partial<NonNullable<CardMembership['pool_entries']>[number]> = {}) => ({
  entry_id,
  has_submitted_predictions: false,
  current_rank: null,
  scored_total_points: null,
  ...extra,
})

const membership = (p: CardMembership['pools'], entries: ReturnType<typeof entry>[]): CardMembership => ({
  role: 'member',
  joined_at: '2026-05-01T00:00:00Z',
  pools: p,
  pool_entries: entries,
})

const LEAGUE_FACTS = {
  hasSubmitted: true,
  picksDue: false,
  totalPicks: 10,
  madePicks: 6,
  deadlineAt: '2026-12-12T12:30:00Z',
  openMatchweekNumber: 16,
  inPlayMatchweekNumber: 15,
  matchweekCount: 38,
  showdown: null,
  lms: null,
  table: null,
}

beforeEach(() => {
  scored.clear()
  leagueFacts.clear()
  entryFacts.clear()
  shadowPools.clear()
})

describe('cardTotalPoints — the leaderboard total', () => {
  it('adds Showdown duel points to the picking total', () => {
    expect(cardTotalPoints({ scored_total_points: 312, duel_points: 750 }, null)).toBe(1062)
  })

  it('is the stored total for a World Cup entry read from pool_entries', () => {
    // scored_total_points already holds match + bonus + adjustment.
    expect(cardTotalPoints(undefined, { scored_total_points: 147 })).toBe(147)
  })

  it('is 0 for an entry with nothing scored', () => {
    expect(cardTotalPoints(undefined, { scored_total_points: null })).toBe(0)
    expect(cardTotalPoints(undefined, null)).toBe(0)
  })

  it('prefers the scoring read over the entry row', () => {
    expect(cardTotalPoints({ scored_total_points: 90, duel_points: 0 }, { scored_total_points: 12 })).toBe(90)
  })
})

describe('readPoolCards', () => {
  it('makes no reads for no pools', async () => {
    const { client, calls } = fakeClient({})
    expect(await readPoolCards(client, client as never, [], 'test')).toEqual([])
    expect(calls).toHaveLength(0)
  })

  it('a Showdown card shows the leaderboard total, duel points included', async () => {
    scored.set('sd1', { scored_total_points: 312, duel_points: 750, current_rank: 2, match_points: 300, bonus_points: 12, point_adjustment: 0 })
    leagueFacts.set('sd', { ...LEAGUE_FACTS, showdown: { duelPoints: 750 } })
    const { client } = fakeClient({})
    const [card] = await readPoolCards(
      client,
      client as never,
      [membership(pool('sd', { prediction_mode: 'league_pickem', league_mode: 'showdown', league_season_id: 's' }), [entry('sd1')])],
      'test',
    )
    expect(card.total_points).toBe(1062)
    expect(card.current_rank).toBe(2)
    // League facts replace the World Cup columns.
    expect(card.prediction_deadline).toBe('2026-12-12T12:30:00Z')
    expect(card.highest_level).toBeNull()
    expect(card.totalMatches).toBe(10)
    expect(card.predictedMatches).toBe(6)
    expect(card.picks_due).toBe(false)
  })

  it('a World Cup card shows the stored total, adjustments included', async () => {
    const { client } = fakeClient({ matches: () => ({ count: 104 }) })
    const [card] = await readPoolCards(
      client,
      client as never,
      [membership(pool('wc1', { status: 'completed' }), [entry('e1', { scored_total_points: 147, current_rank: 3 })])],
      'test',
    )
    expect(card.total_points).toBe(147)
    expect(card.current_rank).toBe(3)
  })

  it('describes the best-ranked entry, not the first', async () => {
    const { client } = fakeClient({})
    const [card] = await readPoolCards(
      client,
      client as never,
      [
        membership(pool('wc1', { status: 'completed' }), [
          entry('first', { scored_total_points: 80, current_rank: 9 }),
          entry('best', { scored_total_points: 120, current_rank: 1 }),
        ]),
      ],
      'test',
    )
    expect(card.total_points).toBe(120)
    expect(card.current_rank).toBe(1)
  })

  it('counts picks only where a card shows the count', async () => {
    const { client, calls } = fakeClient({
      entry_xp_state: () => ({ data: [{ entry_id: 'done', current_level: 5 }, { entry_id: 'open-best', current_level: 2 }] }),
      predictions: (c) => ({ count: c.filters[0]?.[2] === 'open-best' ? 40 : 7 }),
      matches: () => ({ count: 104 }),
    })
    const cards = await readPoolCards(
      client,
      client as never,
      [
        // Completed, has a snapshot: nothing to count.
        membership(pool('finished', { status: 'completed' }), [entry('done', { current_rank: 1 })]),
        // Open: the card's entry is counted for the pill.
        membership(pool('live'), [entry('open-best', { current_rank: 1 })]),
        // No snapshot: counted for its level.
        membership(pool('fresh', { status: 'completed' }), [entry('no-xp')]),
      ],
      'test',
    )
    const counted = calls
      .filter((c) => c.table === 'predictions')
      .map((c) => c.filters.find((f) => f[1] === 'entry_id')?.[2])
      .sort()
    expect(counted).toEqual(['no-xp', 'open-best'])
    expect(calls.filter((c) => c.table === 'predictions').every((c) => c.head)).toBe(true)
    const byId = new Map(cards.map((c) => [c.pool_id, c]))
    expect(byId.get('live')!.predictedMatches).toBe(40)
    expect(byId.get('live')!.totalMatches).toBe(104)
    expect(byId.get('finished')!.highest_level).toBe(5)
  })

  it('reads league scoring with the service role and never counts league picks', async () => {
    leagueFacts.set('pl', LEAGUE_FACTS)
    const user = fakeClient({})
    const admin = fakeClient({ league_entry_totals: () => ({ data: [{ pool_id: 'pl' }] }) })
    const [card] = await readPoolCards(
      user.client,
      admin.client as never,
      [membership(pool('pl', { prediction_mode: 'league_pickem', league_mode: 'pickem', league_season_id: 's' }), [entry('l1')])],
      'test',
    )
    expect(card.hasScoringStarted).toBe(true)
    expect(admin.calls.map((c) => c.table)).toContain('league_entry_totals')
    expect(user.calls.map((c) => c.table)).not.toContain('league_entry_totals')
    for (const t of ['predictions', 'entry_xp_state', 'matches']) {
      expect(user.calls.map((c) => c.table)).not.toContain(t)
    }
  })

  it('takes the entry count and the World Cup scoring gate from the grouped read', async () => {
    entryFacts.set('wc1', { entryCount: 12, hasScoring: true })
    const { client } = fakeClient({})
    const [card] = await readPoolCards(client, client as never, [membership(pool('wc1', { status: 'completed' }), [entry('e1')])], 'test')
    expect(card.totalEntries).toBe(12)
    expect(card.hasScoringStarted).toBe(true)
  })
})
