// =============================================================
// verify-bulk-lighter.ts — READ-ONLY
// =============================================================
// Item 2 of drafts/2026-12-09_finishing_the_open_recommendations_plan.md
// (recommendation 4, step 4): a league pool's `/bulk` skips the World Cup path.
//
// For every league pool, and for every member of it as the viewer plus a super
// admin viewing without joining, this builds the response two ways and compares
// them field by field (canonical, keys sorted — never JSON text):
//   OLD = production's logic before 2026-12-09, copied verbatim below
//         (getPoolBulkDataUncached, then the route's league branch and gate);
//   NEW = buildLeagueBulkResponse.
// It also counts the database requests each makes (by counting fetches to the
// Supabase URL), so the saving is measured rather than claimed. The old route
// also read the cache switch first (`isPoolCacheEnabled`), which is outside
// getPoolBulkDataUncached — add 1 to OLD's count for the real route.
//
//   npx tsx scripts/verify-bulk-lighter.ts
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
import { getPoolBulkDataUncached } from '../lib/poolData'
import { readAllLeaguePredictions, readLeagueRevealContext } from '../lib/league/read'
import { bypassesRevealGate, computeReveal, gatePoolPredictions, type PredictionMode } from '../lib/predictions/revealGate'
import { buildLeagueBulkResponse } from '../lib/pools/bulkResponse'
import type { PredictionData } from '../app/pools/[pool_id]/types'

// --- request counting --------------------------------------------------------
const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
let requests = 0
const realFetch = globalThis.fetch
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (SUPABASE && url.startsWith(SUPABASE)) requests++
  return realFetch(input, init)
}) as typeof fetch

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`
  }
  return JSON.stringify(v ?? null)
}
/** What the client receives is serialised — compare that form on both sides. */
const wire = (d: unknown) => JSON.parse(JSON.stringify(d))

type Pool = { pool_id: string; pool_name: string; prediction_mode: string | null; prediction_deadline: string | null; tournament_id: string | null; league_season_id: string }
type Membership = { member_id: string; role: string } | null
type Admin = ReturnType<typeof createAdminClient>

// --- OLD: production's route logic before 2026-12-09, verbatim ---------------
async function oldResponse(admin: Admin, pool: Pool, membership: Membership, isSuperAdminViewing: boolean, now: Date) {
  const bulk = await getPoolBulkDataUncached(pool.pool_id, true)
  const matchScores = bulk.matchScores
  const leagueSeasonId = pool.league_season_id ?? null
  let allPredictions = bulk.allPredictions
  let allOutcomes: Array<{ entry_id: string; match_id: string; outcome: 'home' | 'draw' | 'away' }> = []

  if (leagueSeasonId) {
    const { data: entryRows } = await admin
      .from('pool_entries')
      .select('entry_id')
      .eq('pool_id', pool.pool_id)
      .is('retired_at', null)
    const leagueEntryIds = ((entryRows ?? []) as Array<{ entry_id: string }>).map((e) => e.entry_id)
    const { predictions, outcomes, error } = await readAllLeaguePredictions(admin, leagueEntryIds)
    if (error) console.error('[old] league predictions failed:', error)
    allPredictions = predictions as unknown as PredictionData[]
    allOutcomes = outcomes
  }

  const seesEverything = bypassesRevealGate({
    isLeague: leagueSeasonId !== null,
    isPoolAdmin: membership?.role === 'admin',
    isSuperAdminViewing,
  })
  if (seesEverything) {
    return { predictions: allPredictions, matchScores, ...(leagueSeasonId ? { outcomes: allOutcomes } : {}) }
  }

  const { data: ownEntries } = await admin.from('pool_entries').select('entry_id').eq('member_id', membership!.member_id)
  const ownIds = new Set((ownEntries ?? []).map((e: { entry_id: string }) => e.entry_id))

  const ctx = await readLeagueRevealContext(admin, leagueSeasonId)
  if (ctx.error) console.error('[old] league reveal context failed:', ctx.error)
  const reveal = computeReveal(
    { prediction_mode: (pool.prediction_mode ?? 'full_tournament') as PredictionMode, prediction_deadline: pool.prediction_deadline },
    ctx.roundStates,
    now,
  )
  const predictions = gatePoolPredictions({ predictions: allPredictions, ownEntryIds: ownIds, isAdmin: false, reveal, matchStageById: ctx.stageById })
  const revealedOutcomes = gatePoolPredictions({ predictions: allOutcomes, ownEntryIds: ownIds, isAdmin: false, reveal, matchStageById: ctx.stageById })
  return { predictions, matchScores, ...(leagueSeasonId ? { outcomes: revealedOutcomes } : {}) }
}

// --- NEW ---------------------------------------------------------------------
async function newResponse(admin: Admin, pool: Pool, membership: Membership, isSuperAdminViewing: boolean, now: Date) {
  const seesEverything = bypassesRevealGate({ isLeague: true, isPoolAdmin: membership?.role === 'admin', isSuperAdminViewing })
  return buildLeagueBulkResponse(admin, {
    poolId: pool.pool_id,
    seasonId: pool.league_season_id,
    predictionMode: pool.prediction_mode,
    predictionDeadline: pool.prediction_deadline,
    memberId: membership?.member_id ?? null,
    seesEverything,
    now,
  })
}

;(async () => {
  const admin = createAdminClient()
  const { data: pools, error } = await admin
    .from('pools')
    .select('pool_id, pool_name, prediction_mode, prediction_deadline, tournament_id, league_season_id')
    .not('league_season_id', 'is', null)
  if (error || !pools) throw new Error(`pools: ${error?.message}`)

  const now = new Date()
  let comparisons = 0
  let mismatches = 0
  let oldReq = 0
  let newReq = 0
  let rowsCompared = 0

  for (const pool of pools as Pool[]) {
    const { data: members } = await admin.from('pool_members').select('member_id, role').eq('pool_id', pool.pool_id)
    const viewers: Array<{ label: string; membership: Membership; su: boolean }> = [
      ...((members ?? []) as Array<{ member_id: string; role: string }>).map((m) => ({ label: `${m.role} ${m.member_id.slice(0, 8)}`, membership: m, su: false })),
      { label: 'super admin (not a member)', membership: null, su: true },
    ]
    let poolBad = 0
    let poolOld = 0
    let poolNew = 0
    for (const v of viewers) {
      requests = 0
      const a = wire(await oldResponse(admin, pool, v.membership, v.su, now))
      poolOld += requests
      requests = 0
      const b = wire(await newResponse(admin, pool, v.membership, v.su, now))
      poolNew += requests
      comparisons++
      rowsCompared += (a.predictions?.length ?? 0) + (a.matchScores?.length ?? 0) + (a.outcomes?.length ?? 0)
      if (canonical(a) !== canonical(b)) {
        mismatches++
        poolBad++
        const keys = ['predictions', 'matchScores', 'outcomes'].filter((k) => canonical(a[k]) !== canonical(b[k]))
        console.log(`  ✗ ${pool.pool_name} · ${v.label}: differs in ${keys.join(', ')} (old ${keys.map((k) => a[k]?.length).join('/')} vs new ${keys.map((k) => b[k]?.length).join('/')})`)
      }
    }
    oldReq += poolOld
    newReq += poolNew
    console.log(`${poolBad ? '✗' : '✓'} ${pool.pool_name.padEnd(30)} ${String(viewers.length).padStart(3)} viewers · requests per call old ${(poolOld / viewers.length).toFixed(1)} → new ${(poolNew / viewers.length).toFixed(1)}`)
  }

  console.log('')
  console.log(`${comparisons} comparisons across ${pools.length} league pools, ${rowsCompared.toLocaleString()} rows; mismatches: ${mismatches}`)
  console.log(`database requests per call: old ${(oldReq / comparisons).toFixed(2)} (+1 cache-switch read in the real route) → new ${(newReq / comparisons).toFixed(2)}`)
  console.log(mismatches === 0 ? 'PASS' : 'FAIL')
  process.exit(mismatches === 0 ? 0 : 1)
})()
