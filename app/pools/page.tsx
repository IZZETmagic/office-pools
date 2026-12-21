import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { readPoolCards, type CardMembership, type CardPoolRow } from '@/lib/pools/cardRead'
import { toWebPoolCards } from '@/lib/pools/webCardRead'
import { PoolsClient } from './PoolsClient'

/** The pool columns this page selects below, beyond what the card read needs. */
type PoolsPoolRow = CardPoolRow & {
  pool_name: string
  pool_code: string
  description: string | null
  is_private: boolean
  created_at: string
  brand_name: string | null
  brand_emoji: string | null
  brand_color: string | null
  brand_accent: string | null
  brand_landing_url: string | null
  brand_logo_url: string | null
}

export default async function PoolsPage() {
  const supabase = await createClient()

  // Auth check
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: userData } = await supabase
    .from('users')
    .select('user_id, username, full_name, is_super_admin')
    .eq('auth_user_id', user.id)
    .single()

  if (!userData) redirect('/login')

  // Fetch ALL user pools (past and present) with pool details and entries
  const { data: userPools } = await supabase
    .from('pool_members')
    .select(`
      member_id,
      role,
      joined_at,
      pools!inner(
        pool_id,
        pool_name,
        pool_code,
        description,
        status,
        archived_at,
        is_private,
        prediction_deadline,
        prediction_mode,
        tournament_id,
        league_mode,
        league_season_id,
        league_table_lock_at,
        league_start_matchweek,
        created_at,
        brand_name,
        brand_emoji,
        brand_color,
        brand_accent,
        brand_landing_url,
        brand_logo_url
      ),
      pool_entries(
        entry_id,
        has_submitted_predictions,
        current_rank,
        scored_total_points
      )
    `)
    .eq('user_id', userData.user_id)
    .order('joined_at', { ascending: false })

  // The cards — one read shared with Home (lib/pools/cardRead.ts, item 9
  // step 4). This page used to build them with its own copy of that code, and
  // the copies disagreed: this one left adjustments and Showdown duel points
  // out of the points, so a card here could show a different number from the
  // same pool's card on Home and from its own leaderboard.
  //
  // Archived pools (migration 040) are excluded from this list entirely and
  // from every stat on it. They live under Profile → Archived, read-only, and
  // come back here the moment an admin restores them. Filtered BEFORE the read
  // now rather than after it, so they no longer cost a card's worth of reads.
  const shownMemberships = ((userPools ?? []) as unknown as CardMembership<PoolsPoolRow>[]).filter(
    (m) => !m.pools.archived_at,
  )
  // ⭐ Each card carries `appCard`: the app's Pools-tab card, built from the same data the app is
  // sent (design review Decision 22). `countFinishedPicks` is the app's read — a finished pool's
  // picks ring keeps its tick, as in the app.
  const cardRows = await readPoolCards(supabase, createAdminClient(), shownMemberships, 'pools', {
    countFinishedPicks: true,
    pinsOf: userData.user_id,
  })
  const appCards = toWebPoolCards(cardRows, shownMemberships.map((m) => m.pool_entries))
  const visiblePools = cardRows.map((card, i) => ({ ...card, appCard: appCards[i] }))

  // Stats for hero. The points are the cards' points — each the pool
  // leaderboard's total, Showdown duel points included.
  const totalPools = visiblePools.length
  const activePools = visiblePools.filter(p => p.status === 'open').length
  const totalPoints = visiblePools.reduce((sum, p) => sum + p.total_points, 0)

  return (
    <PoolsClient
      user={userData}
      pools={visiblePools}
      stats={{ totalPools, activePools, totalPoints }}
    />
  )
}
