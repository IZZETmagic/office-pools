import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { withPerfLogging } from '@/lib/api-perf'
import { readMatchweekPicks, type MatchweekPicks } from '@/lib/league/matchweekPicks'
import { bypassesRevealGate, type PredictionMode } from '@/lib/predictions/revealGate'

// =============================================================
// GET /api/pools/:pool_id/matchweek-picks?matchweek=N
//
// Every entry's picks for ONE matchweek of a league pool: everyone's once the
// week has locked, only your own before. For the screens that draw one week —
// the Duel tab's team sheet, the Room, the app's duel screen — which used to
// download every pick in the pool for the whole season (`/bulk`) on every
// pool open. Recommendation 4, step 1
// (drafts/2026-12-08_all_picks_download_plan.md).
//
// ⚠ THE SAME DOOR AS `/bulk`: a member, or a super admin viewing a pool they have
// not joined (who sees everything, as `/bulk` lets them). The same gate, too —
// `readMatchweekPicks` calls `computeReveal` + `gatePoolPredictions`, and a league
// pool's ADMIN does not bypass it (`bypassesRevealGate`).
//
// ⚠ THE MATCHWEEK COMES FROM THE CALLER, as it does for `/duel-live`. That is
// safe here because the gate is applied to whichever week is asked for: a week
// that has not locked returns your own picks and nobody else's.
// =============================================================

export const dynamic = 'force-dynamic'

export type MatchweekPicksResponse = MatchweekPicks

async function handleGET(
  request: NextRequest,
  { params }: { params: Promise<{ pool_id: string }> },
) {
  const { pool_id } = await params

  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  const { data: membership } = await supabase
    .from('pool_members')
    .select('member_id, role')
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .maybeSingle()

  const isSuperAdminViewing = !membership && userData.is_super_admin === true
  if (!membership && !isSuperAdminViewing) {
    return NextResponse.json({ error: 'Not a member of this pool' }, { status: 403 })
  }

  const matchweek = Number(new URL(request.url).searchParams.get('matchweek'))
  if (!Number.isInteger(matchweek) || matchweek < 1) {
    return NextResponse.json({ error: 'matchweek required' }, { status: 400 })
  }

  const admin = createAdminClient()

  const { data: pool } = await admin
    .from('pools')
    .select('pool_id, prediction_mode, prediction_deadline, league_season_id')
    .eq('pool_id', pool_id)
    .maybeSingle()
  if (!pool) return NextResponse.json({ error: 'Pool not found' }, { status: 404 })
  const seasonId = (pool as { league_season_id?: string | null }).league_season_id ?? null
  if (!seasonId) return NextResponse.json({ error: 'Not a league pool' }, { status: 404 })

  let ownEntryIds: string[] = []
  if (membership) {
    const { data: ownEntries } = await admin
      .from('pool_entries')
      .select('entry_id')
      .eq('member_id', (membership as { member_id: string }).member_id)
    ownEntryIds = ((ownEntries ?? []) as Array<{ entry_id: string }>).map((e) => e.entry_id)
  }

  const { data, error } = await readMatchweekPicks(admin, {
    poolId: pool_id,
    seasonId,
    // The same reading `/bulk` makes. Every league pool is `league_pickem`.
    predictionMode: ((pool as { prediction_mode?: string | null }).prediction_mode ?? 'full_tournament') as PredictionMode,
    predictionDeadline: (pool as { prediction_deadline?: string | null }).prediction_deadline ?? null,
    matchweek,
    ownEntryIds,
    seesEverything: bypassesRevealGate({
      isLeague: true,
      isPoolAdmin: (membership as { role?: string } | null)?.role === 'admin',
      isSuperAdminViewing,
    }),
    now: new Date(),
  })

  // ⚠ LOUD. A silent empty answer here draws every rival as "did not pick",
  // which is the failure this codebase keeps producing. A 500 lets the screen
  // say the picks did not load.
  if (error) {
    console.error(`[pools/matchweek-picks] pool ${pool_id} matchweek ${matchweek}:`, error)
    return NextResponse.json({ error: 'Could not read the picks' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'No such matchweek' }, { status: 404 })

  return NextResponse.json(data satisfies MatchweekPicksResponse)
}

export const GET = withPerfLogging('pools/matchweek-picks', handleGET)
