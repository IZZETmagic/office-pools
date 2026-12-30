// The reads behind the chips in Activity (chipStories.ts decides what is said).
//
// ⚠ ADMIN CLIENT, like the rest of the feed, so it could read every duel in the pool. It asks only for the
// member's own.
//
// ⚠ A FAILED READ HIDES A ROW, IT NEVER SPOILS ONE. Not knowing whether a walk-out was watched, or whether
// picks have closed, counts as no. Every failure is logged, and the rest of the feed still renders.

import type { SupabaseClient } from '@supabase/supabase-js'

import type { ChipKey, PlayedChip } from '@/lib/league/duelChips'
import { CHIP_MATCH, chipMatchLabel, type ChipMatch } from '@/lib/league/readDuelChips'
import { fetchAllPages } from '@/lib/poolData'
import { buildChipStories, type ChipStoryDuel } from './chipStories'
import type { FeedItem } from './feed'

export type ChipActivityPool = {
  poolId: string
  poolName: string
  seasonId: string
  joinedAt: string
  /** The viewer's own entries. */
  entryIds: string[]
}

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>
type One<T> = T | T[] | null
const one = <T,>(v: One<T> | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null))

type RawDuel = {
  duel_id: string
  pool_id: string
  matchweek_number: number
  entry_a: string
  entry_b: string | null
  settled_at: string | null
  chips: Array<{
    chip_id: string
    entry_id: string
    chip: ChipKey
    played_at: string
    returned_at: string | null
    returned_reason: PlayedChip['returned']
    fixture: ChipMatch
  }>
}

function logErr(label: string, error: { message: string } | null) {
  if (error) console.error(`[activity:chips] ${label}:`, error.message)
}

export async function readChipStories(
  admin: SupabaseClient,
  i: { viewerId: string; pools: ChipActivityPool[]; nameByEntry: Map<string, string>; now: number },
): Promise<FeedItem[]> {
  if (i.pools.length === 0) return []
  const { data, error } = await admin
    .from('pools')
    .select('pool_id, league_chips_from, league_chips_set_at, league_chips_set_by')
    .in('pool_id', i.pools.map((p) => p.poolId))
  logErr('pools', error)
  const settings = new Map(
    ((data ?? []) as Array<{
      pool_id: string
      league_chips_from: number | null
      league_chips_set_at: string | null
      league_chips_set_by: string | null
    }>).map((r) => [r.pool_id, r]),
  )
  const pools = i.pools.filter((p) => (settings.get(p.poolId)?.league_chips_from ?? null) !== null)
  if (pools.length === 0) return []

  const own = pools.flatMap((p) => p.entryIds)
  const [duels, seen, weeks] = await Promise.all([
    own.length === 0 ? [] : fetchAllPages<RawDuel>('activity chips', (from, to) =>
      admin
        .from('league_duels')
        .select(`duel_id, pool_id, matchweek_number, entry_a, entry_b, settled_at,
          chips:league_duel_chips!inner(chip_id, entry_id, chip, played_at, returned_at, returned_reason, ${CHIP_MATCH})`)
        .in('pool_id', pools.map((p) => p.poolId))
        .or(`entry_a.in.(${own.join(',')}),entry_b.in.(${own.join(',')})`)
        .order('duel_id')
        .range(from, to) as unknown as Page<RawDuel>),
    admin.from('pool_entries').select('entry_id, last_reveal_seen_duel').in('entry_id', own),
    admin
      .from('league_matchweeks')
      .select('season_id, matchweek_number, lock_at')
      .in('season_id', [...new Set(pools.map((p) => p.seasonId))]),
  ])
  logErr('walk-outs watched', seen.error)
  logErr('matchweeks', weeks.error)

  const revealSeen = new Map<string, string | null>(own.map((e) => [e, null]))
  for (const r of (seen.data ?? []) as Array<{ entry_id: string; last_reveal_seen_duel: string | null }>) {
    revealSeen.set(r.entry_id, r.last_reveal_seen_duel)
  }
  const lockAt = new Map(
    ((weeks.data ?? []) as Array<{ season_id: string; matchweek_number: number; lock_at: string | null }>)
      .map((w) => [`${w.season_id}:${w.matchweek_number}`, w.lock_at]),
  )

  // The feed's names are the pool's members. Somebody who has left is not one, and may be why a chip is back.
  const nameByEntry = new Map(i.nameByEntry)
  const unnamed = [...new Set(duels.flatMap((d) => [d.entry_a, d.entry_b]))]
    .filter((e): e is string => e !== null && !nameByEntry.has(e))
  if (unnamed.length > 0) {
    const gone = await admin
      .from('pool_entries')
      .select('entry_id, user:users!pool_entries_user_id_fkey(full_name, username)')
      .in('entry_id', unnamed)
    logErr('names', gone.error)
    type Gone = { entry_id: string; user: One<{ full_name: string | null; username: string | null }> }
    for (const r of (gone.data ?? []) as unknown as Gone[]) {
      const user = one(r.user)
      const name = user?.full_name || user?.username
      if (name) nameByEntry.set(r.entry_id, name)
    }
  }

  const seasonOf = new Map(pools.map((p) => [p.poolId, p.seasonId]))
  return buildChipStories({
    viewerId: i.viewerId,
    now: i.now,
    revealSeen,
    nameByEntry,
    pools: pools.map((p) => {
      const s = settings.get(p.poolId)!
      return {
        poolId: p.poolId, poolName: p.poolName, joinedAt: p.joinedAt,
        chipsFrom: s.league_chips_from, chipsSetAt: s.league_chips_set_at, chipsSetBy: s.league_chips_set_by,
      }
    }),
    duels: duels.map((d): ChipStoryDuel => ({
      duelId: d.duel_id, poolId: d.pool_id, matchweek: d.matchweek_number, entryA: d.entry_a, entryB: d.entry_b,
      settled: d.settled_at !== null,
      lockAt: lockAt.get(`${seasonOf.get(d.pool_id)}:${d.matchweek_number}`) ?? null,
      chips: d.chips.map((c) => ({
        chipId: c.chip_id, entryId: c.entry_id, chip: c.chip, matchLabel: chipMatchLabel(c.fixture),
        playedAt: c.played_at, returnedAt: c.returned_at, returned: c.returned_reason,
      })),
    })),
  })
}
