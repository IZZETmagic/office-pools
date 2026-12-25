import 'server-only'
import { cache } from 'react'
import { createAdminClient } from '@/lib/supabase/server'
import { hasGameFacts, type GameFacts, type MatchweekRow } from '@/lib/pools/discoverCard'
import { DISCOVER_POOL_COLUMNS, toDiscoverPools, type DiscoverPool, type DiscoverPoolRow } from '@/lib/pools/discoverPool'

// =============================================================
// One pool, read by its invite code, for someone who is not in it
// =============================================================
// Service role: the code is what lets you see a private pool, and the reader may have no account. So
// what an invite shows is decided HERE, not by RLS: what Discover shows of a public pool, and no member
// but the person who runs it.
// =============================================================

export type Invite = {
  pool: DiscoverPool
  /** For `poolJoinability`, the same test the join itself makes. */
  status: string
  acceptingMembers: boolean
}

type InviteRow = DiscoverPoolRow & { status: string; accepting_members: boolean | null }

/** Null when no pool has the code. Throws when the read fails: "no such pool" would be a wrong answer. */
export const readInvite = cache(async (code: string): Promise<Invite | null> => {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('pools')
    .select(`${DISCOVER_POOL_COLUMNS}, status, accepting_members`)
    .eq('pool_code', code)
    .maybeSingle()
  if (error) throw new Error(`[invite] pool: ${error.message}`)
  if (!data) return null
  const row = data as unknown as InviteRow

  const [members, matchweeks, facts] = await Promise.all([
    admin.from('pool_members').select('member_id', { count: 'exact', head: true }).eq('pool_id', row.pool_id),
    row.league_season_id
      ? admin
          .from('league_matchweeks')
          .select('season_id, matchweek_number, lock_at, first_kickoff_at, fixture_count')
          .eq('season_id', row.league_season_id)
      : Promise.resolve({ data: [], error: null }),
    // Migration 223: 222's facts for any pool, private ones too, to the service role alone.
    hasGameFacts(row.prediction_mode, row.league_mode)
      ? admin.rpc('pool_game_facts', { p_pool_ids: [row.pool_id] })
      : Promise.resolve({ data: [], error: null }),
  ])
  const readError = members.error ?? matchweeks.error
  if (readError) throw new Error(`[invite] ${readError.message}`)
  // Not worth losing the invite for: without them it says less, never something wrong.
  if (facts.error) console.error('[invite] game facts:', facts.error.message)

  const [pool] = toDiscoverPools(
    [row],
    new Map([[row.pool_id, members.count ?? 0]]),
    (matchweeks.data ?? []) as MatchweekRow[],
    new Date(),
    new Map(((facts.data ?? []) as Array<{ pool_id: string; facts: GameFacts | null }>).map((f) => [f.pool_id, f.facts])),
  )
  return { pool, status: row.status, acceptingMembers: row.accepting_members ?? true }
})
