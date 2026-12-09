// =============================================================
// simulate-full-badge-set — what storing the FULL badge set would change
// =============================================================
// READ-ONLY. Writes nothing, pushes nothing.
//
// `entry_xp_state.earned_badge_ids` holds the slim set lib/push/badges.ts keeps
// to decide badge pushes (no Dark Horse; Legend left from the old XP formula).
// The plan is to store the full set the XP calculation already awards, plus Top
// Dog by the slim rule (so its pushes are unchanged). This measures, for every
// World Cup score-mode pool, what that would do:
//   · how many entries' stored sets change, badge by badge;
//   · how many `badge_unlocks` rows a catch-up would add;
//   · how many badge pushes would fire on the next recalculation WITHOUT a guard
//     (the diff against the old snapshot) — the reason the catch-up must be
//     silent and the push rule must skip badges already unlocked once.
//
//   npx tsx scripts/simulate-full-badge-set.ts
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

const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1)

async function main() {
  const admin = createAdminClient()
  const { data: pools, error } = await admin
    .from('pools')
    .select('pool_id, pool_code, prediction_mode')
    .is('league_season_id', null)
    .in('prediction_mode', ['full_tournament', 'progressive'])
  if (error) throw new Error(error.message)

  const added = new Map<string, number>()
  const removed = new Map<string, number>()
  const newUnlocks = new Map<string, number>()
  const pushesUnguarded = new Map<string, number>()
  let entries = 0, changed = 0, xpMismatch = 0, noRow = 0, failed = 0

  for (const pool of pools ?? []) {
    let rows
    try {
      rows = await computePoolEntryAnalytics(admin, pool.pool_id)
    } catch (e) {
      failed++
      console.error(`${pool.pool_code}: compute failed —`, (e as Error).message)
      continue
    }
    const ids = rows.map((r) => r.entry_id)
    if (ids.length === 0) continue
    const stored = new Map<string, { xp: number; badges: string[] }>()
    const unlocked = new Map<string, Set<string>>()
    for (let i = 0; i < ids.length; i += 200) {
      const slice = ids.slice(i, i + 200)
      const { data: xs } = await admin.from('entry_xp_state').select('entry_id, total_xp, earned_badge_ids').in('entry_id', slice)
      for (const x of xs ?? []) stored.set(x.entry_id, { xp: x.total_xp, badges: x.earned_badge_ids ?? [] })
      // Paged: 200 entries can hold more than PostgREST's silent 1,000-row cap.
      for (let from = 0; ; from += 1000) {
        const { data: us } = await admin.from('badge_unlocks').select('entry_id, badge_id').in('entry_id', slice)
          .order('entry_id').order('badge_id').range(from, from + 999)
        for (const u of us ?? []) {
          if (!unlocked.has(u.entry_id)) unlocked.set(u.entry_id, new Set())
          unlocked.get(u.entry_id)!.add(u.badge_id)
        }
        if (!us || us.length < 1000) break
      }
    }

    for (const r of rows) {
      entries++
      const before = stored.get(r.entry_id)
      if (!before) { noRow++; continue }
      if (before.xp !== r.total_xp) xpMismatch++
      const full = new Set((r.earned_badges ?? []).map((b) => b.id))
      // Top Dog stays on the slim rule (current #1), so its pushes are unchanged.
      if (before.badges.includes('top_dog')) full.add('top_dog')
      const old = new Set(before.badges)
      const plus = [...full].filter((b) => !old.has(b))
      const minus = [...old].filter((b) => !full.has(b))
      if (plus.length || minus.length) changed++
      for (const b of plus) { bump(added, b); bump(pushesUnguarded, b) }
      for (const b of minus) bump(removed, b)
      const u = unlocked.get(r.entry_id) ?? new Set()
      for (const b of full) if (!u.has(b)) bump(newUnlocks, b)
    }
  }

  const fmt = (m: Map<string, number>) =>
    [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'
  console.log(`World Cup score-mode pools: ${pools?.length ?? 0} (${failed} failed to compute)`)
  console.log(`Entries with an XP row computed: ${entries} (${noRow} have no stored row; ${xpMismatch} stored XP differs from a fresh compute)`)
  console.log(`Entries whose stored badge set would change: ${changed}`)
  console.log(`  added:   ${fmt(added)}`)
  console.log(`  removed: ${fmt(removed)}`)
  console.log(`badge_unlocks rows a catch-up would add: ${fmt(newUnlocks)}`)
  console.log(`Badge pushes the next recalculation would fire WITHOUT a guard: ${[...pushesUnguarded.values()].reduce((a, b) => a + b, 0)} (${fmt(pushesUnguarded)})`)
}

main().catch((e) => { console.error(e); process.exit(1) })
