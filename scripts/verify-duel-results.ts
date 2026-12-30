// =============================================================
// verify-duel-results — every settled duel says what the scores say
// =============================================================
// Works every settled Showdown duel out again from what the two entries scored that matchweek, and
// prints each one whose scores, points or result (237) are not what is stored. Read-only.
//
// Run it before 237 and again after: the answer must be the same. Before 237 there is no result to
// compare, and it says so.
//
// Run: npx tsx scripts/verify-duel-results.ts            (the live tables)
//      npx tsx scripts/verify-duel-results.ts <folder>   (a copy: one <table>.json per table)
// Exit code is 1 if anything differs.
//
// ⚠ A duel is settled once. If a match is corrected after that, the duel keeps what it paid and is
// rightly listed here.
// =============================================================

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const folder = process.argv[2]
let db: SupabaseClient | null = null
if (!folder) {
  for (const line of readFileSync(resolve(process.cwd(), '.env.local'), 'utf8').split('\n')) {
    const i = line.indexOf('=')
    if (i < 0 || line.trim().startsWith('#')) continue
    const k = line.slice(0, i).trim()
    if (!process.env[k]) process.env[k] = line.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, '$2')
  }
  db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
}

/** A whole table, a thousand rows at a time (PostgREST stops there without saying so). */
async function read(table: string, columns: string, order: string[]): Promise<Row[]> {
  if (!db) return JSON.parse(readFileSync(resolve(folder, `${table}.json`), 'utf8'))
  const rows: Row[] = []
  for (;;) {
    let q = db.from(table).select(columns)
    for (const o of order) q = q.order(o)
    const { data, error } = await q.range(rows.length, rows.length + 999)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...(data as unknown as Row[]))
    if (data.length < 1000) return rows
  }
}

/** What a duel pays and who won it, from the two scores alone. Chips are not known here. */
function settle(a: number, b: number | null, aLeft: boolean, bLeft: boolean) {
  if (b === null) return { points_a: aLeft ? 0 : 250, points_b: null, result: 'none' }
  if (aLeft || bLeft) return { points_a: aLeft ? 0 : 250, points_b: bLeft ? 0 : 250, result: 'none' }
  if (a === b) return { points_a: 250, points_b: 250, result: 'draw' }
  return a > b ? { points_a: 500, points_b: 0, result: 'a' } : { points_a: 0, points_b: 500, result: 'b' }
}

async function main() {
  const [duels, entries, scores] = await Promise.all([
    // Every column, so this also runs before 237 has added `result`.
    read('league_duels', '*', ['duel_id']),
    read('pool_entries', 'entry_id, retired_at', ['entry_id']),
    read('league_match_scores', 'entry_id, fixture_id, pool_id, matchweek_number, total_points', ['entry_id', 'fixture_id']),
  ])

  const settled = duels.filter((d) => d.settled_at)
  if (!settled.length) throw new Error('no settled duels were read, so nothing was checked')
  const hasResult = duels.every((d) => 'result' in d)

  const leftAt = new Map(entries.map((e) => [e.entry_id, e.retired_at ? +new Date(e.retired_at) : Infinity]))
  const scored = new Map<string, number>()
  for (const s of scores) {
    const k = `${s.pool_id}|${s.entry_id}|${s.matchweek_number}`
    scored.set(k, (scored.get(k) ?? 0) + s.total_points)
  }

  const wrong: string[] = []
  const tally = new Map<string, number>()
  for (const d of settled) {
    const at = +new Date(d.settled_at)
    const of = (entry: string) => scored.get(`${d.pool_id}|${entry}|${d.matchweek_number}`) ?? 0
    // Somebody who left after it settled was still an opponent.
    const gone = (entry: string | null) => entry !== null && (leftAt.get(entry) ?? Infinity) <= at
    const a = of(d.entry_a), b = d.entry_b ? of(d.entry_b) : null
    const want: Row = { accuracy_a: a, accuracy_b: b, ...settle(a, b, gone(d.entry_a), gone(d.entry_b)) }
    if (!hasResult) delete want.result
    const off = Object.keys(want).filter((k) => want[k] !== d[k])
    if (off.length) {
      wrong.push(`duel ${d.duel_id}, matchweek ${d.matchweek_number}: ` +
        off.map((k) => `${k} is ${d[k]}, should be ${want[k]}`).join('; '))
    }
    const said = hasResult ? String(d.result) : `${d.points_a}/${d.points_b}`
    tally.set(said, (tally.get(said) ?? 0) + 1)
  }
  for (const d of duels) if (!d.settled_at && hasResult && d.result !== null) wrong.push(`duel ${d.duel_id} has a result and is not settled`)

  for (const w of wrong) console.log(`✗ ${w}`)
  console.log(`${settled.length} settled duels: ${[...tally].sort().map(([k, n]) => `${k} ×${n}`).join(', ')}`)
  if (!hasResult) console.log('There is no result column yet, so only scores and points were compared.')
  console.log(wrong.length ? `${wrong.length} differ` : 'All of them match.')
  process.exit(wrong.length ? 1 : 0)
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
