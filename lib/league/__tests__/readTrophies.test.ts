// Reading league trophies (lib/league/readTrophies.ts). The tables are deny-all and the reader does not ask
// who is calling, so what is pinned: it reads only the entry or person it was given, never an archived
// pool's; it counts who can still win the way migration 225 does; and any database fault throws, so it is
// never drawn as "nothing won yet".

import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import type { LeagueForm } from '../formTab'
import { countRoomTrophies, readFormTrophies, readRoomTrophies } from '../readTrophies'

type Answer = { data?: unknown; error?: { message: string } | null; count?: number }

/** A client that answers each table with what it is given, and writes down every filter it was asked for. */
function db(answers: Record<string, Answer>) {
  const calls: Record<string, string[]> = {}
  const from = (table: string) => {
    const log = (calls[table] = [])
    const answer = { data: [], error: null, ...answers[table] }
    const chain: object = new Proxy({}, {
      get: (_t, verb: string) => {
        if (verb === 'then') return (ok: (v: Answer) => unknown, no: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, no)
        return (...args: unknown[]) => {
          if (verb !== 'select') log.push(`${verb} ${args.map(String).join(' ')}`.trim())
          return chain
        }
      },
    })
    return chain
  }
  const rpc = async (fn: string) => ({ data: null, error: null, ...answers[fn] })
  return { admin: { from, rpc } as unknown as SupabaseClient, calls }
}

const FORM = {
  mode: 'showdown',
  depth: 'results',
  weeks: [{ matchweek: 14, duel: { result: 'won', opponent: 'Jo', yours: 1200, theirs: 400 } }, { matchweek: 15, duel: { result: 'lost', opponent: 'Bea', yours: 100, theirs: 900 } }],
} as unknown as LeagueForm

const match = { home_goals: 2, away_goals: 1, home: { name: 'Manchester United' }, away: { name: 'Arsenal' } }
const first = (matchweek_number: number, over: object = {}) => ({
  entry_id: 'e-jo', matchweek_number, entry: { entry_name: null, member_id: 'm-jo', retired_at: null, user: { username: 'jo' }, ...over },
})
const people = (...ids: string[]) => ({ data: ids.map((member_id) => ({ member_id })) })

const season = (over: Record<string, Answer> = {}) =>
  db({
    pools: { data: { season: { club_count: 20, external_league_id: 39 } } },
    pool_entries: people('a', 'b', 'c', 'd'),
    league_entry_rank_history: { data: [first(15), first(14)] },
    league_trophies: {
      data: [
        { trophy: 'on_fire', occasion: 'fx1', matchweek_number: 15, fixture: match },
        { trophy: 'knockout', occasion: '14', matchweek_number: 14, fixture: null },
      ],
    },
    league_trophy_target: { data: 380 },
    ...over,
  })

const formOf = (d: ReturnType<typeof db>, form: LeagueForm | null = FORM) => readFormTrophies(d.admin, 'p1', 'e-mia', Promise.resolve(form))

describe('one entry’s trophies', () => {
  it('reads that entry in that pool, with the match or the duel each was won in', async () => {
    const d = season()
    const { trophies, topDog } = (await formOf(d))!
    expect(d.calls.league_trophies).toEqual(['eq entry_id e-mia', 'eq pool_id p1'])
    expect(trophies.filter((t) => t.count > 0).map((t) => [t.id, t.wins[0].detail])).toEqual([
      ['on_fire', 'Man United 2–1 Arsenal'],
      ['knockout', 'Beat Jo 1,200–400'],
    ])
    expect(topDog).toMatchObject({ holder: 'jo', you: false, since: 14 })
  })

  it('counts people, not entries, and nobody who has left', async () => {
    const d = season({ pool_entries: people('a', 'a', 'b', 'c') })
    const { trophies, topDog } = (await formOf(d))!
    expect(d.calls.pool_entries).toEqual(expect.arrayContaining(['not member_id is null', 'is retired_at null']))
    expect(trophies.map((t) => t.id)).not.toContain('matchweek_winner')
    expect(topDog).toBeNull()
  })

  it('has no Top Dog once whoever held it has left', async () => {
    const d = season({ league_entry_rank_history: { data: [first(15, { member_id: null })] } })
    expect((await formOf(d))!.topDog).toBeNull()
  })

  it('is null for a game with no Form tab', async () => {
    expect(await formOf(season(), null)).toBeNull()
  })

  it.each(['pools', 'pool_entries', 'league_entry_rank_history', 'league_trophies', 'league_trophy_target'])('throws when %s cannot be read', async (what) => {
    await expect(formOf(season({ [what]: { data: null, error: { message: 'boom' } } }))).rejects.toThrow('boom')
  })
})

describe('one person’s trophies, in every pool', () => {
  const won = (over: object = {}) => ({
    trophy: 'on_fire', occasion: 'fx1', matchweek_number: 9, fixture: match, pool_id: 'p1',
    pool: { pool_name: 'Monday Grief', season: { external_league_id: 39 } },
    entry: { entry_name: 'Mia', member_id: 'm-mia', retired_at: null }, ...over,
  })

  it('reads their own, and never an archived pool’s, for the list and the count alike', async () => {
    const d = db({ league_trophies: { data: [won()], count: 1 } })
    const [t] = await readRoomTrophies(d.admin, 'mia')
    expect(d.calls.league_trophies).toEqual(expect.arrayContaining(['eq entry.user_id mia', 'is pool.archived_at null']))
    expect(t).toMatchObject({ id: 'on_fire', count: 1, leagues: [39], pools: [{ poolName: 'Monday Grief', when: 'MW 9', canOpen: true }] })

    expect(await countRoomTrophies(d.admin, 'mia')).toBe(1)
    expect(d.calls.league_trophies).toEqual(['eq entry.user_id mia', 'is pool.archived_at null'])
  })

  it('keeps a trophy from a pool they have left, without a way in', async () => {
    const d = db({ league_trophies: { data: [won({ entry: { entry_name: 'Mia', member_id: null, retired_at: '2026-11-01' } })] } })
    expect((await readRoomTrophies(d.admin, 'mia'))[0].pools[0].canOpen).toBe(false)
  })

  it('throws on a fault, for the list and the count', async () => {
    const d = db({ league_trophies: { data: null, error: { message: 'boom' } } })
    await expect(readRoomTrophies(d.admin, 'mia')).rejects.toThrow('boom')
    await expect(countRoomTrophies(d.admin, 'mia')).rejects.toThrow('boom')
  })
})
