// =============================================================
// The walk-out's announcer lines, read — the server half of `walkoutLines`
// =============================================================
// `walkoutLines.ts` writes the three sentences and reads nothing. This file
// gathers its facts, once, for both the website and the app: the route at
// /api/pools/:pool_id/walkout is the only caller.
//
// ⚠⚠ THE CALLER OWNS THE GUARDS. Everything below reads with the admin
// client, including another member's picks and their pools. The route proves
// the viewer is one side of this duel, and that they may see it, BEFORE
// calling — see its header.
//
// ⚠ THE REPORT IS THE SCOUT SCREEN'S OWN (`readScoutDossier`), so a habit the
// announcer names is one the Scout card two taps away also shows.
// =============================================================

import 'server-only'

import type { createAdminClient } from '@/lib/supabase/server'
import { readScoutDossier } from '@/lib/scouting/readDossier'
import { readEntryTotals, readMatchweekPoints, type DuelRow } from './duels'
import { walkoutLines, type WalkoutCareer, type WalkoutLines } from './walkoutLines'

type Admin = ReturnType<typeof createAdminClient>

/**
 * The matchweek of this pool's most recently SETTLED duel, or null.
 *
 * ⚠ BY `settled_at`, NEVER BY MATCHWEEK NUMBER. Rounds are played out of
 * numerical order (migration 101 measured −121 days), so "last week" means the
 * last one to be decided.
 */
export function lastSettledMatchweek(duels: DuelRow[]): number | null {
  let best: DuelRow | null = null
  for (const d of duels) {
    if (!d.settled_at) continue
    if (!best || d.settled_at > best.settled_at!) best = d
  }
  return best?.matchweek_number ?? null
}

/**
 * Counts of what the opponent has done outside this pool — never which pools.
 *
 * ⚠ RETIRED ENTRIES COUNT. "New to SportPool" is a claim about the person, and
 * somebody who left a pool was still in it.
 */
async function readCareer(admin: Admin, userId: string | null, poolId: string): Promise<WalkoutCareer> {
  // ⚠ NO USER ROW IS NOT A NEWCOMER. An entry can outlive its user, so there is
  // no history to read — and zeros here would have the announcer call them "New
  // to SportPool", a claim nobody checked. One of each lands on "An unknown
  // quantity", which is true. (`showdownBefore` false is safe either way: line 2
  // only asks when they have no settled duel in THIS pool, so it is their
  // first Showdown bout here at least.)
  if (!userId) return { otherPools: 1, otherLeaguePools: 1, showdownBefore: false }

  const { data: entries, error } = await admin
    .from('pool_entries')
    .select('entry_id, pool_id')
    .eq('user_id', userId)
    .neq('pool_id', poolId)
  if (error) throw new Error(`career entries: ${error.message}`)

  const poolIds = [...new Set((entries ?? []).map((e) => e.pool_id as string))]
  if (poolIds.length === 0) return { otherPools: 0, otherLeaguePools: 0, showdownBefore: false }

  const { data: pools, error: poolErr } = await admin
    .from('pools')
    .select('pool_id, league_season_id, league_mode')
    .in('pool_id', poolIds)
  if (poolErr) throw new Error(`career pools: ${poolErr.message}`)

  const league = (pools ?? []).filter((p) => p.league_season_id)
  const showdownPools = new Set(league.filter((p) => p.league_mode === 'showdown').map((p) => p.pool_id))
  const showdownEntries = (entries ?? []).filter((e) => showdownPools.has(e.pool_id)).map((e) => e.entry_id as string)

  let showdownBefore = false
  if (showdownEntries.length > 0) {
    const list = showdownEntries.join(',')
    const { data: duel, error: duelErr } = await admin
      .from('league_duels')
      .select('duel_id')
      .not('settled_at', 'is', null)
      .or(`entry_a.in.(${list}),entry_b.in.(${list})`)
      .limit(1)
    if (duelErr) throw new Error(`career duels: ${duelErr.message}`)
    showdownBefore = (duel ?? []).length > 0
  }

  return { otherPools: poolIds.length, otherLeaguePools: league.length, showdownBefore }
}

/**
 * The three lines for one duel, seen from the viewer's side.
 *
 * @param duels the pool's duels AS THE VIEWER MAY SEE THEM — read with the
 *   user's client, so migration 116's seal has already removed what is sealed.
 */
export async function readWalkoutLines(
  admin: Admin,
  args: {
    poolId: string
    matchweek: number
    viewerEntry: string
    opponent: { entryId: string; userId: string | null; joinedAt: string }
    duels: DuelRow[]
  },
): Promise<WalkoutLines> {
  const { poolId, opponent, duels } = args
  const lastMw = lastSettledMatchweek(duels)

  const [dossier, totalsRes, pointsRes, career] = await Promise.all([
    readScoutDossier(admin, poolId, {
      entryId: opponent.entryId, userId: opponent.userId, joinedAt: opponent.joinedAt,
    }),
    readEntryTotals(admin, poolId),
    lastMw === null ? Promise.resolve(null) : readMatchweekPoints(admin, poolId, lastMw),
    readCareer(admin, opponent.userId, poolId),
  ])
  if (totalsRes.error) throw new Error(`totals: ${totalsRes.error}`)
  if (pointsRes?.error) throw new Error(`matchweek points: ${pointsRes.error}`)

  return walkoutLines({
    matchweek: args.matchweek,
    viewerEntry: args.viewerEntry,
    opponentEntry: opponent.entryId,
    dossier,
    duels,
    lastSettledTotals: pointsRes ? pointsRes.points : null,
    // ⚠ THE STANDING THE WALK-OUT'S TAPE SHOWS: `league_entry_totals.final_rank`,
    // the same column both apps put in the "STANDING" row. Line 3 and the tape
    // must never disagree on screen.
    rank: totalsRes.totals.get(opponent.entryId)?.rank ?? null,
    career,
  })
}
