import { createClient, createAdminClient } from '@/lib/supabase/server'
import { readPoolCards, type CardMembership, type CardPoolRow } from '@/lib/pools/cardRead'
import { toWebPoolCards } from '@/lib/pools/webCardRead'
import { readLeagueDashboardFixtures } from '@/lib/league/read'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { serverViewerClock } from '@/lib/viewerClock'
import { DashboardClient } from './DashboardClient'

/** The pool columns Home selects below, beyond what the card read needs. */
type HomePoolRow = CardPoolRow & {
  pool_name: string
  pool_code: string
  description: string | null
  is_private: boolean | null
  brand_name: string | null
  brand_emoji: string | null
  brand_color: string | null
  brand_accent: string | null
  brand_logo_url: string | null
}

export default async function DashboardPage() {
  const supabase = await createClient()

  // STEP 1: Get authenticated user
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // STEP 2: Look up user_id from users table
  const { data: userData } = await supabase
    .from('users')
    .select('user_id, username, full_name, is_super_admin, avatar_colour, avatar_build')
    .eq('auth_user_id', user.id)
    .single()

  if (!userData) redirect('/login')

  // Crew decisions are NOT read here (design review Decision 19, 2026-12-14): they live in
  // Activity's Needs you, on both platforms, and the header's Activity dot points there. The strip
  // this used to feed showed each decision a second time.

  // STEP 3: Fetch user's pools via pool_members (with entries)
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
        is_private,
        status,
        archived_at,
        prediction_deadline,
        tournament_id,
        prediction_mode,
        league_mode,
        league_season_id,
        league_table_lock_at,
        league_start_matchweek,
        brand_name,
        brand_emoji,
        brand_color,
        brand_accent,
        brand_logo_url
      ),
      pool_entries(
        entry_id,
        entry_name,
        entry_number,
        has_submitted_predictions,
        predictions_submitted_at,
        auto_submitted,
        created_at,
        current_rank,
        previous_rank,
        last_rank_update,
        scored_total_points
      )
    `)
    .eq('user_id', userData.user_id)
    .order('joined_at', { ascending: false })

  // STEP 4a: Fetch live matches — only from tournaments the user has pools in
  //
  // ---- what the matches panel is allowed to show -------------------------
  //
  // ⚠ ONLY OPEN, UNARCHIVED POOLS. The panel answers "what is on next for me",
  // and a finished or archived pool has no answer to it.
  //
  // ⚠ AND IT HAS TWO SOURCES. `matches` holds ZERO rows for a league
  // tournament; a league's fixtures are `league_fixtures`, keyed by season. So
  // a member whose only pool was a Premier League one saw "No upcoming matches
  // scheduled" on a Saturday with ten games to come — silently, because an
  // empty result is a valid one.
  //
  // The same pools are the ones whose cards Home shows (STEP 5).
  const activeMemberships = ((userPools ?? []) as unknown as CardMembership<HomePoolRow>[]).filter(
    (m) => m.pools.status === 'open' && !m.pools.archived_at,
  )
  const bracketTournamentIds = [
    ...new Set(
      activeMemberships
        .filter((m) => m.pools.prediction_mode !== 'league_pickem')
        .map((m) => m.pools.tournament_id)
        .filter(Boolean),
    ),
  ]
  const activeSeasonIds = [
    ...new Set(activeMemberships.map((m) => m.pools.league_season_id).filter(Boolean)),
  ] as string[]

  const UPCOMING_LIMIT = 5
  const leagueFixtures = await readLeagueDashboardFixtures(supabase, activeSeasonIds, UPCOMING_LIMIT)

  let liveMatches: any[] | null = null
  if (bracketTournamentIds.length > 0) {
    const { data } = await supabase
      .from('matches')
      .select(`
        match_id,
        match_number,
        stage,
        match_date,
        status,
        home_score_ft,
        away_score_ft,
        home_team:teams!matches_home_team_id_fkey(country_name, flag_url),
        away_team:teams!matches_away_team_id_fkey(country_name, flag_url),
        home_team_placeholder,
        away_team_placeholder,
        live_minute,
        live_period,
        live_added
      `)
      .eq('status', 'live')
      .in('tournament_id', bracketTournamentIds)
      .order('match_date', { ascending: true })
    liveMatches = data
  }

  // STEP 4b: Fetch upcoming matches — only from tournaments the user has pools in
  let upcomingMatches: any[] | null = null
  if (bracketTournamentIds.length > 0) {
    const { data } = await supabase
      .from('matches')
      .select(`
        match_id,
        match_number,
        stage,
        match_date,
        status,
        venue,
        home_team:teams!matches_home_team_id_fkey(country_name, country_code, flag_url),
        away_team:teams!matches_away_team_id_fkey(country_name, country_code, flag_url),
        home_team_placeholder,
        away_team_placeholder
      `)
      .in('status', ['scheduled', 'upcoming'])
      .in('tournament_id', bracketTournamentIds)
      .order('match_date', { ascending: true })
      .limit(UPCOMING_LIMIT)
    upcomingMatches = data
  }

  // Normalize team data (Supabase may return arrays for FK joins)
  const normalizeMatch = (m: any) => ({
    ...m,
    home_team: Array.isArray(m.home_team) ? m.home_team[0] ?? null : m.home_team,
    away_team: Array.isArray(m.away_team) ? m.away_team[0] ?? null : m.away_team,
    // World Cup rows carry no competition caption. The panel only prints one
    // when it has it, so a single-competition member sees no change.
    competition: m.competition ?? null,
  })

  const byKickoff = (a: { match_date: string | null }, b: { match_date: string | null }) =>
    (a.match_date ? Date.parse(a.match_date) : Infinity) -
    (b.match_date ? Date.parse(b.match_date) : Infinity)

  const normalizedLiveMatches = [
    ...(liveMatches ?? []).map(normalizeMatch),
    ...leagueFixtures.live,
  ].sort(byKickoff)

  // ⚠ THE LIMIT IS APPLIED AFTER THE MERGE, not per source. Each query takes
  // its own five, so a member in both a World Cup and a league pool would
  // otherwise get ten — and, worse, five of them from a competition whose next
  // fixture is months away, pushing this weekend's games off the list.
  const normalizedUpcomingMatches = [
    ...(upcomingMatches ?? []).map(normalizeMatch),
    ...leagueFixtures.upcoming,
  ]
    .sort(byKickoff)
    .slice(0, UPCOMING_LIMIT)

  // STEP 5: The pool cards — one read shared with the Pools list
  // (lib/pools/cardRead.ts, item 9 step 4).
  //
  // ⚠ ONLY THE POOLS HOME SHOWS go in (item 9, step 1): `activeMemberships`,
  // open and not archived — the same filter as `activePools` below. On
  // 2026-12-09, 621 of the 635 pools members could see were finished World Cup
  // pools, read on every Home load and thrown away.
  //
  // This page used to build the cards with its own copy of that code, which
  // also downloaded every team, every conduct row and every match of each shown
  // World Cup competition for a bonus calculation the cards no longer do.
  //
  // ⭐ Each card carries `appCard`: the app's Pools-tab card, built here from the same data the app
  // is sent (design review Decision 22, "Match exactly"). `countFinishedPicks` is the app's read.
  // `faceAvatars` since 2026-12-16: the phone Home row draws the app's Home card, faces and all —
  // the same read the app makes (lib/pools/appCards.ts).
  const cardRows = await readPoolCards(supabase, createAdminClient(), activeMemberships, 'dashboard', {
    countFinishedPicks: true,
    faceAvatars: true,
  })
  const appCards = toWebPoolCards(cardRows, activeMemberships.map((m) => m.pool_entries))
  const pools = cardRows.map((card, i) => ({ ...card, appCard: appCards[i] }))

  // Filter to only active pools for dashboard display.
  //
  // `archived_at` (migration 040) is a separate axis from `status`: status is the
  // competition lifecycle, archive is visibility, and an archived pool must not
  // count toward any cross-pool stat until it is restored.
  //
  // ('active' is not a value `pools_status_check` permits — it only allows
  // 'open' and 'completed' — so that clause was dead. Kept out deliberately.)
  const activePools = pools.filter((p: any) => p.status === 'open' && !p.archived_at)

  // Calculate stats from active pools. The points are the cards' points — each
  // the pool leaderboard's total, Showdown duel points included.
  const totalPools = activePools.length
  const totalPoints = activePools.reduce((sum: number, p: any) => sum + (p.total_points ?? 0), 0)
  const bestRank = activePools
    .filter((p: any) => p.current_rank != null)
    .reduce((best: number | null, p: any) => {
      if (best === null) return p.current_rank
      return p.current_rank < best ? p.current_rank : best
    }, null as number | null)

  // Build activity feed from multiple sources. Completed pools still contribute
  // (their history is worth seeing), but ARCHIVED pools do not — an archived
  // pool is excluded from stats, trophies and anything else until restored.
  const allActivities: any[] = []
  for (const m of (userPools ?? [])) {
    const pool = (m as any).pools
    if (pool?.archived_at) continue
    const poolName = pool.pool_name
    const poolId = pool.pool_id
    const entries = ((m as any).pool_entries || []) as any[]

    // 1. JOINED event
    allActivities.push({
      type: 'joined' as const,
      poolName,
      poolId,
      date: m.joined_at,
      hasPredictions: entries.some((e: any) => e.has_submitted_predictions),
    })

    // 2. SUBMITTED / AUTO_SUBMITTED events (per entry)
    for (const entry of entries) {
      if (entry.predictions_submitted_at) {
        if (entry.auto_submitted) {
          allActivities.push({
            type: 'auto_submitted' as const,
            poolName,
            poolId,
            date: entry.predictions_submitted_at,
            entryName: entry.entry_name,
          })
        } else {
          allActivities.push({
            type: 'submitted' as const,
            poolName,
            poolId,
            date: entry.predictions_submitted_at,
            entryName: entry.entry_name,
          })
        }
      }
    }

    // 3. ENTRY_CREATED events (only additional entries, not the auto-created first one)
    for (const entry of entries) {
      if (entry.entry_number > 1 && entry.created_at) {
        allActivities.push({
          type: 'entry_created' as const,
          poolName,
          poolId,
          date: entry.created_at,
          entryName: entry.entry_name,
        })
      }
    }

    // 4. DEADLINE_PASSED event (only if deadline is in the past)
    if (pool.prediction_deadline) {
      const deadlineDate = new Date(pool.prediction_deadline)
      if (deadlineDate < new Date()) {
        allActivities.push({
          type: 'deadline_passed' as const,
          poolName,
          poolId,
          date: pool.prediction_deadline,
        })
      }
    }

    // 5. RANK MOVEMENT events (per entry with rank change)
    for (const entry of entries) {
      if (
        entry.current_rank !== null &&
        entry.previous_rank !== null &&
        entry.last_rank_update &&
        entry.current_rank !== entry.previous_rank
      ) {
        const delta = entry.previous_rank - entry.current_rank
        if (delta > 0) {
          allActivities.push({
            type: 'rank_up' as const,
            poolName,
            poolId,
            date: entry.last_rank_update,
            rankDelta: delta,
            newRank: entry.current_rank,
            entryName: entry.entry_name,
          })
        } else {
          allActivities.push({
            type: 'rank_down' as const,
            poolName,
            poolId,
            date: entry.last_rank_update,
            rankDelta: Math.abs(delta),
            newRank: entry.current_rank,
            entryName: entry.entry_name,
          })
        }
      }
    }
  }

  // 6. MENTIONED events — messages where current user is @mentioned
  const poolIds = (userPools ?? []).map((m: any) => m.pools.pool_id)
  if (poolIds.length > 0) {
    const { data: mentionRows } = await supabase
      .from('pool_messages')
      .select('message_id, pool_id, user_id, created_at')
      .contains('mentions', [userData.user_id])
      .in('pool_id', poolIds)
      .order('created_at', { ascending: false })
      .limit(20)

    // Mentions from people this member blocked (158) are not shown.
    const { data: blockRows } = await supabase.from('user_blocks').select('blocked_id')
    const blockedIds = new Set((blockRows ?? []).map((b: { blocked_id: string }) => b.blocked_id))
    const mentionMessages = (mentionRows ?? []).filter((m: { user_id: string }) => !blockedIds.has(m.user_id))

    if (mentionMessages.length > 0) {
      const mentionerIds = [...new Set(mentionMessages.map((m: any) => m.user_id))]
      const { data: mentioners } = await supabase
        .from('users')
        .select('user_id, username')
        .in('user_id', mentionerIds)

      const mentionerMap = new Map(
        (mentioners ?? []).map((u: any) => [u.user_id, u.username])
      )

      for (const msg of mentionMessages) {
        const pool = (userPools ?? []).find((p: any) => p.pools.pool_id === msg.pool_id)
        if (pool) {
          allActivities.push({
            type: 'mentioned' as const,
            poolName: (pool as any).pools.pool_name,
            poolId: msg.pool_id,
            date: msg.created_at,
            mentionedBy: mentionerMap.get(msg.user_id) ?? 'someone',
          })
        }
      }
    }
  }

  // 7. POINTS_ADJUSTED events — admin point adjustments on user's entries
  const allEntryIds = (userPools ?? []).flatMap((m: any) =>
    ((m as any).pool_entries || []).map((e: any) => e.entry_id)
  )
  if (allEntryIds.length > 0) {
    const { data: adjustments } = await supabase
      .from('point_adjustments')
      .select('id, entry_id, pool_id, amount, reason, created_at')
      .in('entry_id', allEntryIds)
      .order('created_at', { ascending: false })
      .limit(20)

    for (const adj of adjustments ?? []) {
      const pool = (userPools ?? []).find((p: any) => p.pools.pool_id === adj.pool_id)
      if (pool) {
        allActivities.push({
          type: 'points_adjusted' as const,
          poolName: (pool as any).pools.pool_name,
          poolId: adj.pool_id,
          date: adj.created_at,
          adjustment: adj.amount,
          reason: adj.reason,
        })
      }
    }
  }

  // Home's clock-dependent words (greeting, Activity day headings, "5m ago") render from this:
  // now, in the VISITOR's time zone rather than the server's UTC — see lib/viewerClock.ts.
  const viewerClock = serverViewerClock((await headers()).get('x-vercel-ip-timezone'))

  const activities = allActivities
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 15)

  return (
    <DashboardClient
      user={userData}
      pools={activePools}
      liveMatches={normalizedLiveMatches}
      upcomingMatches={normalizedUpcomingMatches}
      activities={activities}
      totalPools={totalPools}
      totalPoints={totalPoints}
      bestRank={bestRank}
      viewerClock={viewerClock}
    />
  )
}
