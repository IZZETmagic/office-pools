// =============================================================
// WHAT THE PROFILE HUB'S TILES SAY ABOUT THIS MEMBER
// =============================================================
// The three facts the hub shows beyond the pools: the trophy count (the avatar card's third number
// and the Trophy Room tile), the archived count, and the crews' names. Each is what the app's own
// tile reads, so the two Profiles say the same thing:
//   - trophies: the Trophy Room's two shelves together. League trophies (225), and World Cup badges:
//     `badge_unlocks` in pools that are not archived, the transient Top Dog left out —
//     mobile/lib/useTrophies.ts + `tallyBadges`, and the Trophy Room's own rule;
//   - archived: memberships whose pool is archived — mobile/lib/useArchivedPools.ts;
//   - crews: `listMyCrews`, the read behind GET /api/crews, which the app's tile is given.
//
// ⚠ A FACT THAT FAILS TO LOAD IS NULL, NEVER ZERO. The tile then says its generic line, as the
// app's does while loading or on error: "a tile must never say something false".
// =============================================================

import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { listMyCrews } from '@/lib/crews/read'
import { countRoomTrophies } from '@/lib/league/readTrophies'
import type { createAdminClient } from '@/lib/supabase/server'

type Admin = ReturnType<typeof createAdminClient>

/** The app's tally skips it: Top Dog moves between members and is not a trophy. */
const TRANSIENT_BADGE = 'top_dog'

export type HubFacts = {
  /** World Cup badges and league trophies together. Null if either could not be read. */
  trophies: number | null
  archived: number | null
  crewNames: string[] | null
}

export async function readHubFacts(supabase: SupabaseClient, admin: Admin, userId: string): Promise<HubFacts> {
  const [leagueTrophies, badges, archived, crewNames] = await Promise.all([
    countRoomTrophies(admin, userId).catch((err: unknown) => {
      console.error('[profile hub] trophy count failed:', err instanceof Error ? err.message : err)
      return null
    }),
    supabase
      .from('badge_unlocks')
      .select('badge_id, pool:pools!inner(archived_at)', { count: 'exact', head: true })
      .eq('user_id', userId)
      .neq('badge_id', TRANSIENT_BADGE)
      .is('pool.archived_at', null)
      .then(({ count, error }) => {
        if (error) console.error('[profile hub] badge count failed:', error.message)
        return error ? null : (count ?? 0)
      }),
    supabase
      .from('pool_members')
      .select('pool_id, pool:pools!inner(archived_at)', { count: 'exact', head: true })
      .eq('user_id', userId)
      .not('pool.archived_at', 'is', null)
      .then(({ count, error }) => {
        if (error) console.error('[profile hub] archived count failed:', error.message)
        return error ? null : (count ?? 0)
      }),
    // Crew tables are deny-all: the admin client, scoped to this member by `listMyCrews` itself.
    listMyCrews(admin, userId, Date.now()).then(
      (cards) => cards.map((c) => c.name),
      (err: unknown) => {
        console.error('[profile hub] crews read failed:', err instanceof Error ? err.message : err)
        return null
      },
    ),
  ])
  return { trophies: badges === null || leagueTrophies === null ? null : badges + leagueTrophies, archived, crewNames }
}
