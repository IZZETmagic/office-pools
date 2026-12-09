// =============================================================
// catch-up-full-badge-set — store the full badge set, silently, once
// =============================================================
// DRY RUN BY DEFAULT: reads, works out what it would write, prints it, writes
// nothing. `--apply` writes. It never sends a notification and never creates a
// "Needs you" item: it does not touch lib/push.
//
//   npx tsx scripts/catch-up-full-badge-set.ts            # dry run
//   npx tsx scripts/catch-up-full-badge-set.ts --apply    # write (needs Ryan's yes)
//
// For every World Cup score-mode pool (full tournament / progressive):
//   1. `entry_xp_state.earned_badge_ids` becomes the FULL set the XP calculation
//      awards (`computePoolEntryAnalytics` → `earned_badges`), plus Top Dog if
//      it is stored now — `storedBadgeIds`, the rule lib/push/badges.ts uses
//      from the same deploy. Only that column is written; XP and level are not.
//   2. Every badge in that set with no `badge_unlocks` row gets one, so the
//      once-per-badge rule (`badgesToAnnounce`) stays silent about it when the
//      pool is next recalculated. Dated to the match the badge was earned in
//      where the calculation knows it; otherwise to the tournament's last
//      completed match — never "now", which would put a World Cup badge at the
//      top of Banter months later as if it had just happened.
//
// Idempotent: a second run finds nothing to do. Run it BEFORE the deploy that
// switches the writer, and once more after (in case a World Cup pool was
// recalculated in between). Plan: drafts/2026-12-09_store_the_full_badge_set_plan.md.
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
import { storedBadgeIds } from '../lib/badges/rules'

const APPLY = process.argv.includes('--apply')
const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1)
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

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

async function main() {
  const admin = createAdminClient()
  console.log(APPLY ? '*** APPLY — writing ***' : 'dry run — nothing is written')

  const { data: pools, error } = await admin
    .from('pools')
    .select('pool_id, pool_code, tournament_id, prediction_mode')
    .is('league_season_id', null)
    .in('prediction_mode', ['full_tournament', 'progressive'])
  if (error) throw new Error(error.message)

  const setsChanged = new Map<string, number>()
  const unlocksAdded = new Map<string, number>()
  let entries = 0, changedEntries = 0, setWrites = 0, unlockWrites = 0
  const failures: string[] = []

  for (const pool of pools ?? []) {
    try {
      const rows = await withRetry(`${pool.pool_code} compute`, () => computePoolEntryAnalytics(admin, pool.pool_id))
      if (rows.length === 0) continue
      const ids = rows.map((r) => r.entry_id)

      // When each match was completed, for dating unlocks. Raw `matches` on
      // purpose: every pool here is a World Cup pool (league_season_id IS NULL
      // above), so the fixtures module's World Cup-or-league decision is
      // already made, and this one-off only needs four columns.
      const { data: matches } = await admin
        // eslint-disable-next-line no-restricted-syntax
        .from('matches')
        .select('match_number, completed_at, match_date, is_completed')
        .eq('tournament_id', pool.tournament_id)
      const timeByNumber = new Map<number, string>()
      let lastCompleted: string | null = null
      for (const m of matches ?? []) {
        if (!m.is_completed) continue
        const t = (m.completed_at ?? m.match_date) as string
        timeByNumber.set(m.match_number as number, t)
        if (!lastCompleted || t > lastCompleted) lastCompleted = t
      }

      // Owner of each entry, for the unlock rows.
      const { data: entryRows } = await admin
        .from('pool_entries').select('entry_id, member_id').in('entry_id', ids.slice(0, 1000))
      const { data: memberRows } = await admin
        .from('pool_members').select('member_id, user_id').eq('pool_id', pool.pool_id)
      const userByMember = new Map((memberRows ?? []).map((m) => [m.member_id as string, m.user_id as string]))
      const userByEntry = new Map((entryRows ?? []).map((e) => [e.entry_id as string, userByMember.get(e.member_id as string) ?? null]))

      const stored = new Map<string, string[]>()
      const unlocked = new Map<string, Set<string>>()
      for (let i = 0; i < ids.length; i += 200) {
        const slice = ids.slice(i, i + 200)
        const { data: xs, error: xErr } = await admin
          .from('entry_xp_state').select('entry_id, earned_badge_ids').in('entry_id', slice)
        if (xErr) throw new Error(`read failed: ${xErr.message}`)
        for (const x of xs ?? []) stored.set(x.entry_id, x.earned_badge_ids ?? [])
        // ⚠ PAGED: 200 entries can hold more than 1,000 unlock rows, and
        // PostgREST caps a read at 1,000 without saying so.
        for (let from = 0; ; from += 1000) {
          const { data: us, error: uErr } = await admin
            .from('badge_unlocks').select('entry_id, badge_id').in('entry_id', slice)
            .order('entry_id').order('badge_id').range(from, from + 999)
          if (uErr) throw new Error(`read failed: ${uErr.message}`)
          for (const u of us ?? []) {
            if (!unlocked.has(u.entry_id)) unlocked.set(u.entry_id, new Set())
            unlocked.get(u.entry_id)!.add(u.badge_id)
          }
          if (!us || us.length < 1000) break
        }
      }

      const setUpdates: Array<{ entry_id: string; earned_badge_ids: string[] }> = []
      const unlockInserts: Array<Record<string, unknown>> = []
      for (const r of rows) {
        entries++
        const before = stored.get(r.entry_id)
        if (!before) continue // no stored row: the writer seeds it on the next recalculation
        const full = (r.earned_badges ?? []).map((b) => b.id)
        const next = storedBadgeIds(full, before)
        if (!sameSet(next, before)) {
          changedEntries++
          setUpdates.push({ entry_id: r.entry_id, earned_badge_ids: next })
          for (const b of next.filter((x) => !before.includes(x))) bump(setsChanged, `+${b}`)
          for (const b of before.filter((x) => !next.includes(x))) bump(setsChanged, `-${b}`)
        }
        const have = unlocked.get(r.entry_id) ?? new Set<string>()
        const earnedAt = new Map((r.earned_badges ?? []).map((b) => [b.id, b.earnedAt]))
        const userId = userByEntry.get(r.entry_id) ?? null
        for (const b of next) {
          if (have.has(b)) continue
          if (!userId) { failures.push(`${pool.pool_code} ${r.entry_id}: no owner for ${b}`); continue }
          const n = earnedAt.get(b)
          bump(unlocksAdded, b)
          unlockInserts.push({
            entry_id: r.entry_id, user_id: userId, pool_id: pool.pool_id, tournament_id: pool.tournament_id,
            badge_id: b, unlocked_at: (n !== undefined ? timeByNumber.get(n) : undefined) ?? lastCompleted ?? new Date().toISOString(),
          })
        }
      }

      if (APPLY) {
        // The set only. `.update` — never an upsert — so no other column of the
        // row can be touched, and a missing row is never created here.
        for (let i = 0; i < setUpdates.length; i += 25) {
          await Promise.all(setUpdates.slice(i, i + 25).map(async (u) => {
            const { error: e } = await admin.from('entry_xp_state')
              .update({ earned_badge_ids: u.earned_badge_ids }).eq('entry_id', u.entry_id)
            if (e) failures.push(`${pool.pool_code} ${u.entry_id}: set update failed — ${e.message}`)
            else setWrites++
          }))
        }
        for (let i = 0; i < unlockInserts.length; i += 500) {
          const batch = unlockInserts.slice(i, i + 500)
          const { error: e } = await admin.from('badge_unlocks')
            .upsert(batch, { onConflict: 'entry_id,badge_id', ignoreDuplicates: true })
          if (e) failures.push(`${pool.pool_code}: unlock insert failed — ${e.message}`)
          else unlockWrites += batch.length
        }
      }
    } catch (e) {
      failures.push(`${pool.pool_code}: ${(e as Error).message}`)
    }
  }

  const fmt = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'
  console.log(`pools ${pools?.length ?? 0} · entries ${entries} · sets to change ${changedEntries}`)
  console.log(`  set changes: ${fmt(setsChanged)}`)
  console.log(`  unlock rows to add: ${[...unlocksAdded.values()].reduce((a, b) => a + b, 0)} (${fmt(unlocksAdded)})`)
  if (APPLY) console.log(`WROTE: ${setWrites} sets, ${unlockWrites} unlock rows`)
  console.log(failures.length ? `✖ ${failures.length} problem(s):\n  ${failures.slice(0, 20).join('\n  ')}` : '✓ no problems')
  if (failures.length) process.exit(1)
}

main().catch((e) => { console.error(e); process.exit(1) })
