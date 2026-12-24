import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { withPerfLogging } from '@/lib/api-perf'
import { hasGameFacts, type GameFacts, type MatchweekRow } from '@/lib/pools/discoverCard'
import { DISCOVER_POOL_COLUMNS, toDiscoverPools, type DiscoverPoolRow } from '@/lib/pools/discoverPool'

async function handleGET(request: NextRequest) {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  const url = new URL(request.url)
  const q = url.searchParams.get('q') ?? ''
  const status = url.searchParams.get('status') ?? 'open'

  // Pools the user is already in. ⚠ The error is read: dropped, a failed read would be an empty set and
  // every pool they are in would come back as one they could join.
  const { data: userPools, error: memberError } = await supabase
    .from('pool_members')
    .select('pool_id')
    .eq('user_id', userData.user_id)
  if (memberError) {
    return NextResponse.json({ error: memberError.message }, { status: 500 })
  }

  const userPoolIds = new Set((userPools ?? []).map((p) => p.pool_id as string))

  // Build query for public pools
  let query = supabase
    .from('pools')
    .select(DISCOVER_POOL_COLUMNS)
    .eq('is_private', false)
    // ⚠ Archiving leaves `status` alone, so `status = 'open'` does not exclude an archived pool — this
    // does, as on the app's Discover (useDiscoverPools).
    .is('archived_at', null)

  if (q.trim()) {
    query = query.or(`pool_name.ilike.%${q}%,pool_code.ilike.%${q}%,description.ilike.%${q}%`)
  }

  if (status && status !== 'all') {
    query = query.eq('status', status)
  }

  query = query.order('created_at', { ascending: false }).limit(30)

  const { data: pools, error } = await query

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const rows = ((pools ?? []) as unknown as DiscoverPoolRow[]).filter((p) => !userPoolIds.has(p.pool_id))
  if (rows.length === 0) {
    return NextResponse.json({ pools: [] })
  }

  const seasonIds = [...new Set(rows.map((r) => r.league_season_id).filter((s): s is string => !!s))]
  const withFacts = rows.filter((r) => hasGameFacts(r.prediction_mode, r.league_mode)).map((r) => r.pool_id)
  const [countsRes, matchweeksRes, factsRes] = await Promise.all([
    // ⚠ NOT FROM `pool_members`. That table is readable only by a pool's own members, and every pool
    // here is one the caller is NOT in — so counting it returned 0 for every result. Migration 184's
    // function returns the number, and only the number, for public pools.
    supabase.rpc('public_pool_member_counts', { p_pool_ids: rows.map((r) => r.pool_id) }),
    seasonIds.length
      ? supabase
          .from('league_matchweeks')
          .select('season_id, matchweek_number, lock_at, first_kickoff_at, fixture_count')
          .in('season_id', seasonIds)
      : Promise.resolve({ data: [], error: null }),
    // Migration 222: the round, the first duel, the table prices, the cup stage. Members-only tables again.
    withFacts.length
      ? supabase.rpc('public_pool_game_facts', { p_pool_ids: withFacts })
      : Promise.resolve({ data: [], error: null }),
  ])
  const readError = countsRes.error ?? matchweeksRes.error
  if (readError) {
    return NextResponse.json({ error: readError.message }, { status: 500 })
  }

  // Not worth losing the list for: without them those cards show players, matchweek and picks lock.
  if (factsRes.error) console.error('[pools/search] game facts:', factsRes.error.message)

  const counts = new Map(
    ((countsRes.data ?? []) as Array<{ pool_id: string; member_count: number }>).map((c) => [c.pool_id, c.member_count]),
  )
  const gameFacts = new Map(
    ((factsRes.data ?? []) as Array<{ pool_id: string; facts: GameFacts | null }>).map((f) => [f.pool_id, f.facts]),
  )
  return NextResponse.json({
    pools: toDiscoverPools(rows, counts, (matchweeksRes.data ?? []) as MatchweekRow[], new Date(), gameFacts),
  })
}

export const GET = withPerfLogging('/api/pools/search', handleGET)
