// =============================================================
// verify-matchweek-picks — the per-week read shows exactly what /bulk showed
// =============================================================
// READ-ONLY. For one league pool, for every member as the viewer and every
// matchweek up to one past the open one, compares:
//   OLD — what `/bulk` hands that viewer (every pick in the pool, gated with the
//         whole season's reveal context), narrowed to the week;
//   NEW — what `/matchweek-picks` hands them for that week (`readMatchweekPicks`).
// Scorelines and Results-depth taps are compared separately. Any difference is a
// pick the Showdown screens would now draw differently.
//
//   npx tsx scripts/verify-matchweek-picks.ts [POOL_CODE]   (default DDWRW6SU)
//
// Recommendation 4, step 1 (drafts/2026-12-08_all_picks_download_plan.md).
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
import { readAllLeaguePredictions, readLeagueRevealContext } from '../lib/league/read'
import { readMatchweekPicks } from '../lib/league/matchweekPicks'
import { matchweekKey } from '../lib/competitionRounds'
import {
  bypassesRevealGate,
  computeReveal,
  gatePoolPredictions,
  type PredictionMode,
} from '../lib/predictions/revealGate'

async function main() {
  const code = process.argv[2] ?? 'DDWRW6SU'
  const admin = createAdminClient()
  const now = new Date()

  const { data: pool, error: poolErr } = await admin
    .from('pools')
    .select('pool_id, pool_name, prediction_mode, prediction_deadline, league_season_id, league_mode, league_depth')
    .eq('pool_code', code)
    .single()
  if (poolErr || !pool?.league_season_id) throw new Error(`no league pool ${code}: ${poolErr?.message ?? 'not a league pool'}`)
  const mode = (pool.prediction_mode ?? 'full_tournament') as PredictionMode

  const { data: members } = await admin
    .from('pool_members').select('member_id, user_id, role').eq('pool_id', pool.pool_id)
  const { data: entries } = await admin
    .from('pool_entries').select('entry_id, member_id').eq('pool_id', pool.pool_id).is('retired_at', null)
  const { data: allOwned } = await admin
    .from('pool_entries').select('entry_id, member_id').eq('pool_id', pool.pool_id)
  const entryIds = (entries ?? []).map((e) => e.entry_id as string)

  // ---- OLD: the /bulk pipeline, once for the pool ----
  const all = await readAllLeaguePredictions(admin, entryIds)
  if (all.error) throw new Error(all.error)
  const ctx = await readLeagueRevealContext(admin, pool.league_season_id)
  if (ctx.error) throw new Error(ctx.error)
  const reveal = computeReveal({ prediction_mode: mode, prediction_deadline: pool.prediction_deadline }, ctx.roundStates, now)

  const { data: weeks } = await admin
    .from('league_matchweeks').select('matchweek_number, lock_at').eq('season_id', pool.league_season_id).order('matchweek_number')
  const locked = (weeks ?? []).filter((w) => w.lock_at && new Date(w.lock_at) <= now).map((w) => w.matchweek_number as number)
  const lastLocked = locked.length ? Math.max(...locked) : 0
  const toCheck = (weeks ?? []).map((w) => w.matchweek_number as number).filter((n) => n <= lastLocked + 2)

  console.log(`${pool.pool_name} (${code}) · ${pool.league_mode}/${pool.league_depth} · ${entryIds.length} entries · `
    + `${all.predictions.length} scorelines + ${all.outcomes.length} taps in the season · weeks 1–${Math.max(...toCheck)} (${locked.length} locked)`)

  let compared = 0
  let rows = 0
  const problems: string[] = []

  for (const m of members ?? []) {
    const own = (allOwned ?? []).filter((e) => e.member_id === m.member_id).map((e) => e.entry_id as string)
    const seesEverything = bypassesRevealGate({ isLeague: true, isPoolAdmin: m.role === 'admin', isSuperAdminViewing: false })
    const gate = <T extends { entry_id: string; match_id: string }>(r: T[]) =>
      gatePoolPredictions({ predictions: r, ownEntryIds: own, isAdmin: seesEverything, reveal, matchStageById: ctx.stageById })
    const oldScores = gate(all.predictions)
    const oldTaps = gate(all.outcomes)

    for (const n of toCheck) {
      const key = matchweekKey(n)
      const inWeek = (fixtureId: string) => ctx.stageById.get(fixtureId) === key
      const before = new Set([
        ...oldScores.filter((p) => inWeek(p.match_id)).map((p) => `S ${p.entry_id} ${p.match_id} ${p.predicted_home_score}-${p.predicted_away_score}`),
        ...oldTaps.filter((p) => inWeek(p.match_id)).map((p) => `T ${p.entry_id} ${p.match_id} ${p.outcome}`),
      ])
      const { data, error } = await readMatchweekPicks(admin, {
        poolId: pool.pool_id, seasonId: pool.league_season_id, predictionMode: mode,
        predictionDeadline: pool.prediction_deadline, matchweek: n, ownEntryIds: own, seesEverything, now,
      })
      if (error || !data) { problems.push(`member ${m.member_id} MW${n}: ${error ?? 'no data'}`); continue }
      const after = new Set([
        ...data.predictions.map((p) => `S ${p.entry_id} ${p.match_id} ${p.predicted_home_score}-${p.predicted_away_score}`),
        ...data.outcomes.map((p) => `T ${p.entry_id} ${p.match_id} ${p.outcome}`),
      ])
      compared++
      rows += after.size
      const missing = [...before].filter((x) => !after.has(x))
      const extra = [...after].filter((x) => !before.has(x))
      if (missing.length || extra.length) {
        problems.push(`member ${m.member_id} (${m.role}) MW${n}: ${missing.length} missing, ${extra.length} extra`
          + (extra.length ? ` e.g. ${extra[0]}` : '') + (missing.length ? ` e.g. ${missing[0]}` : ''))
      }
      const rivalsShown = data.predictions.concat(data.outcomes as never).some((p: { entry_id: string }) => !own.includes(p.entry_id))
      if (!data.locked && rivalsShown) problems.push(`member ${m.member_id} MW${n}: OPEN week shows a rival's pick`)
    }
  }

  console.log(`${members?.length ?? 0} viewers × ${toCheck.length} weeks = ${compared} comparisons, ${rows} picks shown in all`)
  if (problems.length) {
    console.log(`✖ ${problems.length} difference(s):`)
    for (const p of problems.slice(0, 20)) console.log('  ' + p)
    process.exit(1)
  }
  console.log('✓ identical: every viewer sees exactly the same picks, week by week, as /bulk gave them')
}

main().catch((e) => { console.error(e); process.exit(1) })
