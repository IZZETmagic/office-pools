import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { withPerfLogging } from '@/lib/api-perf'
import { getPoolData, type PoolSharedData } from '@/lib/poolData'
import { buildWorldCupLeaderboard } from '@/lib/pools/worldCupLeaderboard'

// =============================================================
// GET /api/pools/:poolId/leaderboard
// Returns the full leaderboard with server-side computed points.
// Authenticated users who are pool members can access this.
// =============================================================

async function handleGET(
  request: NextRequest,
  { params }: { params: Promise<{ pool_id: string }> }
) {
  const { pool_id } = await params

  // 1. Authenticate (cookie or Bearer — handled by createClient)
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  // 2. Verify pool membership
  const { data: membership } = await supabase
    .from('pool_members')
    .select('member_id')
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .single()

  if (!membership) {
    return NextResponse.json({ error: 'Not a member of this pool' }, { status: 403 })
  }

  // Use admin client for all data queries to bypass RLS
  // (pool membership was already verified above, so this is safe)
  const adminClient = createAdminClient()

  // 3. Fetch pool info
  const { data: pool } = await adminClient
    .from('pools')
    .select('pool_id, tournament_id, prediction_mode, league_season_id, league_mode, league_depth')
    .eq('pool_id', pool_id)
    .single()

  if (!pool) return NextResponse.json({ error: 'Pool not found' }, { status: 404 })

  // ---- LEAGUE ------------------------------------------------------------
  // Everything below this branch reads `matches`, `teams` and `match_conduct`
  // for `pool.tournament_id`, then builds rows out of `pool_entries`. A league
  // pool's tournament row is a placeholder holding zero matches, and the league
  // engine writes none of those entry columns — so a league pool fell all the
  // way through and every member came back as 0 points, rank null, "0 + 0",
  // "0 exact · 0%" and five grey form dots, while its real scores sat unread in
  // `league_entry_totals`.
  //
  // ⚠ `league_season_id`, not `league_mode`, is the discriminant. Two production
  // pools carry a season with a NULL mode, and reading a NULL mode as "not a
  // league" is what would send exactly those back down the path this closes.
  //
  // The response keeps the same envelope. `league` being non-null is how a
  // client knows the row shape changed; the World Cup collections come back
  // empty rather than absent, because they are computed from analytics a league
  // never writes and an empty list is the honest version of "no such thing here".
  if (pool.league_season_id) {
    const { readLeagueLeaderboard } = await import('@/lib/league/leaderboard')
    const { leaderboard, error } = await readLeagueLeaderboard(
      adminClient,
      pool_id,
      {
        league_season_id: pool.league_season_id as string,
        league_mode: (pool.league_mode as string | null) ?? null,
        // ⚠ The client cannot derive this and gets it wrong when it guesses —
        // at Results depth the four-tier legend promises two tiers the engine
        // never emits. Read as `=== 'results'`, never `=== 'scores'`.
        league_depth: (pool.league_depth as string | null) ?? null,
      },
      // ⚠ Last Man Standing needs to know WHO is asking. A rival's club is
      // sealed until that matchweek locks, and the admin client above bypasses
      // the RLS policies that would otherwise enforce it — so the caller's own
      // membership, already proven at the top of this handler, is what decides
      // whose pick may be shown.
      membership.member_id as string,
    )
    // Surfaced, never swallowed. Returning 200 with an empty list here would
    // render as "nobody has scored" — the discarded-PostgREST-error shape this
    // codebase has paid for repeatedly.
    if (error || !leaderboard) {
      return NextResponse.json({ error: error ?? 'league leaderboard unavailable' }, { status: 502 })
    }
    return NextResponse.json({
      pool_id,
      prediction_mode: pool.prediction_mode,
      // `lms` is null in every other mode — the round context a survival
      // leaderboard needs, and nothing for a leaderboard that scores points.
      league: {
        mode: leaderboard.mode,
        depth: leaderboard.depth,
        is_final: leaderboard.is_final,
        lms: leaderboard.lms,
      },
      entries: leaderboard.rows,
      awards: [],
      superlatives: [],
      matchday_mvp: null,
      matchday_info: null,
    })
  }

  // 4. THE POOL READ THE WEBSITE'S PAGE USES (item 9, step 7).
  //
  // Until 2026-12-12 this route made its own reads: every fixture with both
  // teams, every member, every entry, the scoring rows, the stats rows and one
  // match's score rows, on every pool open and after every scoring broadcast,
  // then worked the awards out again each time. The website's page reads the
  // same facts through `getPoolData`, which is cached until the pool changes
  // (migration 209 raises the pool's version on any score, member, entry,
  // stats or settings change). So the phone now reads that one cached result:
  // the two can no longer disagree about a total, a rank or an award, and an
  // unchanged pool costs the database nothing here.
  //
  // ⚠ RETIRED ENTRIES are filtered inside that read (`pool_entries.retired_at`,
  // migration 057): it is THE gathering point for entries pool-wide. MVP is the
  // first row, so that filter also keeps a member who led when they retired
  // from winning it. `retired-filter-guard.test.ts` holds both ends.
  //
  // ⚠ NOT FOR A LEAGUE POOL: that returned above, from the league engine's own
  // read. One read per game.
  let shared: PoolSharedData
  try {
    shared = await getPoolData(pool_id)
  } catch (err) {
    // The cached read throws rather than cache a partial result. Surfaced as a
    // failure, never as an empty board.
    console.error(`[leaderboard] pool read failed for ${pool_id}:`, (err as Error)?.message)
    return NextResponse.json({ error: 'Failed to fetch pool data' }, { status: 500 })
  }
  if (!shared.pool) return NextResponse.json({ error: 'Pool not found' }, { status: 404 })

  // 5. Rows, awards (lib/pools/awards.ts, the website's rules too), matchday
  // MVP and progress, in lib/pools/worldCupLeaderboard.ts.
  const body = buildWorldCupLeaderboard(
    {
      prediction_mode: (pool.prediction_mode as string | null) ?? null,
      league_season_id: (pool.league_season_id as string | null) ?? null,
    },
    shared,
  )

  return NextResponse.json({
    pool_id,
    prediction_mode: pool.prediction_mode,
    // Stated rather than omitted. `league` is what a client narrows the row
    // shape on, and "absent" and "null" reading the same is the kind of
    // agreement that holds until one of them changes.
    league: null,
    ...body,
  })
}

export const GET = withPerfLogging('/api/pools/[id]/leaderboard', handleGET)
