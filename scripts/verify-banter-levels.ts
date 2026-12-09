// =============================================================
// verify-banter-levels — Banter's browser-worked levels against the stored ones
// =============================================================
// READ-ONLY. For the largest World Cup pools (full tournament / progressive),
// runs the calculation Banter has always done in the browser
// (`computeMemberLevels`, over every pick and score row in the pool, i.e. the
// `/bulk` download) and compares it, member by member, with what the scoring
// path stored (`storedMemberLevels`, over `entry_xp_state` — the leaderboard's
// numbers). Level, level name, XP and the set of badges.
//
//   npx tsx scripts/verify-banter-levels.ts [N=5]
//
// Recommendation 4, step 3 (drafts/2026-12-08_all_picks_download_plan.md): the
// plan was to list every difference and its cause before switching, rather than
// assume either side is right.
//
// ⚠ RESULT, 2026-12-09 (5 largest pools, 651 members): level and XP IDENTICAL
// for all 651. Badges differ for 444, and the STORED side is the wrong one:
//   · dark_horse — 441 members. `entry_xp_state.earned_badge_ids` is the slim set
//     lib/push/badges.ts keeps to decide badge PUSHES, and it skips dark_horse by
//     design ("needs crowd %, v1"). Production: 0 entries hold it.
//   · legend — 36 stored-only. Production-wide, 445 of the 478 entries holding it
//     have total_xp below 7,500 (as low as 4,466): left from the pre-2026-07-26
//     XP formula. 11 entries over 7,700 XP lack it.
//   · top_dog — 5 stored-only. Banter's browser call never passes `totalEntries`
//     to computeFullXPBreakdown, which defaults it to 1, so Banter never awards it.
// So Banter's badges cannot move to the stored set until that set is right.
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
import { getPoolBulkDataUncached, getPoolDataUncached } from '../lib/poolData'
import { computeMemberLevels, storedMemberLevels } from '../app/pools/[pool_id]/community/memberLevels'

async function main() {
  const n = Number(process.argv[2] ?? 5)
  const admin = createAdminClient()

  // The largest World Cup score-mode pools, by live entries.
  const { data: pools, error } = await admin
    .from('pools')
    .select('pool_id, pool_code, pool_name, prediction_mode, created_at, pool_entries(count)')
    .is('league_season_id', null)
    .in('prediction_mode', ['full_tournament', 'progressive'])
  if (error) throw new Error(error.message)
  const ranked = (pools ?? [])
    .map((p) => ({ ...p, entries: (p.pool_entries as unknown as Array<{ count: number }>)[0]?.count ?? 0 }))
    .sort((a, b) => b.entries - a.entries)
    .slice(0, n)

  const totals = { members: 0, same: 0, level: 0, xp: 0, badges: 0 }
  for (const pool of ranked) {
    const data = await getPoolDataUncached(pool.pool_id, true)
    const bulk = await getPoolBulkDataUncached(pool.pool_id, true)
    const computed = computeMemberLevels({
      members: data.members, matches: data.matches, teams: data.teams, conductData: data.conductData,
      predictionMode: pool.prediction_mode, allPredictions: bulk.allPredictions, matchScores: bulk.matchScores,
      entryStats: data.entryStats, allBPGroupRankings: [], allBPThirdPlaceRankings: [], allBPKnockoutPicks: [],
      poolCreatedAt: pool.created_at,
    })

    const entryIds = data.members.flatMap((m) => (m.entries ?? []).map((e) => e.entry_id))
    const unlocked = new Map<string, Map<string, string>>()
    for (let i = 0; i < entryIds.length; i += 200) {
      // Paged: 200 entries can hold more than PostgREST's silent 1,000-row cap.
      for (let from = 0; ; from += 1000) {
        const { data: rows } = await admin
          .from('badge_unlocks').select('entry_id, badge_id, unlocked_at').in('entry_id', entryIds.slice(i, i + 200))
          .order('entry_id').order('badge_id').range(from, from + 999)
        for (const r of rows ?? []) {
          if (!unlocked.has(r.entry_id)) unlocked.set(r.entry_id, new Map())
          unlocked.get(r.entry_id)!.set(r.badge_id, r.unlocked_at)
        }
        if (!rows || rows.length < 1000) break
      }
    }
    const stored = storedMemberLevels(data.members, data.entryStats, unlocked)

    const diffs: string[] = []
    let same = 0
    for (const m of data.members) {
      const c = computed.get(m.user_id)!
      const s = stored.get(m.user_id)!
      const cb = c.badges.map((b) => b.id).sort().join(',')
      const sb = s.badges.map((b) => b.id).sort().join(',')
      const parts: string[] = []
      if (c.level !== s.level || c.level_name !== s.level_name) { parts.push(`level ${c.level}→${s.level}`); totals.level++ }
      if (c.total_xp !== s.total_xp) { parts.push(`xp ${c.total_xp}→${s.total_xp}`); totals.xp++ }
      if (cb !== sb) {
        const only = (a: string, b: string) => a.split(',').filter((x) => x && !b.split(',').includes(x))
        parts.push(`badges −[${only(cb, sb).join(' ')}] +[${only(sb, cb).join(' ')}]`)
        totals.badges++
      }
      if (parts.length) diffs.push(`  ${m.users.username}: ${parts.join('; ')}`)
      else same++
    }
    totals.members += data.members.length
    totals.same += same
    console.log(`${pool.pool_code} ${pool.pool_name} (${pool.prediction_mode}, ${pool.entries} entries, ${data.members.length} members): `
      + `${same} identical, ${diffs.length} differ`)
    for (const d of diffs.slice(0, 8)) console.log(d)
    if (diffs.length > 8) console.log(`  … and ${diffs.length - 8} more`)
  }
  console.log(`\nALL: ${totals.members} members, ${totals.same} identical; level differs ${totals.level}, XP differs ${totals.xp}, badges differ ${totals.badges}`)
}

main().catch((e) => { console.error(e); process.exit(1) })
