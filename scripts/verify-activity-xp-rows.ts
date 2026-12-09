// =============================================================
// verify-activity-xp-rows — the served XP rows against the phone's
// =============================================================
// READ-ONLY. For every World Cup score-mode pool and every entry in it, builds
// the Activity feed's XP rows two ways and compares them row by row:
//   PHONE  — what the app builds today: the `/analytics` route's calculation
//            (computeFullXPBreakdown with the crowd split counted in the
//            database, the pool size and every badge ever unlocked), mapped the
//            way mobile/lib/useActivity.ts (appendXPEvents) maps it;
//   SERVED — what `/activity?xp=1` will send: `lib/activity/xpRows.ts` over the
//            XP events the scoring path computes (`computePoolEntryAnalytics`,
//            i.e. what the backfill stores) plus the stored badges and unlocks.
// Reports rows only one side has, rows whose title differs, and — separately —
// badge rows whose DATE differs (expected: a real unlock time replaces the
// phone's "last match of the tournament").
//
//   npx tsx scripts/verify-activity-xp-rows.ts [N | POOLCODE]   (N largest pools, or one pool; default all)
//
// Recommendation 5, step 2 (drafts/2026-12-09_activity_without_per_entry_calls_plan.md).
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
import { buildXpRows, type XpFeedItem } from '../lib/activity/xpRows'
import { readCompletedMatchTimes } from '../lib/fixtures/completedMatchTimes'
import { getScoringSource, readEntryScoring, readMatchScores } from '../lib/scoring/readSource'
import { fetchAllPages } from '../lib/poolData'
import { computeFullXPBreakdown } from '../app/pools/[pool_id]/analytics/xpSystem'
import {
  applyCrowdOverlay, computeStreaks, crowdConsensusFromAggregate, matchScoresToPredictionResults,
} from '../app/pools/[pool_id]/analytics/analyticsHelpers'

type Row = { id: string; title: string; at: string; source: string }

async function main() {
  // A number = the N largest pools; anything else = one pool code.
  const arg = process.argv[2]
  const limit = arg && /^\d+$/.test(arg) ? Number(arg) : Infinity
  const onlyCode = arg && !/^\d+$/.test(arg) ? arg : null
  const admin = createAdminClient()

  const { data: poolRows, error } = await admin
    .from('pools')
    .select('pool_id, pool_code, pool_name, tournament_id, prediction_mode, pool_entries(count)')
    .is('league_season_id', null)
    .in('prediction_mode', ['full_tournament', 'progressive'])
  if (error) throw new Error(error.message)
  const pools = (poolRows ?? [])
    .map((p) => ({ ...p, n: (p.pool_entries as unknown as Array<{ count: number }>)[0]?.count ?? 0 }))
    .filter((p) => !onlyCode || p.pool_code === onlyCode)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)

  let entries = 0, identicalEntries = 0, rows = 0
  let onlyPhone = 0, onlyServed = 0, titleDiff = 0, matchDateDiff = 0, badgeDateDiff = 0
  const examples: string[] = []
  const failures: string[] = []

  for (const pool of pools) {
    try {
      // ---- shared reads ---------------------------------------------------
      const source = await getScoringSource(admin, pool.pool_id, pool.prediction_mode)
      // The /analytics route reads the World Cup tables directly; this mirrors it.
      // eslint-disable-next-line no-restricted-syntax
      const { data: matchRows } = await admin.from('matches')
        .select('*, home_team:teams!matches_home_team_id_fkey(country_name, country_code, flag_url), away_team:teams!matches_away_team_id_fkey(country_name, country_code, flag_url)')
        .eq('tournament_id', pool.tournament_id)
      const matches = (matchRows ?? []).map((m: Record<string, unknown>) => ({
        ...m,
        home_team: Array.isArray(m.home_team) ? m.home_team[0] ?? null : m.home_team,
        away_team: Array.isArray(m.away_team) ? m.away_team[0] ?? null : m.away_team,
      })) as never[]
      const completedIds = new Set((matches as Array<{ match_id: string; is_completed: boolean }>).filter((m) => m.is_completed).map((m) => m.match_id))
      const { data: members } = await admin.from('pool_members')
        .select('member_id, joined_at, pool_entries(entry_id, entry_name, predictions_submitted_at, created_at, retired_at)')
        .eq('pool_id', pool.pool_id)
      type E = { entry_id: string; entry_name: string; predictions_submitted_at: string | null; created_at: string; retired_at: string | null }
      const allEntries = (members ?? []).flatMap((m) => ((m.pool_entries ?? []) as E[]).map((e) => ({ ...e, joined_at: m.joined_at as string })))
      const totalEntries = allEntries.length // the route counts every entry of every member
      const ids = allEntries.map((e) => e.entry_id)
      if (ids.length === 0) continue

      const preds = await fetchAllPages<Record<string, unknown>>('predictions', (from, to) =>
        // eslint-disable-next-line no-restricted-syntax
        admin.from('predictions').select('prediction_id, entry_id, match_id, predicted_home_score, predicted_away_score, predicted_home_pso, predicted_away_pso, predicted_winner_team_id')
          .in('entry_id', ids).order('entry_id').order('match_id').range(from, to), true)
      const scores = await readMatchScores(admin, ids, source)
      const scoring = await readEntryScoring(admin, ids, source)
      const { data: agg } = await admin.rpc('pool_match_prediction_accuracy', { p_pool_id: pool.pool_id, p_submitted_only: true })
      const crowd = crowdConsensusFromAggregate(matches as never, (agg ?? []) as never)

      const stored = new Map<string, { earned: string[]; highest: number; current: number }>()
      const unlocked = new Map<string, Map<string, string>>()
      for (let i = 0; i < ids.length; i += 200) {
        const slice = ids.slice(i, i + 200)
        const { data: xs } = await admin.from('entry_xp_state').select('entry_id, earned_badge_ids, highest_level_reached, current_level').in('entry_id', slice)
        for (const x of xs ?? []) stored.set(x.entry_id, { earned: x.earned_badge_ids ?? [], highest: x.highest_level_reached ?? 1, current: x.current_level ?? 1 })
        for (let from = 0; ; from += 1000) {
          const { data: us } = await admin.from('badge_unlocks').select('entry_id, badge_id, unlocked_at').in('entry_id', slice)
            .order('entry_id').order('badge_id').range(from, from + 999)
          for (const u of us ?? []) {
            if (!unlocked.has(u.entry_id)) unlocked.set(u.entry_id, new Map())
            unlocked.get(u.entry_id)!.set(u.badge_id, u.unlocked_at)
          }
          if (!us || us.length < 1000) break
        }
      }
      const { times } = await readCompletedMatchTimes(admin, [pool.tournament_id])
      const served = await computePoolEntryAnalytics(admin, pool.pool_id)
      const eventsByEntry = new Map(served.map((r) => [r.entry_id, r.xp_events]))

      let latest: string | null = null
      for (const [k, v] of times) if (k.startsWith(`${pool.tournament_id}:`) && (!latest || v > latest)) latest = v

      for (const e of allEntries) {
        if (e.retired_at) continue
        entries++
        // ---- PHONE: the /analytics calculation, mapped like appendXPEvents ----
        const entryPreds = preds.filter((p) => p.entry_id === e.entry_id) as never[]
        const entryScores = scores.filter((s) => (s as { entry_id: string }).entry_id === e.entry_id)
        const predResults = matchScoresToPredictionResults(entryScores as never, completedIds)
        const st = stored.get(e.entry_id)
        const xp = computeFullXPBreakdown({
          predictionResults: predResults, matches: matches as never, crowdData: applyCrowdOverlay(crowd, entryPreds),
          streaks: computeStreaks(predResults), entryPredictions: entryPreds,
          entryRank: scoring.get(e.entry_id)?.current_rank ?? null, totalMatches: matches.length, totalEntries,
          everEarnedBadgeIds: [...(unlocked.get(e.entry_id)?.keys() ?? [])],
          everReachedLevel: st ? Math.max(st.highest, st.current) : undefined,
        })
        const phone: Row[] = []
        for (const m of xp.matchXP) {
          if (!(m.multipliedXP > 0)) continue
          const at = times.get(`${pool.tournament_id}:${m.matchNumber}`)
          if (at) phone.push({ id: `xp_gain-${e.entry_id}-match-${m.matchNumber}`, title: `+${m.multipliedXP} XP — Match ${m.matchNumber}`, at, source: 'match' })
        }
        for (const b of xp.bonusEvents) {
          if (!(b.xp > 0)) continue
          const at = b.matchNumber ? times.get(`${pool.tournament_id}:${b.matchNumber}`) : undefined
          if (at) phone.push({ id: `xp_gain-${e.entry_id}-bonus-${b.type}-${b.matchNumber ?? 'na'}`, title: `+${b.xp} XP bonus — ${b.label}`, at, source: 'bonus' })
        }
        const fb = latest ?? e.predictions_submitted_at ?? e.created_at ?? e.joined_at
        for (const b of xp.earnedBadges) {
          if (!(b.xpBonus > 0)) continue
          phone.push({ id: `xp_gain-${e.entry_id}-badge-${b.id}`, title: `${b.name} badge — +${b.xpBonus} XP`, at: fb, source: 'badge' })
        }

        // ---- SERVED: lib/activity/xpRows.ts over what the backfill stores ----
        const ever = unlocked.get(e.entry_id) ?? new Map<string, string>()
        const shown = [...new Set([...(st?.earned ?? []), ...[...ever.keys()].filter((id) => id !== 'top_dog')])]
        const items: XpFeedItem[] = buildXpRows([{
          entryId: e.entry_id, entryName: e.entry_name, poolId: pool.pool_id, poolName: pool.pool_name,
          tournamentId: pool.tournament_id, predictionsSubmittedAt: e.predictions_submitted_at,
          entryCreatedAt: e.created_at, joinedAt: e.joined_at, events: eventsByEntry.get(e.entry_id) ?? null,
          badges: shown.map((id) => ({ id, unlockedAt: ever.get(id) ?? null })),
        }], times)
        const servedRows: Row[] = items.map((i) => ({ id: i.activity_id, title: i.title, at: i.created_at, source: String(i.metadata.source) }))

        // ---- compare ----
        const p = new Map(phone.map((r) => [r.id, r]))
        const s = new Map(servedRows.map((r) => [r.id, r]))
        let same = true
        for (const [id, r] of p) {
          rows++
          const o = s.get(id)
          if (!o) { onlyPhone++; same = false; if (examples.length < 12) examples.push(`${pool.pool_code} phone-only ${r.title}`); continue }
          if (o.title !== r.title) { titleDiff++; same = false; if (examples.length < 12) examples.push(`${pool.pool_code} title: "${r.title}" vs "${o.title}"`) }
          if (o.at !== r.at) {
            if (r.source === 'badge') badgeDateDiff++
            else { matchDateDiff++; same = false }
          }
        }
        for (const [id, r] of s) {
          if (!p.has(id)) { onlyServed++; same = false; if (examples.length < 12) examples.push(`${pool.pool_code} served-only ${r.title}`) }
        }
        if (same) identicalEntries++
      }
    } catch (err) {
      failures.push(`${pool.pool_code}: ${(err as Error).message}`)
    }
  }

  console.log(`pools ${pools.length} · entries ${entries} · phone rows ${rows}`)
  console.log(`entries identical (ignoring badge dates): ${identicalEntries}`)
  console.log(`  rows only the phone makes: ${onlyPhone}`)
  console.log(`  rows only the server makes: ${onlyServed}`)
  console.log(`  rows with a different title: ${titleDiff}`)
  console.log(`  match/bonus rows with a different date: ${matchDateDiff}`)
  console.log(`  badge rows with a different date (real unlock time): ${badgeDateDiff}`)
  for (const x of examples) console.log(`    ${x}`)
  console.log(failures.length ? `✖ ${failures.length} problem(s):\n  ${failures.slice(0, 10).join('\n  ')}` : '✓ no problems')
}

main().catch((e) => { console.error(e); process.exit(1) })
