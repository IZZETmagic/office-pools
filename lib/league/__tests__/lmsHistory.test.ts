// The season wall's earlier rounds (Ryan, 2026-12-23, option B): the slim shape, reading it back, the
// paging past PostgREST's 1,000-row stop, and the route's two promises (the member's own client, the
// past-rounds list on `/lms`).

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildLmsHistory, decodeLmsHistory, readLmsHistory, readLmsPastRounds } from '../lmsHistory'

const CLUBS = [
  { club_id: 'ars', club_name: 'Arsenal', abbreviation: 'ARS', crest_url: 'https://x/42.png' },
  { club_id: 'che', club_name: 'Chelsea', abbreviation: 'CHE', crest_url: 'https://x/49.png' },
  { club_id: 'eve', club_name: 'Everton', abbreviation: null, crest_url: null },
]
const ROUNDS = [
  { round_id: 'r2', round_number: 2, first_matchweek: 6, last_matchweek: 6 },
  { round_id: 'r1', round_number: 1, first_matchweek: 2, last_matchweek: 5 },
  { round_id: 'r3', round_number: 3, first_matchweek: 7, last_matchweek: null }, // still open
]
const SURVIVORS = [
  { round_id: 'r1', entry_id: 'me', eliminated_matchweek: 5, is_winner: true },
  { round_id: 'r1', entry_id: 'kev', eliminated_matchweek: 2, is_winner: false },
  { round_id: 'r1', entry_id: 'left', eliminated_matchweek: 3, is_winner: false }, // left the pool since
  { round_id: 'r2', entry_id: 'me', eliminated_matchweek: 6, is_winner: true },
  { round_id: 'r3', entry_id: 'me', eliminated_matchweek: null, is_winner: false },
]
const PICKS = [
  { round_id: 'r1', entry_id: 'me', matchweek_number: 2, club_id: 'ars', result: 'survived' as const },
  { round_id: 'r1', entry_id: 'me', matchweek_number: 5, club_id: 'che', result: 'eliminated' as const },
  { round_id: 'r1', entry_id: 'me', matchweek_number: 6, club_id: 'eve', result: null }, // outside round 1's span
  { round_id: 'r1', entry_id: 'kev', matchweek_number: 2, club_id: 'che', result: 'eliminated' as const },
  { round_id: 'r1', entry_id: 'left', matchweek_number: 2, club_id: 'ars', result: 'survived' as const },
  { round_id: 'r3', entry_id: 'me', matchweek_number: 7, club_id: 'ars', result: null }, // the open round
]

describe('buildLmsHistory — the slim shape', () => {
  const slim = buildLmsHistory({ entryIds: ['me', 'kev'], clubs: CLUBS, rounds: ROUNDS, survivors: SURVIVORS, picks: PICKS })

  it('finished rounds only, oldest first — the open round stays with /lms', () => {
    expect(slim.rounds.map((r) => r[0])).toEqual([1, 2])
    expect(slim.rounds[0].slice(0, 3)).toEqual([1, 2, 5])
  })

  it("today's entries only, as indexes: someone who left the pool is not an opponent", () => {
    expect(slim.entries).toEqual(['me', 'kev'])
    expect(slim.rounds[0][3]).toEqual([[0, 5, 1], [1, 2, 0]])
    expect(slim.rounds[0][4].some(([e]) => e > 1)).toBe(false)
  })

  it('a pick outside its round has no column, so it is dropped', () => {
    expect(slim.rounds[0][4]).toEqual([[0, 2, 0, 1], [0, 5, 1, 0], [1, 2, 1, 0]])
  })

  it('the club list once, only clubs a pick used, in first-use order', () => {
    expect(slim.clubs).toEqual([['Arsenal', 'ARS', 'https://x/42.png'], ['Chelsea', 'CHE', 'https://x/49.png']])
  })

  it('reads back into lookups the wall can use', () => {
    const [r1, r2] = decodeLmsHistory(slim)
    expect(r1).toMatchObject({ roundNumber: 1, firstMatchweek: 2, lastMatchweek: 5 })
    expect(r1.survivors.get('me')).toEqual({ out: 5, won: true })
    expect(r1.survivors.get('kev')).toEqual({ out: 2, won: false })
    expect(r1.picks.get('me:5')).toEqual({ name: 'Chelsea', abbreviation: 'CHE', crest: 'https://x/49.png', result: 'eliminated' })
    expect(r1.picks.get('me:6')).toBeUndefined()
    expect(r2.picks.size).toBe(0)
    expect(r2.survivors.get('me')).toEqual({ out: 6, won: true })
  })

  it('is small: a 10-player season is a few kilobytes before compression', () => {
    const entries = Array.from({ length: 10 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`)
    const rounds = Array.from({ length: 20 }, (_, i) => ({ round_id: `r${i}`, round_number: i + 1, first_matchweek: i * 2 + 1, last_matchweek: i * 2 + 2 }))
    const picks = rounds.flatMap((r) => entries.map((e, j) => ({ round_id: r.round_id, entry_id: e, matchweek_number: r.first_matchweek, club_id: CLUBS[j % 3].club_id, result: 'survived' as const })))
    const big = buildLmsHistory({ entryIds: entries, clubs: CLUBS, rounds, survivors: [], picks })
    expect(JSON.stringify(big).length).toBeLessThan(6_000)
  })
})

/** A stand-in for the Supabase client: filters ignored (the rows are pre-filtered), `range` honoured. */
function fakeClient(tables: Record<string, unknown[]>) {
  const ranges: Array<[string, number, number]> = []
  const client = {
    from(table: string) {
      const rows = tables[table] ?? []
      const chain: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'not', 'in', 'order', 'is']) chain[m] = () => chain
      chain.range = (from: number, to: number) => {
        ranges.push([table, from, to])
        return Promise.resolve({ data: rows.slice(from, to + 1), error: null })
      }
      chain.then = (res: (v: unknown) => unknown) => res({ data: rows, error: null })
      return chain
    },
  }
  return { client: client as unknown as SupabaseClient, ranges }
}

describe('reading past PostgREST’s 1,000-row stop', () => {
  it('pages until a page comes back short: all 1,250 picks of a big pool arrive', async () => {
    const rounds = [{ round_id: 'r1', round_number: 1, first_matchweek: 1, last_matchweek: 38 }]
    const entries = Array.from({ length: 50 }, (_, i) => `e${i}`)
    const picks = entries.flatMap((e) => Array.from({ length: 25 }, (_, k) => ({ round_id: 'r1', entry_id: e, matchweek_number: k + 1, club_id: 'ars', result: 'survived' })))
    const { client, ranges } = fakeClient({ league_lms_rounds: rounds, league_lms_survivors: [], league_lms_picks: picks })
    const { history, error } = await readLmsHistory(client, 'pool', entries, CLUBS)
    expect(error).toBeNull()
    expect(history!.rounds[0][4]).toHaveLength(1250)
    expect(ranges.filter(([t]) => t === 'league_lms_picks').map(([, f, t]) => [f, t])).toEqual([[0, 999], [1000, 1999]])
  })

  it('counts each finished round’s winners', async () => {
    const { client } = fakeClient({
      league_lms_rounds: [{ round_id: 'r1', round_number: 1, first_matchweek: 2, last_matchweek: 5 }, { round_id: 'r2', round_number: 2, first_matchweek: 6, last_matchweek: 6 }],
      league_lms_survivors: [{ round_id: 'r1' }, { round_id: 'r1' }, { round_id: 'r2' }],
    })
    const { rounds } = await readLmsPastRounds(client, 'pool')
    expect(rounds).toEqual([
      { round_number: 1, first_matchweek: 2, last_matchweek: 5, winners: 2 },
      { round_number: 2, first_matchweek: 6, last_matchweek: 6, winners: 1 },
    ])
  })
})

describe('⚠ the routes keep their promises', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

  it("history reads picks with the member's own client, so the database's rules decide", () => {
    const src = read('app/api/pools/[pool_id]/lms/history/route.ts')
    expect(src).toMatch(/readLmsHistory\(\s*supabase,/)
    expect(src).toContain("if (!membership) return NextResponse.json({ error: 'Not a member of this pool' }, { status: 403 })")
    expect(src).toContain(".is('retired_at', null)")
  })

  it('/lms sends the past-rounds list, and the website page reads it', () => {
    expect(read('app/api/pools/[pool_id]/lms/route.ts')).toContain('past_rounds: pastRes.rounds')
    expect(read('app/pools/[pool_id]/page.tsx')).toContain('pastRounds: pastRes.rounds')
  })
})
