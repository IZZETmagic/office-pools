// Reading a pool's chips and its duel scores (lib/league/readDuelChips.ts). Pinned: a pool without chips costs
// one read; more chips than one database read returns are all there; and a read that fails is an error, never
// a short list that looks like a chip still to use.

import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { readDuelChips, readDuelScores } from '../readDuelChips'

type Answer = { data?: unknown; error?: { message: string } | null; count?: number | null }

/** Answers each table with what it is given, page by page where it is given a list of pages. */
function db(answers: Record<string, Answer | Answer[]>) {
  const asked: string[] = []
  const from = (table: string) => {
    asked.push(table)
    const given = answers[table] ?? { data: [] }
    const answer = { data: null, error: null, count: null, ...(Array.isArray(given) ? given.shift() : given) }
    const chain: object = new Proxy({}, {
      get: (_t, verb: string) => verb === 'then'
        ? (ok: (v: Answer) => unknown, no: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, no)
        : () => chain,
    })
    return chain
  }
  const rpc = async (fn: string, args: unknown) => {
    asked.push(`${fn} ${JSON.stringify(args)}`)
    return { data: null, error: null, ...(answers[fn] as Answer) }
  }
  return { client: { from, rpc } as unknown as SupabaseClient, asked }
}

const HOUR = 3_600_000
const week = (n: number, lockInHours: number) => ({
  matchweek_id: `mw${n}`, matchweek_number: n, fixture_count: 10, completed_fixture_count: 0,
  lock_at: new Date(Date.now() + lockInHours * HOUR).toISOString(), first_kickoff_at: null, ranks_snapshot_at: null,
})
const chipRow = (i: number, over: object = {}) => ({
  chip_id: `c${i}`, duel_id: `d${i}`, matchweek_number: 20, half: 2, entry_id: `e${i}`, chip: 'stakes',
  returned_reason: null, effect: null, effect_entry: null, fixture: null, ...over,
})
const pool = { league_season_id: 's1', league_mode: 'showdown', league_chips_from: 1, league_start_matchweek: null, season: { matchweek_count: 38 } }
const on = (chips: Answer[], over: Record<string, Answer> = {}) => db({
  pools: { data: pool },
  league_matchweeks: { data: [week(19, -100), week(21, 200), week(20, 24)] },
  pool_members: { count: 12 },
  league_duel_chips: chips,
  ...over,
})

describe('a pool’s chips', () => {
  it('a pool without chips costs one read and shows nothing', async () => {
    const { client, asked } = db({ pools: { data: { ...pool, league_chips_from: null } } })
    const { chips, error } = await readDuelChips(client, 'p1')
    expect(error).toBeNull()
    expect(chips).toMatchObject({ startsAt: null, open: null, played: [] })
    expect(asked).toEqual(['pools'])
  })

  it('reads the pool, the open matchweek and every chip', async () => {
    const { client } = on([{ data: [
      chipRow(1),
      chipRow(2, { chip: 'call', returned_reason: 'match_moved', fixture: { fixture_number: 194, home: { name: 'Everton', abbreviation: 'EVE' }, away: [{ name: 'Aston Villa', abbreviation: 'AST' }] } }),
      chipRow(3, { chip: 'call', effect: 100, effect_entry: 'e9', fixture: { fixture_number: 7, home: { name: 'Nottingham Forest', abbreviation: null }, away: { name: 'Arsenal', abbreviation: 'ARS' } } }),
    ] }])
    const { chips, error } = await readDuelChips(client, 'p1')
    expect(error).toBeNull()
    expect(chips).toMatchObject({ startsAt: 1, lastMatchweek: 38, memberCount: 12, open: { matchweek: 20 } })
    expect(chips.played[0]).toEqual({
      chipId: 'c1', duelId: 'd1', matchweek: 20, half: 2, entryId: 'e1', chip: 'stakes', fixture: null, fixtureLabel: null,
      returned: null, effect: null, effectEntryId: null,
    })
    expect(chips.played[1]).toMatchObject({ fixture: 194, fixtureLabel: 'EVE v AST', returned: 'match_moved' })
    expect(chips.played[2]).toMatchObject({ fixtureLabel: 'Nott’m Forest v ARS'.replace('’', "'"), effect: 100, effectEntryId: 'e9' })
  })

  it('late in the season of a big pool, none go missing', async () => {
    const { client } = on([
      { data: Array.from({ length: 1000 }, (_, i) => chipRow(i)) },
      { data: Array.from({ length: 152 }, (_, i) => chipRow(1000 + i)) },
    ])
    const { chips, error } = await readDuelChips(client, 'p1')
    expect(error).toBeNull()
    expect(chips.played).toHaveLength(1152)
  })

  it('a page that fails is an error, never a short list', async () => {
    const { client } = on([{ data: Array.from({ length: 1000 }, (_, i) => chipRow(i)) }, { error: { message: 'gone' } }])
    const { chips, error } = await readDuelChips(client, 'p1')
    expect(error).toContain('gone')
    expect(chips).toMatchObject({ startsAt: null, played: [] })
  })

  it.each(['pools', 'league_matchweeks', 'pool_members'])('so is %s failing', async (table) => {
    const { client } = on([{ data: [] }], { [table]: { error: { message: 'gone' } } })
    const { chips, error } = await readDuelChips(client, 'p1')
    expect(error).toContain('gone')
    expect(chips.startsAt).toBeNull()
  })

  // A count asks for no rows, so when it fails the database sends no words with it, and sometimes no error either.
  it.each([{ error: { message: '' }, count: null }, { error: null, count: null }])('so is a member count that says nothing', async (answer) => {
    const { client } = on([{ data: [] }], { pool_members: answer })
    const { chips, error } = await readDuelChips(client, 'p1')
    expect(error).toBeTruthy()
    expect(chips.startsAt).toBeNull()
  })

  it('no matchweek left to pick for', async () => {
    const { client } = on([{ data: [] }], { league_matchweeks: { data: [week(38, -2)] } })
    expect((await readDuelChips(client, 'p1')).chips.open).toBeNull()
  })
})

describe('duel scores', () => {
  const row = {
    duel_id: 'd1', entry_a: 'a', entry_b: 'b',
    picks_a: 300, room_a: null, call_a: 100, score_a: 400, effect_a: 100, effect_entry_a: 'a',
    picks_b: 200, room_b: 250, call_b: 0, score_b: 250, effect_b: 250, effect_entry_b: 'b',
  }
  it('gives each side what the database worked out', async () => {
    const { client, asked } = db({ league_duel_scores: { data: [row] } })
    const { scores, byEntry, error } = await readDuelScores(client, 'p1', 20)
    expect(error).toBeNull()
    expect([...byEntry]).toEqual([['a', 400], ['b', 250]])
    expect(asked).toEqual(['league_duel_scores {"p_pool_id":"p1","p_matchweek":20}'])
    expect(scores.get('d1')).toEqual({
      a: { picks: 300, room: null, call: 100, score: 400, effect: 100, effectEntryId: 'a' },
      b: { picks: 200, room: 250, call: 0, score: 250, effect: 250, effectEntryId: 'b' },
    })
  })
  it('nobody on the other side is null, not nought', async () => {
    const { client } = db({ league_duel_scores: { data: [{ ...row, entry_b: null, picks_b: null, room_b: null, call_b: null, score_b: null, effect_b: null, effect_entry_b: null }] } })
    const { scores, byEntry } = await readDuelScores(client, 'p1', 20)
    expect(scores.get('d1')?.b).toBeNull()
    expect([...byEntry]).toEqual([['a', 400]])
  })
  it('a fault is an error', async () => {
    const { client } = db({ league_duel_scores: { error: { message: 'gone' } } })
    const { scores, error } = await readDuelScores(client, 'p1', 20)
    expect(error).toBe('gone')
    expect(scores.size).toBe(0)
  })
})
