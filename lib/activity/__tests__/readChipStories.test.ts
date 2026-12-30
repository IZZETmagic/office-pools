// The reads behind the chips in Activity. Pinned: a member with no chips pool costs one read; a chip in a duel
// that is not theirs is never asked for; somebody who left still has a name; and a read that fails can hide a
// row but never spoil a walk-out.

import type { SupabaseClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { readChipStories } from '../readChipStories'

type Answer = { data?: unknown; error?: { message: string } | null }

/** Answers each table in turn, and keeps every call so a test can see what was asked. */
function db(answers: Record<string, Answer | Answer[]>) {
  const asked: string[] = []
  const calls: string[] = []
  const from = (table: string) => {
    asked.push(table)
    const given = answers[table] ?? { data: [] }
    const answer = { data: null, error: null, ...(Array.isArray(given) ? given.shift() : given) }
    const chain: object = new Proxy({}, {
      get: (_t, verb: string) => verb === 'then'
        ? (ok: (v: Answer) => unknown, no: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, no)
        : (...args: unknown[]) => { calls.push(`${table}.${verb} ${JSON.stringify(args)}`); return chain },
    })
    return chain
  }
  return { client: { from } as unknown as SupabaseClient, asked, calls }
}

const NOW = Date.parse('2027-01-08T12:00:00Z')
const club = (abbreviation: string) => ({ name: abbreviation, abbreviation })
const rawChip = (over: object = {}) => ({
  chip_id: 'c1', entry_id: 'them', chip: 'call', played_at: '2027-01-07T10:00:00Z', returned_at: null, returned_reason: null,
  fixture: { home: club('ARS'), away: club('BRE') }, ...over,
})
const rawDuel = (over: object = {}) => ({
  duel_id: 'd20', pool_id: 'p1', matchweek_number: 20, entry_a: 'you', entry_b: 'them', settled_at: null, chips: [rawChip()], ...over,
})
const chipsPool = { pool_id: 'p1', league_chips_from: 2, league_chips_set_at: null, league_chips_set_by: null }
const on = (over: Record<string, Answer | Answer[]> = {}) => db({
  pools: { data: [chipsPool] },
  league_duels: { data: [rawDuel()] },
  league_matchweeks: { data: [{ season_id: 's1', matchweek_number: 20, lock_at: '2027-01-09T15:00:00Z' }] },
  pool_entries: { data: [{ entry_id: 'you', last_reveal_seen_duel: 'd20' }] },
  ...over,
})
const read = (client: SupabaseClient, names: [string, string][] = [['them', 'Sarah']]) => readChipStories(client, {
  viewerId: 'u1', now: NOW, nameByEntry: new Map(names),
  pools: [{ poolId: 'p1', poolName: 'Monday Grief', seasonId: 's1', joinedAt: '2026-08-01T00:00:00Z', entryIds: ['you'] }],
})

afterEach(() => vi.restoreAllMocks())

describe('chips in Activity, read', () => {
  it('a member with no Showdown pool costs nothing', async () => {
    const { client, asked } = db({})
    expect(await readChipStories(client, { viewerId: 'u1', pools: [], nameByEntry: new Map(), now: NOW })).toEqual([])
    expect(asked).toEqual([])
  })
  it('pools without chips cost one read', async () => {
    const { client, asked } = on({ pools: { data: [{ ...chipsPool, league_chips_from: null, league_chips_set_at: '2027-01-01T00:00:00Z' }] } })
    expect(await read(client)).toEqual([])
    expect(asked).toEqual(['pools'])
  })
  it('tells the opponent’s chip, with its match', async () => {
    const { client, calls } = on()
    expect((await read(client)).map((s) => s.title)).toEqual(['Sarah played The Call-Out on ARS v BRE'])
    // ⚠ Only the member's own duels. The server could read everybody's.
    expect(calls).toContain('league_duels.or ["entry_a.in.(you),entry_b.in.(you)"]')
  })
  it('waits for the walk-out, and for the lock', async () => {
    const unwatched = { data: [{ entry_id: 'you', last_reveal_seen_duel: null }] }
    expect(await read(on({ pool_entries: unwatched }).client)).toEqual([])
    const locked = { data: [{ season_id: 's1', matchweek_number: 20, lock_at: '2027-01-08T11:00:00Z' }] }
    expect(await read(on({ pool_entries: unwatched, league_matchweeks: locked }).client)).toHaveLength(1)
  })
  it('names somebody who has left', async () => {
    const { client } = on({
      league_duels: { data: [rawDuel({ chips: [rawChip({ entry_id: 'you', chip: 'stakes', fixture: null, returned_at: '2027-01-08T09:00:00Z', returned_reason: 'opponent_left' })] })] },
      pool_entries: [
        { data: [{ entry_id: 'you', last_reveal_seen_duel: 'd20' }] },
        { data: [{ entry_id: 'them', user: { full_name: 'Sarah', username: 'sj' } }] },
      ],
    })
    expect(await read(client, [])).toMatchObject([{ title: 'Your Double Stakes is back', body: 'Sarah left the pool' }])
  })

  it.each(['pool_entries', 'league_matchweeks'])('when %s cannot be read, nothing is spoiled', async (table) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { client } = on({
      pool_entries: { data: [{ entry_id: 'you', last_reveal_seen_duel: null }] },
      [table]: { data: null, error: { message: 'down' } },
    })
    expect(await read(client)).toEqual([])
    expect(log).toHaveBeenCalled()
  })
  it('a failed first read is said in the log, and is no rows', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await read(on({ pools: { data: null, error: { message: 'down' } } }).client)).toEqual([])
    expect(log).toHaveBeenCalled()
  })
})

describe('the route', () => {
  const src = readFileSync(join(__dirname, '../../../app/api/users/[user_id]/activity/route.ts'), 'utf8')
  it('sends them only to a client that asks: an older app draws a row it does not know without an icon', () => {
    expect(src).toContain("const withChips = v2 && search.get('chips') === '1'")
    expect(src).toMatch(/withChips\s*\?\s*readChipStories\(/)
  })
  it('joins them before the page is cut, or they would repeat on every page', () => {
    const joined = src.indexOf('items.push(...chipStories)')
    expect(joined).toBeGreaterThan(-1)
    expect(joined).toBeLessThan(src.indexOf('= slicePage('))
    expect(joined).toBeLessThan(src.lastIndexOf('items.sort(', src.indexOf('= slicePage(')))
  })
  it('the website asks', () => {
    expect(readFileSync(join(__dirname, '../../../app/activity/useActivityFeed.ts'), 'utf8')).toMatch(/activity\?v=2&crews=1&pp=1&chips=1/)
  })
})
