import { roundLabel } from '@/lib/competitionRounds'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { getShadowReadPools, readEntryScoring, readRecentForm } from '@/lib/scoring/readSource'
import { readLeagueCardFacts } from '@/lib/league/poolCards'
import { readPoolEntryFacts } from '@/lib/pools/entryFacts'
import { readLeagueDashboardFixtures } from '@/lib/league/read'
import type { EntryScoring } from '@/lib/scoring/readSource'
import { redirect } from 'next/navigation'
import { fetchMatchConductForTournaments } from '@/lib/matchConduct'
import { resolveEntryLevel } from '@/lib/entryLevel'
import { pickBestEntry } from '@/lib/bestEntry'
import { DashboardClient } from './DashboardClient'
import { readCrewNeeds } from '@/lib/crews/needs'
import type { NeedItem } from '@/lib/activity/needsYou'
import type { MatchWithResult } from '@/lib/bonusCalculation'
import type { Team, MatchConductData } from '@/lib/tournament'

/**
 * The fields of a `pool_members` row the league branches below read. Narrow on
 * purpose — see the identical note in app/pools/page.tsx.
 */
type LeagueMembership = {
  pools: {
    pool_id: string
    prediction_mode: string
    tournament_id: string
    /** 'open' | 'completed' — the competition lifecycle (pools_status_check). */
    status: string
    /** Migration 040. A separate axis from status: this is visibility. */
    archived_at: string | null
    league_mode: string | null
    league_season_id: string | null
    league_table_lock_at: string | null
    /** ⬅ 143. The matchweek this pool plays from; NULL means no floor. */
    league_start_matchweek: number | null
  }
  // The three columns `pickBestEntry` sorts on, plus the id. Both are NULL for
  // every league entry — which is exactly why the league branches replace what
  // they feed, not how the best entry is chosen: with all ranks null the tie
  // falls to the first entry, and a league member has one.
  pool_entries?: Array<{
    entry_id: string
    current_rank?: number | null
    scored_total_points?: number | null
  }> | null
}


export default async function DashboardPage() {
  const supabase = await createClient()

  // STEP 1: Get authenticated user
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // STEP 2: Look up user_id from users table
  const { data: userData } = await supabase
    .from('users')
    .select('user_id, username, full_name, is_super_admin')
    .eq('auth_user_id', user.id)
    .single()

  if (!userData) redirect('/login')

  // Crews → "Needs you" (decision 8: the World Cup groups are on the web). Started here and awaited
  // at the end so it runs alongside everything below. A crew failure must never take the dashboard
  // down. (An invite to an address with no account arrives by its emailed link — /crew-invite —
  // never by matching the address here: email confirmation is off; see migration 155.)
  const crewNeedsPromise: Promise<NeedItem[]> = (async () => {
    return readCrewNeeds(createAdminClient(), userData.user_id, Date.now())
  })().catch((err) => {
    console.error('[dashboard] crew needs failed', err)
    return [] as NeedItem[]
  })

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
        predictions_last_saved_at,
        auto_submitted,
        created_at,
        total_points,
        current_rank,
        previous_rank,
        last_rank_update,
        match_points,
        bonus_points,
        scored_total_points,
        point_adjustment
      )
    `)
    .eq('user_id', userData.user_id)
    .order('joined_at', { ascending: false })

  // STEP 4a: Fetch live matches — only from tournaments the user has pools in
  // Collect unique tournament IDs from user's pools
  const userTournamentIds = [...new Set((userPools ?? []).map((m: any) => m.pools.tournament_id))]

  // ---- what the matches panel is allowed to show -------------------------
  //
  // ⚠ NARROWER THAN `userTournamentIds`, and deliberately a separate set. That
  // one still feeds the bonus calculation, which has to cover completed and
  // archived pools or their scores stop rendering. The panel is a different
  // question — "what is on next for me" — and a finished or archived pool has
  // no answer to it.
  //
  // ⚠ AND IT HAS TWO SOURCES. `matches` holds ZERO rows for a league
  // tournament; a league's fixtures are `league_fixtures`, keyed by season. So
  // a member whose only pool was a Premier League one saw "No upcoming matches
  // scheduled" on a Saturday with ten games to come — silently, because an
  // empty result is a valid one.
  const activeMemberships = ((userPools ?? []) as unknown as LeagueMembership[]).filter(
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

  // STEP 4c: Fetch shared data needed for bonus calculation (teams, conduct)
  // Both scoped to the tournaments this user actually has pools in. Unscoped,
  // these pulled every team and every conduct row in the database — and the
  // conduct read was silently capped at 1,000 rows by PostgREST.
  const [{ data: allTeams }, conductRes] = await Promise.all([
    supabase
      .from('teams')
      .select('team_id, country_name, country_code, group_letter, fifa_ranking_points, flag_url')
      .in('tournament_id', userTournamentIds)
      .order('group_letter', { ascending: true })
      .order('fifa_ranking_points', { ascending: false }),
    fetchMatchConductForTournaments(supabase, userTournamentIds),
  ])

  const teams: Team[] = (allTeams ?? []).map((t: any) => ({
    ...t,
    group_letter: t.group_letter?.trim() || '',
    country_code: t.country_code?.trim() || '',
  }))

  const conductData: MatchConductData[] = conductRes

  // STEP 4d: Determine which pools have started scoring. Signal: any entry
  // in the pool has total_points > 0. This mirrors recalculatePool's gate
  // at lib/scoring/core.ts:222 (scores fire for live OR completed matches
  // with non-null _ft scores), so the dashboard card flips on at the same
  // instant the leaderboard does — including the first live-scored match,
  // not only after full-time. Pre-tournament every entry is at 0 points
  // and stored current_rank is stale/sparse, so we hide rank entirely.
  //
  // ⚠ ONLY THE POOLS HOME SHOWS (item 9, step 1). Home renders open,
  // unarchived pools only, so the per-pool facts below are read for those and
  // nothing else. Same filter as `activePools`, so the output is identical.
  type ShownCheck = { pools?: { status?: string | null; archived_at?: string | null } | null }
  const shownMemberships = ((userPools ?? []) as ShownCheck[]).filter(
    (m) => m.pools?.status === 'open' && !m.pools?.archived_at,
  )
  const shownPoolIds = Array.from(
    new Set((shownMemberships as Array<{ pools: { pool_id: string } }>).map((m) => m.pools.pool_id)),
  )
  // Hoisted above the scoring gate below, which needs it: that gate reads
  // `league_entry_totals`, which is RLS-protected.
  const scoringAdmin = createAdminClient()
  // Entry counts and the World Cup arm of the scoring gate, for every shown
  // pool in ONE read (item 9, step 2; migration 208). These were a count query
  // per pool plus a row per scoring entry. Read with the signed-in user's
  // client, so the same access rule decides what is counted.
  const entryFacts = await readPoolEntryFacts(supabase, shownPoolIds, 'dashboard')
  const hasScoringByPool = new Map<string, boolean>()
  for (const [poolId, facts] of entryFacts) {
    if (facts.hasScoring) hasScoringByPool.set(poolId, true)
  }
  if (shownPoolIds.length > 0) {
    // The league arm of the same gate — see the fuller note in app/pools/page.tsx.
    // Still a gate rather than `final_rank != null`: the league engine ranks
    // every entry from the moment the pool exists, all on zero.
    const leaguePoolIds = (shownMemberships as unknown as LeagueMembership[])
      .filter((m) => m.pools.prediction_mode === 'league_pickem')
      .map((m) => m.pools.pool_id)
    if (leaguePoolIds.length > 0) {
      // ⚠ ADMIN, NOT `supabase`. This one query used the request-scoped client
      // while every other read of `league_entry_totals` on this page uses the
      // admin one — and the table is RLS-protected, so it came back EMPTY. The
      // error was discarded too (`const { data }`), so nothing said so.
      //
      // The visible symptom was the Rank tile reading "—" on every league card
      // while `final_rank` sat in the table beside the points that DID render:
      // points came through the admin read, the rank was suppressed by this
      // gate. It is still a gate — total_points > 0 — so "#1 of 4" before a ball
      // is kicked stays suppressed, which is what the gate is for.
      const { data: leagueScored, error: leagueScoredErr } = await scoringAdmin
        .from('league_entry_totals')
        .select('pool_id')
        .in('pool_id', leaguePoolIds)
        .gt('total_points', 0)
      if (leagueScoredErr) console.error('league scoring gate:', leagueScoredErr.message)
      for (const row of (leagueScored ?? []) as Array<{ pool_id: string }>) {
        hasScoringByPool.set(row.pool_id, true)
      }
    }
  }

  // Per-entry XP level (real XP system, same as the in-pool Form tab) so cards
  // can show the user's HIGHEST level across their entries. Batched by entry_id;
  // entries without an entry_xp_state row default to level 1 (Rookie).
  const xpEntryIds = ((userPools ?? []) as unknown as LeagueMembership[])
    .filter((m) => m.pools.prediction_mode !== 'league_pickem')
    .flatMap((m) => (m.pool_entries ?? []).map((e) => e.entry_id))
  const levelByEntry = new Map<string, number>()
  if (xpEntryIds.length > 0) {
    const { data: xpRows } = await supabase
      .from('entry_xp_state')
      .select('entry_id, current_level')
      .in('entry_id', xpEntryIds)
    for (const row of (xpRows ?? []) as Array<{ entry_id: string; current_level: number | null }>) {
      levelByEntry.set(row.entry_id, row.current_level ?? 1)
    }
  }


  // The competition's colour key for the card stripe. `external_league_id` is
  // the api-football league id and is the SAME key CreatePoolModal already uses
  // to build a competition's crest URL, so the crest and the colour cannot
  // drift apart. One batched read for every tournament on the page.
  const leagueIdByTournament = new Map<string, number>()
  {
    const ids = Array.from(
      new Set(((userPools ?? []) as unknown as LeagueMembership[]).map((m) => m.pools.tournament_id).filter(Boolean)),
    ) as string[]
    if (ids.length > 0) {
      const { data: comps } = await supabase
        .from('tournaments')
        .select('tournament_id, external_league_id')
        .in('tournament_id', ids)
      for (const row of (comps ?? []) as Array<{ tournament_id: string; external_league_id: number | null }>) {
        if (row.external_league_id != null) leagueIdByTournament.set(row.tournament_id, row.external_league_id)
      }
    }
  }

  // STEP 5: Enrich each pool with calculated points (match + bonus), member count, match counts
  // Scoring source resolution — one pass, before the per-pool work. See the
  // fuller note in app/pools/page.tsx: shadow_* tables are RLS deny-all, so
  // scoring must be read with the service role, scoped to entry ids that came
  // out of the RLS-checked membership query above.
  const shadowPools = await getShadowReadPools(scoringAdmin)

  // ⚠ THE SOURCE IS THREE-VALUED. See the fuller note in app/pools/page.tsx:
  // this was `shadowPools.has(pool_id) ? 'shadow' : 'prod'`, which has no way
  // to say 'league', so every league pool was read out of World Cup tables that
  // are empty for it — silently, because empty is a valid result.
  const sourceFor = (pool: { pool_id: string; prediction_mode: string }): 'prod' | 'shadow' | 'league' =>
    pool.prediction_mode === 'league_pickem'
      ? 'league'
      : shadowPools.has(pool.pool_id)
        ? 'shadow'
        : 'prod'

  const entryIdsBySource = { shadow: [] as string[], league: [] as string[] }
  for (const m of ((userPools ?? []) as unknown as LeagueMembership[])) {
    const source = sourceFor(m.pools)
    if (source === 'prod') continue
    for (const e of m.pool_entries ?? []) entryIdsBySource[source].push(e.entry_id)
  }
  const scoredByEntry = new Map<string, EntryScoring>()
  for (const source of ['shadow', 'league'] as const) {
    if (entryIdsBySource[source].length === 0) continue
    const read = await readEntryScoring(scoringAdmin, entryIdsBySource[source], source)
    for (const [k, v] of read) scoredByEntry.set(k, v)
  }

  const leagueFacts = await readLeagueCardFacts(
    scoringAdmin,
    ((userPools ?? []) as unknown as LeagueMembership[])
      .filter((m) => m.pools.prediction_mode === 'league_pickem')
      .map((m) => {
        const entries = m.pool_entries ?? []
        return {
          poolId: m.pools.pool_id,
          seasonId: m.pools.league_season_id,
          leagueMode: m.pools.league_mode,
          tableLockAt: m.pools.league_table_lock_at,
          startMatchweek: m.pools.league_start_matchweek ?? null,
          entryId: pickBestEntry(entries, scoredByEntry)?.entry_id ?? entries[0]?.entry_id ?? null,
        }
      }),
  )

  // ⚠ ONLY THE POOLS HOME SHOWS GO THROUGH THE PER-POOL READS (item 9, step 1).
  // This loop makes about six reads per pool (faces, matches twice, rounds,
  // form, predictions), and everything it builds is filtered to open,
  // unarchived pools below (`activePools`) before anything uses it. It used to
  // run for EVERY pool first: on 2026-12-09, 621 of the 635 pools members could
  // see were finished World Cup pools, read on every Home load and thrown away.
  // `shownMemberships` (above) is the same filter as `activePools`, applied
  // before the reads, so the output is identical by construction.
  const pools = await Promise.all(
    shownMemberships.map(async (m: any) => {
      const pool = m.pools

      // Member count AND the first three faces, in ONE query.
      //
      // ⚠ `count: 'exact'` alongside `.limit(3)` still counts the WHOLE table —
      // PostgREST's Content-Range total ignores the range — so this is the same
      // round trip the count used to be, and the avatar stack in the card's foot
      // rides along free. Do not split it back into two.
      //
      // Three by `joined_at` ascending, matching RN's home PoolCard. The largest
      // pool in production has 192 members and the busiest account is in 17
      // pools, so nothing here approaches the 1,000-row PostgREST cap.
      const { data: memberFaces, count: memberCount, error: membersErr } = await supabase
        .from('pool_members')
        .select('user_id, users!inner(full_name, username)', { count: 'exact' })
        .eq('pool_id', pool.pool_id)
        .order('joined_at', { ascending: true })
        .limit(3)
      // ⚠ Read, don't discard. A destructure that keeps only `data` turns a 400
      // into an empty card that renders forever — see the note on unfiltered
      // selects in lib/scoring/readSource.ts.
      //
      // ⚠ FLATTENED TO A STRING ON PURPOSE. `PostgrestError extends Error`, so
      // its `message` is non-enumerable, and Next's dev overlay serialises the
      // object it is handed — which printed this as a bare `{}` and said
      // nothing at all. Interpolate the fields or the log is useless.
      if (membersErr) {
        console.error(
          `[pool card] member faces ${pool.pool_id} — ${membersErr.code || 'no-code'}: ` +
            `${membersErr.message} | details=${membersErr.details ?? '-'} | hint=${membersErr.hint ?? '-'}`,
        )
      }
      const members = ((memberFaces ?? []) as unknown as Array<{
        user_id: string
        users: { full_name: string | null; username: string | null }
      }>).map((m) => ({
        user_id: m.user_id,
        full_name: m.users?.full_name ?? null,
        username: m.users?.username ?? null,
      }))

      // Total entries (drives the "Rank X of Y" denominator — pools can have
      // multi-entry members, so entry count is the correct basis for a
      // leaderboard position, not member count). Read once for every shown
      // pool above, by `pool_entries.pool_id` (`readPoolEntryFacts`).
      const totalEntries = entryFacts.get(pool.pool_id)?.entryCount ?? 0

      // ⚠ SKIPPED FOR A LEAGUE. `matches` holds zero rows for every league
      // tournament_id — a league's fixtures are `league_fixtures` — so both of
      // these were a full round trip each, per league pool, per dashboard load,
      // to fetch nothing. The second is the expensive one: it selects every
      // column of every match with both team joins.
      const isLeaguePool = pool.prediction_mode === 'league_pickem'

      const { count: totalMatchesCount } = isLeaguePool
        ? { count: 0 }
        : await supabase
            .from('matches')
            .select('*', { count: 'exact', head: true })
            .eq('tournament_id', pool.tournament_id)

      // Get ALL matches for this tournament (needed for bonus calculation)
      const { data: allMatches } = isLeaguePool
        ? { data: [] }
        : await supabase
            .from('matches')
            .select('*, home_team:teams!matches_home_team_id_fkey(country_name, flag_url), away_team:teams!matches_away_team_id_fkey(country_name, flag_url)')
            .eq('tournament_id', pool.tournament_id)
            .order('match_number', { ascending: true })

      // Normalize match join results
      const normalizedMatches: MatchWithResult[] = (allMatches ?? []).map((match: any) => ({
        ...match,
        home_team: Array.isArray(match.home_team) ? match.home_team[0] ?? null : match.home_team,
        away_team: Array.isArray(match.away_team) ? match.away_team[0] ?? null : match.away_team,
      }))

      // Get entries for this member. "Best" = lowest leaderboard rank, so the
      // card's rank, points, and form dots all describe the same entry.
      const entries = ((m as any).pool_entries || []) as any[]
      // `scoredByEntry` is passed because a shadow or league pool's ranks are
      // NOT on `pool_entries` — without it this picks an arbitrary entry and the
      // card shows one entry's points under another's rank.
      const bestEntry = pickBestEntry(entries, scoredByEntry)
      const defaultEntry = bestEntry || entries[0]
      const defaultEntryId = defaultEntry?.entry_id

      // For progressive pools, determine prediction status from round submissions
      // (pool_entries.has_submitted_predictions is not set by round submission flow)
      let anySubmitted = entries.some((e: any) => e.has_submitted_predictions)
      let currentRoundLabel: string | null = null
      if (pool.prediction_mode === 'progressive' && defaultEntryId) {
        const [{ data: roundStates }, { data: roundSubs }] = await Promise.all([
          supabase
            .from('pool_round_states')
            .select('round_key, state')
            .eq('pool_id', pool.pool_id),
          supabase
            .from('entry_round_submissions')
            .select('round_key, has_submitted')
            .eq('entry_id', defaultEntryId),
        ])
        const submittedRounds = new Set(
          (roundSubs ?? []).filter((s: any) => s.has_submitted).map((s: any) => s.round_key)
        )
        const openRounds = (roundStates ?? [])
          .filter((r: any) => r.state === 'open')
          .map((r: any) => r.round_key as string)
        const unsubmittedOpenRounds = openRounds.filter(rk => !submittedRounds.has(rk))

        if (unsubmittedOpenRounds.length > 0) {
          // There's an open round that needs predictions
          anySubmitted = false
          const { ROUND_LABELS } = await import('@/lib/tournament')
          currentRoundLabel = roundLabel(unsubmittedOpenRounds[0])
        } else if (submittedRounds.size > 0) {
          // All open rounds are submitted (or no rounds are open) — user is all set
          anySubmitted = true
        }
      }

      // Read stored v2 scores instead of computing on-the-fly. Shadow-enabled
      // pools resolve from shadow_entry_totals; the fallback keeps prod values
      // byte-identical when the flag is off.
      const scoring = defaultEntryId ? scoredByEntry.get(defaultEntryId) : undefined
      const matchPoints = scoring?.match_points ?? defaultEntry?.match_points ?? 0
      const bonusPoints = scoring?.bonus_points ?? defaultEntry?.bonus_points ?? 0

      // Same source as the pool's leaderboard — see the note in app/pools/page.tsx.
      // Bounded (limit 5) rather than readMatchScores, which would pull every
      // match score for every entry to render five dots.
      const source = sourceFor(pool)

      let form: string[] = []
      if (defaultEntryId) {
        form = await readRecentForm(scoringAdmin, defaultEntryId, source, 5)
      }

      // A league pool answers its deadline, its action pill and its progress
      // from its own rhythm — see lib/league/poolCards.ts.
      const league = leagueFacts.get(pool.pool_id)

      // Build per-entry progress (prediction counts for each entry)
      const entryIds = isLeaguePool ? [] : entries.map((e: any) => e.entry_id)
      let entryPredCounts: Record<string, number> = {}
      if (entryIds.length > 0) {
        const { data: entryPreds } = await supabase
          .from('predictions')
          .select('entry_id')
          .in('entry_id', entryIds)
        if (entryPreds) {
          for (const p of entryPreds) {
            entryPredCounts[p.entry_id] = (entryPredCounts[p.entry_id] || 0) + 1
          }
        }
      }

      const entriesProgress = entries.map((e: any) => ({
        entry_id: e.entry_id,
        entry_name: e.entry_name,
        predictedMatches: entryPredCounts[e.entry_id] || 0,
        has_submitted: e.has_submitted_predictions || false,
      }))

      const adjustment = bestEntry?.point_adjustment ?? 0

      return {
        ...pool,
        role: m.role,
        match_points: matchPoints,
        bonus_points: bonusPoints,
        total_points: matchPoints + bonusPoints + adjustment,
        // Best (lowest) rank across all of this user's entries — the card
        // shows the user's best leaderboard position, and points/form above
        // come from this same entry (bestEntry = lowest rank by construction).
        current_rank: scoring?.current_rank ?? defaultEntry?.current_rank ?? null,
        // Highest XP level across all of this user's entries — matches the
        // in-pool Form tab (scored snapshot if present, else live pre-tournament
        // submission-badge level). Defaults to 1.
        //
        // ⚠ NULL for a league pool, where the card shows the matchweek instead.
        // XP is World Cup machinery on both sides — `entry_xp_state` is written
        // by World Cup scoring and the fallback counts rows in `predictions` —
        // so this returned 1 for every league member regardless of what they
        // had done.
        highest_level: league ? null : (() => {
          const levels = entries.map((e: any) =>
            resolveEntryLevel({
              snapshotLevel: levelByEntry.get(e.entry_id) ?? null,
              predictionCount: entryPredCounts[e.entry_id] || 0,
              totalMatches: totalMatchesCount ?? 0,
            })
          )
          return levels.length > 0 ? Math.max(...levels) : 1
        })(),
        has_submitted_predictions: league ? league.hasSubmitted : anySubmitted,
        // 185's rule: not asked while the matchweek before is being played.
        picks_due: league ? league.picksDue : true,
        predictions_submitted_at: bestEntry?.predictions_submitted_at ?? null,
        predictions_last_saved_at: bestEntry?.predictions_last_saved_at ?? null,
        joined_at: m.joined_at,
        memberCount: memberCount ?? 0,
        members,
        totalEntries,
        hasScoringStarted: hasScoringByPool.get(pool.pool_id) ?? false,
        // ⚠ THE UNIT IS THE OPEN MATCHWEEK FOR A LEAGUE, not the season. These
        // three are not rendered as a bar — they are the dashboard's
        // needs-attention sort key, which ranks a pool the member has STARTED
        // but not finished above one they have not touched. Over 380 fixtures
        // "12 of 380" would put a member who is fully up to date in the
        // started-not-finished bucket every week of the season. The weekly
        // question is the one the sort is actually asking.
        totalMatches: league ? league.totalPicks : (totalMatchesCount ?? 0),
        completedMatches: league
          ? league.completedPicks
          : normalizedMatches.filter((m: any) => m.is_completed).length,
        predictedMatches: league ? league.madePicks : (entryPredCounts[defaultEntryId] || 0),
        entries: entriesProgress,
        form,
        currentRoundLabel,
        prediction_deadline: league ? league.deadlineAt : pool.prediction_deadline,
        externalLeagueId: leagueIdByTournament.get(pool.tournament_id) ?? null,
        openMatchweekNumber: league?.openMatchweekNumber ?? null,
        inPlayMatchweekNumber: league?.inPlayMatchweekNumber ?? null,
        matchweekCount: league?.matchweekCount ?? null,
        // Showdown's four tiles. NULL for every other mode.
        showdown: league?.showdown ?? null,
        lms: league?.lms ?? null,
        table: league?.table ?? null,
      }
    })
  )

  // Filter to only active pools for dashboard display.
  //
  // `archived_at` (migration 040) is a separate axis from `status`: status is the
  // competition lifecycle, archive is visibility, and an archived pool must not
  // count toward any cross-pool stat until it is restored.
  //
  // ('active' is not a value `pools_status_check` permits — it only allows
  // 'open' and 'completed' — so that clause was dead. Kept out deliberately.)
  const activePools = pools.filter((p: any) => p.status === 'open' && !p.archived_at)

  // Calculate stats from active pools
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

  const activities = allActivities
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 15)

  const crewNeeds = await crewNeedsPromise

  return (
    <DashboardClient
      user={userData}
      crewNeeds={crewNeeds}
      pools={activePools}
      liveMatches={normalizedLiveMatches}
      upcomingMatches={normalizedUpcomingMatches}
      activities={activities}
      totalPools={totalPools}
      totalPoints={totalPoints}
      bestRank={bestRank}
    />
  )
}
