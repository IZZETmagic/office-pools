// =============================================================
// backfill-xp-events — store every World Cup entry's XP events, silently, once
// =============================================================
// DRY RUN BY DEFAULT: reads, works out what it would write, prints it, writes
// nothing. `--apply` writes. It never sends a notification and never touches
// any column but `entry_xp_state.xp_events` (migration 201 — apply that first).
//
//   npx tsx scripts/backfill-xp-events.ts            # dry run
//   npx tsx scripts/backfill-xp-events.ts --apply    # write (needs Ryan's yes)
//
// For every World Cup score-mode pool (full tournament / progressive), it runs
// the calculation the scoring path runs (`computePoolEntryAnalytics`) and stores
// each entry's XP events — the rows the app's Activity feed shows — so
// `/activity` can serve them instead of the app calling `/analytics` per entry.
//
// ⚠ IT WRITES AN ENTRY ONLY WHEN THE FRESH TOTAL XP EQUALS THE STORED ONE.
// computePoolEntryAnalytics does not stop on a failed read (2026-12-09: a dry run
// on a flaky connection computed 48 fewer entries and wrong badges for one), so
// a partial read must not become stored history. 46 entries were already known
// to differ from a fresh calculation; they are skipped and listed, not guessed.
//
// Idempotent: an entry whose stored events already match is not rewritten.
// Plan: drafts/2026-12-09_activity_without_per_entry_calls_plan.md (step 2).
// =============================================================

import { readFileSync } from 'fs'
import { resolve } from 'path'

;(() => {
  const envContent = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8')
  for (const line of envContent.split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const i = t.indexOf('=')
    if (i === -1) continue
    const k = t.slice(0, i).trim()
    let v = t.slice(i + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (!process.env[k]) process.env[k] = v
  }
})()

import { createAdminClient } from '../lib/supabase/server'
import { computePoolEntryAnalytics } from '../lib/analytics/entryAnalytics'

const APPLY = process.argv.includes('--apply')

async function withRetry<T>(what: string, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn()
    } catch (e) {
      if (attempt >= 3) throw e
      console.warn(`  retry ${attempt} — ${what}: ${(e as Error).message}`)
      await new Promise((r) => setTimeout(r, 1000 * attempt))
    }
  }
}

// Postgres stores jsonb with its keys reordered, so compare with keys sorted.
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`
  }
  return JSON.stringify(v ?? null)
}

async function main() {
  const admin = createAdminClient()
  console.log(APPLY ? '*** APPLY — writing ***' : 'dry run — nothing is written')

  const { data: pools, error } = await admin
    .from('pools')
    .select('pool_id, pool_code')
    .is('league_season_id', null)
    .in('prediction_mode', ['full_tournament', 'progressive'])
  if (error) throw new Error(error.message)

  let entries = 0, toWrite = 0, already = 0, written = 0, matchRows = 0, bonusRows = 0
  const skipped: string[] = []
  const failures: string[] = []

  for (const pool of pools ?? []) {
    try {
      const rows = await withRetry(`${pool.pool_code} compute`, () => computePoolEntryAnalytics(admin, pool.pool_id))
      if (rows.length === 0) continue
      const ids = rows.map((r) => r.entry_id)

      const stored = new Map<string, { total_xp: number; xp_events: unknown }>()
      for (let i = 0; i < ids.length; i += 200) {
        const { data: xs, error: xErr } = await admin
          .from('entry_xp_state').select('entry_id, total_xp, xp_events').in('entry_id', ids.slice(i, i + 200))
        if (xErr) throw new Error(`read failed: ${xErr.message}`)
        for (const x of xs ?? []) stored.set(x.entry_id, { total_xp: x.total_xp, xp_events: x.xp_events })
      }

      const updates: Array<{ entry_id: string; xp_events: unknown }> = []
      for (const r of rows) {
        entries++
        const before = stored.get(r.entry_id)
        if (!before) continue // no stored row: the next scoring run seeds it, events included
        if (before.total_xp !== r.total_xp) {
          skipped.push(`${pool.pool_code} ${r.entry_id}: stored ${before.total_xp} XP, fresh ${r.total_xp}`)
          continue
        }
        if (canonical(before.xp_events) === canonical(r.xp_events)) { already++; continue }
        toWrite++
        matchRows += r.xp_events.match.length
        bonusRows += r.xp_events.bonus.length
        updates.push({ entry_id: r.entry_id, xp_events: r.xp_events })
      }

      if (APPLY) {
        // `.update` of the one column — never an upsert, so nothing else on the
        // row can change and no row is created here.
        for (let i = 0; i < updates.length; i += 25) {
          await Promise.all(updates.slice(i, i + 25).map(async (u) => {
            const { error: e } = await admin.from('entry_xp_state')
              .update({ xp_events: u.xp_events }).eq('entry_id', u.entry_id)
            if (e) failures.push(`${pool.pool_code} ${u.entry_id}: ${e.message}`)
            else written++
          }))
        }
      }
    } catch (e) {
      failures.push(`${pool.pool_code}: ${(e as Error).message}`)
    }
  }

  console.log(`pools ${pools?.length ?? 0} · entries ${entries} · to write ${toWrite} · already stored ${already}`)
  console.log(`  rows they hold: ${matchRows} match XP, ${bonusRows} bonus XP`)
  console.log(`  skipped (fresh XP ≠ stored): ${skipped.length}`)
  for (const s of skipped.slice(0, 10)) console.log(`    ${s}`)
  if (APPLY) console.log(`WROTE: ${written}`)
  console.log(failures.length ? `✖ ${failures.length} problem(s):\n  ${failures.slice(0, 20).join('\n  ')}` : '✓ no problems')
  if (failures.length) process.exit(1)
}

main().catch((e) => { console.error(e); process.exit(1) })
