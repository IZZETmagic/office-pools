// =============================================================
// League form dots are the last five games PLAYED, in the order played.
// =============================================================
// `readLeagueFormByEntry` used to order by `fixture_number`, which runs 1–380
// in fixture-list order. That is not kickoff order: 13 of the Premier League's
// 38 matchweeks number their games out of kickoff order, and a postponed game
// keeps its old number. Measured 2026-12-08, the dots of 40 of 51 league
// entries in production were wrong.
//
// The fake client below APPLIES the order and limit the function asks for, so
// these tests pin the dots that come out, not just the call that was made.
// =============================================================

import { describe, it, expect } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readLeagueFormByEntry } from '@/lib/league/read'

type Row = { entry_id: string; score_type: string; fixture_number: number; kicked_off_at: string | null }

/** A query builder that honours eq / order / limit over an in-memory table. */
function fakeAdmin(rows: Row[]) {
  const calls: { order: Array<{ col: string; ascending: boolean; nullsFirst?: boolean }> } = { order: [] }
  const client = {
    from() {
      let out = rows.slice()
      const orders: Array<{ col: keyof Row; ascending: boolean; nullsFirst?: boolean }> = []
      let limit = Infinity
      const q = {
        select() { return q },
        eq() { return q },
        order(col: keyof Row, opts: { ascending: boolean; nullsFirst?: boolean }) {
          orders.push({ col, ...opts })
          calls.order.push({ col: String(col), ...opts })
          return q
        },
        limit(n: number) { limit = n; return q },
        then(resolve: (v: { data: Row[]; error: null }) => unknown) {
          out.sort((a, b) => {
            for (const o of orders) {
              const av = a[o.col], bv = b[o.col]
              if (av === bv) continue
              // Postgres default: NULLS FIRST for DESC, NULLS LAST for ASC.
              const nullsFirst = o.nullsFirst ?? !o.ascending
              if (av === null) return nullsFirst ? -1 : 1
              if (bv === null) return nullsFirst ? 1 : -1
              const cmp = av < bv ? -1 : 1
              return o.ascending ? cmp : -cmp
            }
            return 0
          })
          out = out.slice(0, limit)
          return Promise.resolve({ data: out, error: null }).then(resolve)
        },
      }
      return q
    },
  }
  return { client: client as unknown as SupabaseClient, calls }
}

const at = (d: string) => `2026-${d}:00+00:00`

describe('readLeagueFormByEntry — form is the order the games were played', () => {
  it('orders by kickoff, with the fixture number only as a tie-break', async () => {
    const { client, calls } = fakeAdmin([])
    await readLeagueFormByEntry(client, 'p1')
    expect(calls.order.map((o) => o.col)).toEqual(['kicked_off_at', 'fixture_number'])
    expect(calls.order[0]).toMatchObject({ ascending: false, nullsFirst: false })
  })

  it('a postponed game played last is the newest dot, whatever its number', async () => {
    // Fixture 3 was postponed out of matchweek 1 and played after fixture 12.
    const { client } = fakeAdmin([
      { entry_id: 'e1', score_type: 'exact', fixture_number: 3, kicked_off_at: at('12-06T20:00') },
      { entry_id: 'e1', score_type: 'miss', fixture_number: 12, kicked_off_at: at('11-29T15:00') },
      { entry_id: 'e1', score_type: 'winner', fixture_number: 11, kicked_off_at: at('11-28T20:00') },
    ])
    const { form } = await readLeagueFormByEntry(client, 'p1', 3)
    // Oldest to newest, left to right: 11, 12, then the postponed 3.
    expect(form.get('e1')).toEqual(['winner', 'miss', 'exact'])
  })

  it('a weekend numbered out of kickoff order reads in kickoff order', async () => {
    // Sunday's game has the lower number; Saturday's kicked off first.
    const { client } = fakeAdmin([
      { entry_id: 'e1', score_type: 'miss', fixture_number: 141, kicked_off_at: at('12-07T16:30') },
      { entry_id: 'e1', score_type: 'exact', fixture_number: 148, kicked_off_at: at('12-06T12:30') },
    ])
    const { form } = await readLeagueFormByEntry(client, 'p1', 2)
    expect(form.get('e1')).toEqual(['exact', 'miss'])
  })

  it('keeps the last N per entry, and each entry its own', async () => {
    const rows: Row[] = []
    for (let i = 1; i <= 7; i++) {
      rows.push({ entry_id: 'a', score_type: `a${i}`, fixture_number: i, kicked_off_at: at(`11-${String(i).padStart(2, '0')}T15:00`) })
      rows.push({ entry_id: 'b', score_type: `b${i}`, fixture_number: i, kicked_off_at: at(`11-${String(i).padStart(2, '0')}T15:00`) })
    }
    const { form } = await readLeagueFormByEntry(client(rows), 'p1')
    expect(form.get('a')).toEqual(['a3', 'a4', 'a5', 'a6', 'a7'])
    expect(form.get('b')).toEqual(['b3', 'b4', 'b5', 'b6', 'b7'])
  })

  it('a row with no kickoff is never taken as the newest', async () => {
    const { client } = fakeAdmin([
      { entry_id: 'e1', score_type: 'exact', fixture_number: 5, kicked_off_at: null },
      { entry_id: 'e1', score_type: 'miss', fixture_number: 4, kicked_off_at: at('12-01T15:00') },
    ])
    const { form } = await readLeagueFormByEntry(client, 'p1', 1)
    expect(form.get('e1')).toEqual(['miss'])
  })
})

function client(rows: Row[]) {
  return fakeAdmin(rows).client
}
