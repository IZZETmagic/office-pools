// =============================================================
// THE SEASONS PAGE'S READ — the app's pools, the app's way
// =============================================================
// The app's Seasons (mobile/lib/useSeasons.ts) groups Home data's `allPools` — every pool that is
// not archived, finished ones included, as `/api/me/pool-cards` sends them (`readAppPoolCards`) —
// and reads the competitions' names and dates on top. This is the same, on the server:
//   - the memberships `readAppPoolCards` selects, archived pools dropped by the query;
//   - one card per pool from the shared card read (`readPoolCards`), shaped by `toAppPoolCard`,
//     so every figure is the one the pool's card and leaderboard show;
//   - without the unread-chat counts the app's Home needs: Seasons shows none.
//
// ⚠ THE TOURNAMENT READ'S FAILURE IS LOGGED, NOT THROWN — as in the app: without names the page
// still groups correctly, each section just says "Competition".
// =============================================================

import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { toAppPoolCard, type AppPoolCard, type AppPoolRow } from '@/lib/pools/appCards'
import { readPoolCards, type CardMembership } from '@/lib/pools/cardRead'
import type { createAdminClient } from '@/lib/supabase/server'

import { groupSeasons, type SeasonSection, type SeasonTournament } from './seasons'

type Admin = ReturnType<typeof createAdminClient>

/**
 * The member's pools as the app's cards — every pool not archived, finished ones included — and
 * the competitions they belong to. Seasons groups them; the Trophy Room finds its podium in them.
 */
export async function readMyAppCards(
  supabase: SupabaseClient,
  admin: Admin,
  userId: string,
): Promise<{ cards: AppPoolCard[]; tournamentIds: string[] }> {
  const { data, error } = await supabase
    .from('pool_members')
    .select(`
      role,
      joined_at,
      pools!inner(
        pool_id, pool_name, pool_code, status, archived_at, is_private,
        prediction_deadline, prediction_mode, tournament_id,
        league_mode, league_season_id, league_table_lock_at, league_start_matchweek,
        brand_name, brand_emoji, brand_color, brand_accent, brand_logo_url
      ),
      pool_entries(entry_id, has_submitted_predictions, current_rank, scored_total_points)
    `)
    .eq('user_id', userId)
    // ⚠ Archive is its own axis (migration 040): an archived pool is still `status = 'open'`.
    .is('pools.archived_at', null)
    .order('joined_at', { ascending: false })
  if (error) throw new Error(`profile memberships — ${error.message}`)

  const memberships = (data ?? []) as unknown as CardMembership<AppPoolRow>[]
  const cards = await readPoolCards(supabase, admin, memberships, 'profile-cards', { countFinishedPicks: true })
  return {
    // `readPoolCards` returns one card per membership, in order.
    cards: cards.map((card, i) =>
      toAppPoolCard(card, { entryCount: (memberships[i].pool_entries ?? []).length, unreadBanterCount: 0 }),
    ),
    tournamentIds: [...new Set(memberships.map((m) => m.pools.tournament_id))],
  }
}

export async function readSeasons(
  supabase: SupabaseClient,
  admin: Admin,
  userId: string,
): Promise<SeasonSection<AppPoolCard>[]> {
  const { cards, tournamentIds } = await readMyAppCards(supabase, admin, userId)
  const tournaments =
    tournamentIds.length === 0
      ? []
      : await supabase
          .from('tournaments')
          .select('tournament_id, name, start_date, end_date')
          .in('tournament_id', tournamentIds)
          .then(({ data: rows, error: tErr }) => {
            if (tErr) console.error('[seasons] tournaments read failed — sections say "Competition":', tErr.message)
            return ((rows ?? []) as { tournament_id: string; name: string; start_date: string | null; end_date: string | null }[]).map(
              (t): SeasonTournament => ({ tournamentId: t.tournament_id, name: t.name, startDate: t.start_date, endDate: t.end_date }),
            )
          })
  return groupSeasons(cards, tournaments, new Set())
}
