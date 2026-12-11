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
const summaries = new Map<string, Record<string, unknown>>()
let summariesFail = false
vi.mock('@/lib/scoring/scoreSummary', () => ({
  readScoreSummaries: vi.fn(async (_a: unknown, ids: string[]) => {
    if (summariesFail) throw new Error('rpc down')
    return ids.filter((id) => summaries.has(id)).map((id) => ({ entry_id: id, ...summaries.get(id) }))
  }),
}))

import { cardTotalPoints, readPoolCards, type CardMembership } from '../cardRead'
import { readScoreSummaries } from '@/lib/scoring/scoreSummary'

// ---- a fake client: records every read, answers per table -------------------

type Call = { table: string; filters: Array<[string, string, unknown]>; head: boolean; columns?: string }

function fakeClient(tables: Record<string, (c: Call) => { data?: unknown; count?: number | null }>) {
  const calls: Call[] = []
  const from = (table: string) => {
    const call: Call = { table, filters: [], head: false }
    calls.push(call)
    const builder: Record<string, unknown> = {}
    const chain = (name: string) => (...args: unknown[]) => {
      if (name === 'select') {
        call.head = Boolean((args[1] as { head?: boolean } | undefined)?.head)
        call.columns = args[0] as string
      }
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
  summaries.clear()
  summariesFail = false
  vi.mocked(readScoreSummaries).mockClear()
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

// ---- item 9, step 5: the app reads this too ---------------------------------

describe('readPoolCards — the rules agreed for the app (item 9, step 5)', () => {
  const BRACKET_TABLES = [
    'bracket_picker_group_rankings',
    'bracket_picker_third_place_rankings',
    'bracket_picker_knockout_picks',
  ]

  it("a bracket picker's progress is its bracket picks out of 92, not predictions out of 104", async () => {
    const perTable: Record<string, number> = {
      bracket_picker_group_rankings: 48,
      bracket_picker_third_place_rankings: 12,
      bracket_picker_knockout_picks: 20,
    }
    const tables: Record<string, (c: Call) => { data?: unknown; count?: number | null }> = {
      matches: () => ({ count: 104 }),
      predictions: () => ({ count: 0 }),
    }
    for (const t of BRACKET_TABLES) tables[t] = () => ({ count: perTable[t] })
    const { client, calls } = fakeClient(tables)
    const [card] = await readPoolCards(
      client,
      client as never,
      [membership(pool('bp', { prediction_mode: 'bracket_picker' }), [entry('b1', { current_rank: 1 })])],
      'test',
    )
    expect(card.predictedMatches).toBe(80)
    expect(card.totalMatches).toBe(92)
    // Head counts, one per table, for the card's entry.
    const bracketCalls = calls.filter((c) => BRACKET_TABLES.includes(c.table))
    expect(bracketCalls.map((c) => c.table).sort()).toEqual([...BRACKET_TABLES].sort())
    expect(bracketCalls.every((c) => c.head)).toBe(true)
    // Its level still counts predictions (0 → Level 1), as its Form tab does —
    // without a read, since a bracket entry has none.
    expect(calls.filter((c) => c.table === 'predictions')).toHaveLength(0)
    expect(card.highest_level).toBe(1)
  })

  it('counts a finished pool\'s picks only when the surface asks (the app\'s ring)', async () => {
    const tables = {
      entry_xp_state: () => ({ data: [{ entry_id: 'done', current_level: 5 }] }),
      predictions: () => ({ count: 98 }),
      matches: () => ({ count: 104 }),
    }
    const finished = [membership(pool('finished', { status: 'completed' }), [entry('done', { current_rank: 1 })])]

    const web = fakeClient(tables)
    const [webCard] = await readPoolCards(web.client, web.client as never, finished, 'test')
    expect(web.calls.filter((c) => c.table === 'predictions')).toHaveLength(0)
    expect(webCard.predictedMatches).toBe(0)

    const app = fakeClient(tables)
    const [appCard] = await readPoolCards(app.client, app.client as never, finished, 'test', { countFinishedPicks: true })
    expect(appCard.predictedMatches).toBe(98)
    expect(appCard.totalMatches).toBe(104)
  })

  it('reads avatar configs for the faces only when asked', async () => {
    const faces = () => ({
      data: [{ user_id: 'u1', users: { full_name: 'Ana B', username: 'ana', avatar_build: { hair: 3 }, avatar_colour: '#123' } }],
      count: 9,
    })
    const web = fakeClient({ pool_members: faces })
    const [webCard] = await readPoolCards(web.client, web.client as never, [membership(pool('p'), [entry('e')])], 'test')
    expect(web.calls.find((c) => c.table === 'pool_members')!.columns).not.toContain('avatar_build')
    expect(webCard.members[0]).toEqual({ user_id: 'u1', full_name: 'Ana B', username: 'ana' })
    expect(webCard.memberCount).toBe(9)

    const app = fakeClient({ pool_members: faces })
    const [appCard] = await readPoolCards(app.client, app.client as never, [membership(pool('p'), [entry('e')])], 'test', {
      faceAvatars: true,
    })
    expect(app.calls.find((c) => c.table === 'pool_members')!.columns).toContain('avatar_build, avatar_colour')
    expect(appCard.members[0]).toMatchObject({ avatar_build: { hair: 3 }, avatar_colour: '#123' })
  })

  it("names the card's entry and whether it has submitted", async () => {
    const { client } = fakeClient({})
    const [card] = await readPoolCards(
      client,
      client as never,
      [
        membership(pool('wc', { status: 'completed' }), [
          entry('other', { current_rank: 7, has_submitted_predictions: true }),
          entry('best', { current_rank: 2, has_submitted_predictions: false }),
        ]),
      ],
      'test',
    )
    expect(card.best_entry_id).toBe('best')
    expect(card.best_entry_submitted).toBe(false)
    // The website's own answer is still "any entry".
    expect(card.has_submitted_predictions).toBe(true)
    expect(card.open_round_unsubmitted).toBe(false)
  })

  it("flags a progressive pool's open round the card's entry has not submitted", async () => {
    const { client } = fakeClient({
      pool_round_states: () => ({ data: [{ round_key: 'group', state: 'completed' }, { round_key: 'round_32', state: 'open' }] }),
      entry_round_submissions: () => ({ data: [{ round_key: 'group', has_submitted: true }] }),
    })
    const [card] = await readPoolCards(
      client,
      client as never,
      [membership(pool('prog', { prediction_mode: 'progressive' }), [entry('p1', { current_rank: 1 })])],
      'test',
    )
    expect(card.open_round_unsubmitted).toBe(true)
    expect(card.has_submitted_predictions).toBe(false)
  })

  it('adds accuracy and streak only when asked', async () => {
    summaries.set('best', { total_completed: 60, exact_count: 9, correct_count: 31, streak: 2, form: [] })
    summaries.set('other', { total_completed: 60, exact_count: 4, correct_count: 20, streak: 5, form: [] })
    const memberships = [
      membership(pool('wc', { status: 'completed' }), [
        entry('best', { current_rank: 1 }),
        entry('other', { current_rank: 4 }),
      ]),
      membership(pool('fresh', { status: 'completed' }), [entry('unscored', { current_rank: 1 })]),
    ]

    const web = fakeClient({})
    const [webCard] = await readPoolCards(web.client, web.client as never, memberships, 'test')
    expect(webCard).not.toHaveProperty('accuracy')
    expect(webCard).not.toHaveProperty('streak')
    expect(readScoreSummaries).not.toHaveBeenCalled()

    const app = fakeClient({})
    const [card, fresh] = await readPoolCards(app.client, app.client as never, memberships, 'test', { accuracy: true })
    // The card's entry's counts; the longest run across every entry.
    expect(card.accuracy).toEqual({ totalCompleted: 60, exactCount: 9, correctCount: 31 })
    expect(card.streak).toBe(5)
    // Nothing scored: zeros, as the home-scoring route answered.
    expect(fresh.accuracy).toEqual({ totalCompleted: 0, exactCount: 0, correctCount: 0 })
    expect(fresh.streak).toBe(0)
  })

  it('a failed accuracy read leaves the cards standing', async () => {
    summariesFail = true
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { client } = fakeClient({})
    const [card] = await readPoolCards(
      client,
      client as never,
      [membership(pool('wc', { status: 'completed' }), [entry('e1', { scored_total_points: 50, current_rank: 1 })])],
      'test',
      { accuracy: true },
    )
    expect(card.total_points).toBe(50)
    expect(card.accuracy).toEqual({ totalCompleted: 0, exactCount: 0, correctCount: 0 })
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })

  it('never reads score summaries for a league entry', async () => {
    leagueFacts.set('pl', LEAGUE_FACTS)
    const { client } = fakeClient({})
    await readPoolCards(
      client,
      client as never,
      [membership(pool('pl', { prediction_mode: 'league_pickem', league_mode: 'pickem', league_season_id: 's' }), [entry('l1')])],
      'test',
      { accuracy: true },
    )
    for (const [, ids] of vi.mocked(readScoreSummaries).mock.calls.map((c) => [c[2], c[1]] as const)) {
      expect(ids).not.toContain('l1')
    }
  })
})
