import { createClient, createAdminClient } from '@/lib/supabase/server'
import { readPoolCards, type CardMembership, type CardPoolRow } from '@/lib/pools/cardRead'
import { toWebPoolCards } from '@/lib/pools/webCardRead'
import { readLeagueDashboardFixtures } from '@/lib/league/read'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { currentBanner } from '@/lib/banner/current'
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
  // Started here so it runs alongside the cards; it never throws.
  const banner = currentBanner(createAdminClient(), userData.user_id)
  const cardRows = await readPoolCards(supabase, createAdminClient(), activeMemberships, 'dashboard', {
    countFinishedPicks: true,
    faceAvatars: true,
    pinsOf: userData.user_id,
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

  // Home's clock-dependent words (the greeting) render from this:
  // now, in the VISITOR's time zone rather than the server's UTC — see lib/viewerClock.ts.
  const viewerClock = serverViewerClock((await headers()).get('x-vercel-ip-timezone'))

  return (
    <DashboardClient
      user={userData}
      pools={activePools}
      liveMatches={normalizedLiveMatches}
      upcomingMatches={normalizedUpcomingMatches}
      totalPools={totalPools}
      totalPoints={totalPoints}
      bestRank={bestRank}
      viewerClock={viewerClock}
      banner={await banner}
    />
  )
}
