// =============================================================
// A PUBLIC POOL, AS DISCOVER AND ITS PREVIEW SHOW IT
// =============================================================
// The columns and the shape `/api/pools/search` sends the website — the same facts the app reads in
// `mobile/lib/useDiscoverPools.ts` (DISCOVER_POOL_COLUMNS / toDiscoverPools), plus what the preview
// needs, so opening one costs no second request.
//
// PURE — tested in __tests__/discoverPool.test.ts. The route does the reading.
// =============================================================

import { discoverCardFacts, seasonClocks, type CardPool, type GameFacts, type MatchweekRow, type SeasonClock } from './discoverCard'
import { resolveDesign, type ResolvedDesign } from './design'
import { pointsCards, POINTS_COLUMNS, type PointsCard, type PointsSettings } from './poolPreview'

export const DISCOVER_POOL_COLUMNS = `
  pool_id, pool_name, pool_code, description, created_at,
  prediction_mode, league_mode, league_depth, league_start_matchweek,
  league_table_lock_at, league_season_id, prediction_deadline,
  max_participants, max_entries_per_user,
  brand_name, brand_emoji, brand_color, brand_accent, brand_logo_url,
  tournaments(external_league_id),
  admin:users!pools_admin_user_id_fkey(username, full_name),
  pool_settings(${POINTS_COLUMNS})
`

/** A to-one embed arrives as an object; the untyped client can also hand back an array. */
type Embed<T> = T | T[] | null

export type DiscoverPoolRow = {
  pool_id: string
  pool_name: string
  pool_code: string
  description: string | null
  created_at: string
  prediction_mode: string | null
  league_mode: string | null
  league_depth: string | null
  league_start_matchweek: number | null
  league_table_lock_at: string | null
  league_season_id: string | null
  prediction_deadline: string | null
  max_participants: number | null
  max_entries_per_user: number | null
  brand_name: string | null
  brand_emoji: string | null
  brand_color: string | null
  brand_accent: string | null
  brand_logo_url: string | null
  tournaments: Embed<{ external_league_id: number | null }>
  admin: Embed<{ username: string | null; full_name: string | null }>
  pool_settings: Embed<PointsSettings>
}

export type DiscoverPool = CardPool & {
  poolId: string
  poolName: string
  poolCode: string
  description: string | null
  createdAt: string
  leagueDepth: string | null
  externalLeagueId: number | null
  memberCount: number
  maxParticipants: number | null
  maxEntriesPerUser: number | null
  /** Who runs it: the username, else the full name — a handle says less to a stranger than a real name. */
  adminName: string | null
  /** The pool's own design, resolved by the one rule (lib/pools/design.ts). Null draws the league rail. */
  brand: ResolvedDesign | null
  /** Where the pool's league season is. Null for a tournament pool. */
  seasonClock: SeasonClock | null
  /** What the pool pays for, worked out here so the page is not sent every price column to do it. */
  points: PointsCard[]
}

function one<T>(embed: Embed<T>): T | null {
  return Array.isArray(embed) ? (embed[0] ?? null) : embed
}

/**
 * The season's clock with only the lock this pool can use. The full clock carries all 38 locks, and
 * repeating them on every pool in the list would be most of the response.
 */
function clockFor(row: DiscoverPoolRow, clock: SeasonClock | undefined): SeasonClock | null {
  if (!clock) return null
  const start = row.league_start_matchweek
  return { ...clock, lockAt: start != null ? { [start]: clock.lockAt[start] ?? null } : {} }
}

/** Rows → what the page draws. `counts` is migration 184's and `gameFacts` migration 222's, by pool id. */
export function toDiscoverPools(
  rows: DiscoverPoolRow[],
  counts: Map<string, number>,
  matchweeks: MatchweekRow[],
  now: Date,
  gameFacts: Map<string, GameFacts | null> = new Map(),
): DiscoverPool[] {
  const clocks = seasonClocks(matchweeks, now)
  return rows.map((row) => {
    const league = one(row.tournaments)?.external_league_id ?? null
    const admin = one(row.admin)
    const pool = {
      poolId: row.pool_id,
      poolName: row.pool_name,
      poolCode: row.pool_code,
      description: row.description?.trim() || null,
      createdAt: row.created_at,
      predictionMode: row.prediction_mode,
      leagueMode: row.league_mode,
      leagueDepth: row.league_depth,
      leagueStartMatchweek: row.league_start_matchweek,
      leagueTableLockAt: row.league_table_lock_at,
      predictionDeadline: row.prediction_deadline,
      externalLeagueId: league,
      memberCount: counts.get(row.pool_id) ?? 0,
      maxParticipants: row.max_participants,
      maxEntriesPerUser: row.max_entries_per_user,
      adminName: admin?.username?.trim() || admin?.full_name?.trim() || null,
      brand: resolveDesign(row, league),
      seasonClock: row.league_season_id ? clockFor(row, clocks.get(row.league_season_id)) : null,
      gameFacts: gameFacts.get(row.pool_id) ?? null,
    }
    return { ...pool, points: pointsCards(pool, one(row.pool_settings)) }
  })
}

export type DiscoverSort = 'newest' | 'members' | 'locks'

/**
 * The website's three Discover sorts. ⚠ "Ending Soon" (`locks`) is the NEXT PICKS LOCK, as in the app —
 * never `prediction_deadline`, which on a league pool is the end of the season. Nothing left to lock
 * goes last.
 */
export function sortDiscoverPools(pools: DiscoverPool[], sort: DiscoverSort, now: Date): DiscoverPool[] {
  const newest = (a: DiscoverPool, b: DiscoverPool) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  if (sort === 'members') return [...pools].sort((a, b) => b.memberCount - a.memberCount || newest(a, b))
  if (sort === 'locks') {
    const at = new Map(
      pools.map((p) => {
        const lock = discoverCardFacts(p, p.seasonClock, now).lockAt
        return [p.poolId, lock ? new Date(lock).getTime() : Number.MAX_SAFE_INTEGER]
      }),
    )
    return [...pools].sort((a, b) => at.get(a.poolId)! - at.get(b.poolId)! || newest(a, b))
  }
  return [...pools].sort(newest)
}
