// =============================================================
// THE TROPHY ROOM'S READ — the app's three shelves, on the server
// =============================================================
// The app's Trophy Room reads its badges (mobile/lib/useTrophies.ts: `badge_unlocks` in pools that
// are not archived, as the member, under RLS) and finds its podium in Home data's `allPools`
// (mobile/lib/usePodium.ts). This is the same, on the server: the badge rows read the same way and
// tallied by the same rules, the podium found in the same cards (`readMyAppCards`), and the league
// trophies from the read behind the app's GET /api/me/trophies.
//
// ⚠ EACH SHELF FAILS ON ITS OWN, as in the app: a shelf that cannot load says so, and the other
// still shows. Null is "couldn't load", never "none".
// =============================================================

import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { readRoomTrophies } from '@/lib/league/readTrophies'
import type { RoomTrophy } from '@/lib/league/trophies'
import type { createAdminClient } from '@/lib/supabase/server'

import { readMyAppCards } from './seasonsRead'
import { podiumFinishes, tallyBadges, type BadgeTally, type BadgeUnlockRow, type Podium } from './trophies'

type Admin = ReturnType<typeof createAdminClient>

export type TrophyRoom = {
  trophies: RoomTrophy[] | null
  badges: BadgeTally[] | null
  podium: Podium | null
}

export async function readTrophyRoom(supabase: SupabaseClient, admin: Admin, userId: string): Promise<TrophyRoom> {
  const [trophies, badges, podium] = await Promise.all([
    readRoomTrophies(admin, userId).catch((err: unknown) => {
      console.error('[trophy room] trophies read failed:', err instanceof Error ? err.message : err)
      return null
    }),
    supabase
      .from('badge_unlocks')
      .select('badge_id, pool_id, unlocked_at, pool:pools!inner(pool_name, archived_at), entry:pool_entries(entry_name)')
      .eq('user_id', userId)
      .is('pool.archived_at', null)
      .then(({ data, error }) => {
        if (error) {
          console.error('[trophy room] badges read failed:', error.message)
          return null
        }
        type Name<K extends string> = { [k in K]: string | null }
        type One<T> = T | T[] | null
        type Raw = {
          badge_id: string
          pool_id: string
          unlocked_at: string | null
          pool: One<Name<'pool_name'>>
          entry: One<Name<'entry_name'>>
        }
        const rows: BadgeUnlockRow[] = ((data ?? []) as Raw[]).map((r) => ({
          badgeId: r.badge_id,
          poolId: r.pool_id,
          poolName: (Array.isArray(r.pool) ? r.pool[0]?.pool_name : r.pool?.pool_name) ?? null,
          unlockedAt: r.unlocked_at,
          entryName: (Array.isArray(r.entry) ? r.entry[0]?.entry_name : r.entry?.entry_name) ?? null,
        }))
        return tallyBadges(rows)
      }),
    readMyAppCards(supabase, admin, userId).then(
      // The cards hold no archived pool (the query drops them), so the archived set is empty here.
      ({ cards }) => podiumFinishes(cards, new Set()),
      (err: unknown) => {
        console.error('[trophy room] podium read failed:', err instanceof Error ? err.message : err)
        return null
      },
    ),
  ])
  return { trophies, badges, podium }
}
