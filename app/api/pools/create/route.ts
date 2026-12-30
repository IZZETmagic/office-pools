import { NextRequest, NextResponse } from 'next/server'
import { seatSelectionError, spotsForCap } from '@/lib/crews/rules'
import { holdSeats } from '@/lib/crews/store'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { seedPoolRoundStates } from '@/lib/poolRoundStates'

const SCORING_DEFAULTS = {
  group_exact_score: 100,
  group_correct_difference: 75,
  group_correct_result: 50,
  knockout_exact_score: 200,
  knockout_correct_difference: 150,
  knockout_correct_result: 100,
  round_16_multiplier: 2,
  quarter_final_multiplier: 3,
  semi_final_multiplier: 4,
  third_place_multiplier: 4,
  final_multiplier: 8,
  pso_enabled: true,
  pso_exact_score: 100,
  pso_correct_difference: 75,
  pso_correct_result: 50,
  bonus_group_winner_and_runnerup: 150,
  bonus_group_winner_only: 100,
  bonus_group_runnerup_only: 50,
  bonus_both_qualify_swapped: 75,
  bonus_one_qualifies_wrong_position: 25,
  bonus_all_16_qualified: 75,
  bonus_12_15_qualified: 50,
  bonus_8_11_qualified: 25,
  bonus_correct_bracket_pairing: 50,
  bonus_match_winner_correct: 50,
  bonus_champion_correct: 1000,
  bonus_second_place_correct: 25,
  bonus_third_place_correct: 25,
  bonus_best_player_correct: 100,
  bonus_top_scorer_correct: 100,
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { userData } = auth.data

  const body = await request.json()
  const {
    pool_name,
    description,
    tournament_id,
    league_season_id,
    league_mode,
    league_depth,
    league_table_profile,
    league_start_matchweek,
    prediction_deadline,
    prediction_mode,
    is_private,
    max_participants,
    max_entries_per_user,
    // Crews (154): the crew this pool is a season of, and who gets a saved spot in it.
    crew_id,
    seat_user_ids,
  } = body

  if (!pool_name?.trim()) {
    return NextResponse.json({ error: 'Pool name is required.' }, { status: 400 })
  }
  if (!tournament_id && !league_season_id) {
    return NextResponse.json({ error: 'A competition is required.' }, { status: 400 })
  }

  const adminClient = createAdminClient()

  // ── Crews ────────────────────────────────────────────────────────────────────
  // A crew's pool: checked here, BEFORE anything is written, so a refusal never
  // leaves a pool behind. The creator must be an active member (any member may
  // start a pool — Decision 1); the pool is private (Decision 6, and 154's CHECK);
  // and the saved spots never exceed what the pool can hold (decision 7 — a saved
  // spot is a promise). New pools are Free, enforced from creation (075).
  let crewSeats: string[] = []
  if (crew_id != null) {
    if (typeof crew_id !== 'string') {
      return NextResponse.json({ error: 'crew_id must be a crew id.' }, { status: 400 })
    }
    if (is_private === false) {
      return NextResponse.json({ error: 'Crew pools are always private.' }, { status: 400 })
    }
    const { data: crew } = await adminClient
      .from('crews')
      .select('crew_id, closed_at')
      .eq('crew_id', crew_id)
      .maybeSingle()
    const { data: crewMembers } = await adminClient
      .from('crew_members')
      .select('user_id')
      .eq('crew_id', crew_id)
      .is('left_at', null)
    const activeIds = new Set((crewMembers ?? []).map((m) => m.user_id as string))
    if (!crew || crew.closed_at || !activeIds.has(userData.user_id)) {
      return NextResponse.json({ error: 'Crew not found.' }, { status: 404 })
    }
    crewSeats = Array.isArray(seat_user_ids)
      ? seat_user_ids.filter((x: unknown): x is string => typeof x === 'string')
      : []
    const { data: cap } = await adminClient.rpc('pool_tier_member_cap', { p_tier: 'free' })
    const seatError = seatSelectionError({
      chosen: crewSeats,
      activeMemberIds: activeIds,
      starterId: userData.user_id,
      spots: spotsForCap((cap as number | null) ?? null),
    })
    if (seatError) return NextResponse.json({ error: seatError }, { status: 400 })
  }

  // A league pool carries BOTH ids in the vertical slice — see
  // drafts/2026-08-22_league_vertical_slice.md §1. `tournament_id` stays
  // populated so the ~50 World Cup code paths that read it keep working
  // unchanged; `league_season_id` is what the league path reads.
  //
  // The placeholder tournament is resolved SERVER-SIDE from the season rather
  // than taken from the client: the two must agree, and until the full L4 lands
  // the XOR nothing in the database enforces that. Trusting a client-supplied
  // pair is how they would drift.
  let resolvedTournamentId: string | null = tournament_id ?? null
  let resolvedMode: string = prediction_mode
  let resolvedDeadline: string | null = prediction_deadline ?? null
  let resolvedLeagueMode: string | null = null
  let resolvedProfile: string | null = null
  let resolvedTableLockAt: string | null = null
  let resolvedDepth: string | null = null
  // ⬅ 143. The matchweek the admin chose to start from. NULL until a league
  // branch below sets it, and NULL is a real answer — it means "no floor",
  // which is what every pool created before 143 has.
  let resolvedStartMatchweek: number | null = null
  // The first matchweek still open, resolved once in the league branch and read
  // again when Last Man Standing opens its first round. Two queries for one fact
  // is how the two answers start disagreeing.
  let firstOpenMatchweek: number | null = null

  if (league_season_id) {
    const { data: season, error: seasonErr } = await adminClient
      .from('league_seasons')
      .select('season_id, competition_name, season_label, external_league_id, external_season, external_provider')
      .eq('season_id', league_season_id)
      .maybeSingle()
    if (seasonErr) {
      return NextResponse.json({ error: `Could not read the league season: ${seasonErr.message}` }, { status: 500 })
    }
    if (!season) {
      return NextResponse.json({ error: 'That league season does not exist.' }, { status: 400 })
    }

    // The placeholder `tournaments` row for this competition-instance, matched
    // on the same (provider, league, season) triple loadSyncTargets dedupes on.
    const { data: placeholder, error: phErr } = await adminClient
      .from('tournaments')
      .select('tournament_id')
      .eq('external_provider', season.external_provider ?? 'api_football')
      .eq('external_league_id', season.external_league_id)
      .eq('external_season', season.external_season)
      .maybeSingle()
    if (phErr) {
      return NextResponse.json({ error: `Could not resolve the competition: ${phErr.message}` }, { status: 500 })
    }
    if (!placeholder) {
      // Refuse rather than inventing one. A league pool with no tournament_id
      // would violate the column's NOT NULL, and a wrong one would silently
      // scope every World Cup query on this pool to another competition.
      return NextResponse.json(
        { error: 'That league has no competition record yet — import it before creating pools.' },
        { status: 409 },
      )
    }

    resolvedTournamentId = placeholder.tournament_id
    // The mode IS the competition kind; it is not the client's to choose.
    resolvedMode = 'league_pickem'

    // A league has no single pool-wide deadline — each matchweek locks at its
    // own first kickoff, enforced by enforce_league_prediction_before_lock.
    // v3.1 handles that by making prediction_deadline NULL, which needs a
    // DROP NOT NULL the slice deliberately does not do (§1 of the plan), so a
    // NULL here would raise 23502.
    //
    // Instead the deadline is set to the season's LAST kickoff. That satisfies
    // NOT NULL and is inert for the whole season: `isDeadlinePassed` stays
    // false, so `computeReveal`'s scope:'all' branch — the one that reveals a
    // member's entire entry — cannot fire. The real locks are per matchweek.
    const { data: lastKickoff } = await adminClient
      .from('league_matchweeks')
      .select('last_kickoff_at')
      .eq('season_id', league_season_id)
      .not('last_kickoff_at', 'is', null)
      .order('last_kickoff_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (!lastKickoff?.last_kickoff_at) {
      return NextResponse.json(
        { error: 'That league season has no scheduled fixtures yet.' },
        { status: 409 },
      )
    }
    resolvedDeadline = lastKickoff.last_kickoff_at as string

    // ------------------------------------------------------- level 1: mode
    // Plan §0.1. `league_mode` is what kind of pool this is; `league_depth` is
    // how deep its picks go and is asked ONLY of the two modes that have picks.
    // Both are immutable after this insert.
    //
    // Validated against the same list as the CHECK rather than passed through:
    // a typo would otherwise reach the database as a 23514 the member sees as
    // "Please try again".
    const LEAGUE_MODES = ['pickem', 'showdown', 'last_man_standing', 'table']
    resolvedLeagueMode = typeof league_mode === 'string' ? league_mode : 'pickem'
    if (!LEAGUE_MODES.includes(resolvedLeagueMode)) {
      return NextResponse.json(
        { error: `Unknown league mode "${resolvedLeagueMode}".` },
        { status: 400 },
      )
    }

    // Depth belongs to the two modes that have weekly picks, and to no others.
    // Decision 6 keeps `results` the default — 380 taps is a season people
    // finish, where 760 numbers is not.
    if (resolvedLeagueMode === 'pickem' || resolvedLeagueMode === 'showdown') {
      resolvedDepth = league_depth === 'scores' ? 'scores' : 'results'
    }

    // ------------------------------------------- level 2: the start matchweek
    // Migration 143. Which matchweek this pool plays FROM, chosen by the admin.
    //
    // ⚠ THIS IS THE FIELD THE WIZARD USED TO COLLECT AND THROW AWAY. The
    // Settings step was titled "First matchweek deadline", and for every league
    // mode except table the date it produced was overwritten a few lines above
    // with the season's LAST kickoff and never looked at again. A pool created
    // the night before a Saturday with matchweek 5 chosen started in matchweek
    // 4, and in Last Man Standing that is not cosmetic — see 143's header.
    //
    // Table mode has no start matchweek by construction (Decision 11: a league
    // table is a full-time table) and a CHECK constraint says so. Its date is
    // `resolvedTableLockAt`, handled below and already correct.
    if (resolvedLeagueMode !== 'table') {
      // The first matchweek anybody could still be asked to pick in. Both
      // conditions matter: `lock_at` in the future is what "open" means, and
      // `fixture_count > 0` is what stops a pool starting in a matchweek that
      // re-homing emptied — 106's floor of five empties roughly one a season,
      // and an empty matchweek never opens (`league_open_matchweek` skips it),
      // so a pool floored into one would sit waiting for a week that will never
      // invite a pick.
      const { data: openMw } = await adminClient
        .from('league_matchweeks')
        .select('matchweek_number')
        .eq('season_id', league_season_id)
        .gt('lock_at', new Date().toISOString())
        .gt('fixture_count', 0)
        .order('matchweek_number', { ascending: true })
        .limit(1)
        .maybeSingle()
      firstOpenMatchweek = openMw?.matchweek_number ?? null

      if (firstOpenMatchweek === null) {
        // Nothing left to pick. Refusing beats creating a pool that can never
        // open a round — the same call the table branch makes below.
        return NextResponse.json(
          { error: 'This season has no matchweeks left to play — a pool needs at least one.' },
          { status: 409 },
        )
      }

      const chosen =
        typeof league_start_matchweek === 'number' && Number.isInteger(league_start_matchweek)
          ? league_start_matchweek
          : null

      if (chosen !== null) {
        // It has to be a matchweek this season actually has. A number that is
        // merely in range would pass the CHECK and then floor silently below,
        // which would look like the bug this whole change is about.
        const { data: chosenMw } = await adminClient
          .from('league_matchweeks')
          .select('matchweek_number')
          .eq('season_id', league_season_id)
          .eq('matchweek_number', chosen)
          .maybeSingle()
        if (!chosenMw) {
          return NextResponse.json(
            { error: `This season has no matchweek ${chosen}.` },
            { status: 400 },
          )
        }

        // ⭐ THE FLOOR, and the reason it is a floor rather than an equality.
        // Migration 095 already applied it to Showdown; 143 promotes it to the
        // rule for every mode. It can only ever move the start LATER, which is
        // the safe direction: a pool can be created seconds before a lock, and
        // starting in a week whose picker already shut is how somebody gets
        // eliminated in Last Man Standing without ever seeing one.
        resolvedStartMatchweek = Math.max(chosen, firstOpenMatchweek)
      }

      // ⬅ 164. SHOWDOWN'S FLOOR IS ITS FIRST DRAW, NOT THE LOCK. A pool's
      // first duel week is drawn 24 hours before that week's first kickoff
      // (Ryan, 2026-10-04), so the week that is "still open" by 143's rule can
      // already be past its draw — created on a Friday night, it would be drawn
      // the moment a second member joined, which is the bug 164 exists to end.
      // Such a pool starts the following week instead (Ryan's call: one stored
      // start, no picks-only first week).
      //
      // ⚠ RESOLVED IN SQL, NEVER HERE. `league_showdown_first_matchweek_for` is
      // the same function the reveal clock and the generator read, so the week
      // this stores and the week the pool is first drawn in cannot disagree.
      // Stored even when the admin chose nothing, so every Showdown pool states
      // its own first draw rather than implying it.
      if (resolvedLeagueMode === 'showdown') {
        const { data: firstDuelMw, error: firstDuelErr } = await adminClient.rpc(
          'league_showdown_first_matchweek_for',
          {
            p_season_id: league_season_id,
            p_floor: resolvedStartMatchweek ?? firstOpenMatchweek,
            p_at: new Date().toISOString(),
          },
        )
        if (firstDuelErr) {
          return NextResponse.json(
            { error: 'Could not work out which matchweek this pool starts in.' },
            { status: 500 },
          )
        }
        if (typeof firstDuelMw !== 'number') {
          return NextResponse.json(
            { error: 'This season has no matchweek left that a Showdown pool can be drawn for.' },
            { status: 409 },
          )
        }
        resolvedStartMatchweek = firstDuelMw
      }
    }

    if (resolvedLeagueMode === 'table') {
      resolvedProfile = league_table_profile === 'headline_only' ? 'headline_only' : 'full_table'

      // §3.4 — the deadline is the first kickoff of the first matchweek that
      // has NOT yet locked. Pool-level, so everyone in this pool faces the same
      // deadline and their scores stay comparable; and computed at creation, so
      // a pool started in November still gets a real, live prediction instead
      // of being asked for one whose deadline was August.
      const nowIso = new Date().toISOString()
      const { data: nextMw } = await adminClient
        .from('league_matchweeks')
        .select('first_kickoff_at, lock_at')
        .eq('season_id', league_season_id)
        .not('first_kickoff_at', 'is', null)
        .gt('lock_at', nowIso)
        .order('matchweek_number', { ascending: true })
        .limit(1)
        .maybeSingle()

      if (!nextMw?.first_kickoff_at) {
        // Every matchweek has locked: the season is over, or so close to it
        // that a table prediction would be a formality. Refusing is kinder than
        // creating a pool whose central question is already answered.
        return NextResponse.json(
          { error: 'This season has no matchweeks left to predict — a table pool needs at least one.' },
          { status: 409 },
        )
      }

      // THE ADMIN'S DATE, NOT THE FIXTURE LIST'S.
      //
      // §3.4 derived this from the first un-locked matchweek, and the wizard's
      // deadline field was collected and then ignored — so an admin picked a
      // date, and members were shown a different one. Worse for the case this
      // now serves: a pool created mid-season derived a deadline three days
      // out, and the admin could not say "everyone has until the 31st", which
      // is how a group actually starts one in October.
      //
      // The kickoff stays as the FALLBACK, so a wizard that sends nothing (or
      // sends a date already gone by the time the request lands) still gets a
      // real, live deadline rather than a dead pool.
      //
      // ⚠ `prediction_deadline` FROM THE BODY, NOT `resolvedDeadline`. By this
      // line `resolvedDeadline` is no longer the admin's date: the league
      // branch above replaced it with the season's LAST kickoff, deliberately,
      // as an inert value that satisfies NOT NULL and keeps
      // `isDeadlinePassed` false all season. Reading it here would have set
      // every table pool to close in May.
      const adminDeadline = prediction_deadline ? new Date(prediction_deadline) : null
      const adminDeadlineIsUsable =
        adminDeadline !== null &&
        !Number.isNaN(adminDeadline.getTime()) &&
        adminDeadline.getTime() > Date.now()

      resolvedTableLockAt = adminDeadlineIsUsable
        ? adminDeadline.toISOString()
        : (nextMw.first_kickoff_at as string)
    }
  }

  // 1. Create pool
  const { data: newPool, error: poolError } = await adminClient
    .from('pools')
    .insert({
      pool_name: pool_name.trim(),
      description: description?.trim() || null,
      tournament_id: resolvedTournamentId,
      league_season_id: league_season_id ?? null,
      // Both league columns are resolved above, and NULL for everything else —
      // set here rather than as column defaults, because a default would stamp a
      // league concept onto all 623 bracket pools.
      //
      // Both are immutable once written (migrations 064 and 077): mixed depths
      // make weekly scores incomparable and break Showdown, and a changed mode
      // strands every prediction already made.
      league_depth: resolvedDepth,
      league_mode: resolvedLeagueMode,
      league_table_profile: resolvedProfile,
      league_table_lock_at: resolvedTableLockAt,
      // ⬅ 143. Immutable from here (trg_league_mode_immutable), because it is
      // the matchweek members were told the pool begins.
      league_start_matchweek: resolvedStartMatchweek,
      // ⬅ 238. A new Showdown pool has chips from its first duel. ⚠ `league_chips_set_at` stays null: nobody
      // turned them on, so nobody is told the rules changed.
      league_chips_from: resolvedLeagueMode === 'showdown' ? resolvedStartMatchweek : null,
      admin_user_id: userData.user_id,
      prediction_deadline: resolvedDeadline,
      prediction_mode: resolvedMode,
      status: 'open',
      // ⚠ PRIVATE WHEN THE CALLER DOES NOT SAY. Both wizards send this
      // explicitly, so this only decides what an omitted field means — and the
      // wrong answer there is the one that publishes a pool to Discover because
      // a request left a key out. Defaults belong on the safe side of a
      // visibility decision.
      is_private: is_private ?? true,
      max_participants: max_participants > 0 ? max_participants : null,
      // ⚠ A LEAGUE POOL IS ALWAYS ONE ENTRY PER MEMBER, whatever the client
      // sends. Both Settings screens stop it being raised later; this stops it
      // arriving that way in the first place, because a route is the only door
      // a future client cannot go around.
      //
      // A second entry is unreachable by construction: the table picker and
      // `/table-prediction` both resolve to the member's FIRST entry, so entry 2
      // could never be filled and would score 0 all season. Showdown is worse —
      // its draw is per entry, so a member would be drawn against people twice
      // with one side unplayable.
      max_entries_per_user: league_season_id
        ? 1
        : Math.max(1, Math.min(10, max_entries_per_user || 1)),
      // Set once, here, by the server — 154's trigger refuses it from a client and
      // refuses any later change.
      crew_id: crew_id ?? null,
    })
    .select()
    .single()

  if (poolError) {
    if (poolError.code === '23505') {
      return NextResponse.json({ error: 'Please try again.' }, { status: 409 })
    }
    return NextResponse.json({ error: poolError.message }, { status: 500 })
  }

  // 2. Add creator as admin member
  const { data: memberData, error: memberError } = await adminClient
    .from('pool_members')
    .insert({
      pool_id: newPool.pool_id,
      user_id: userData.user_id,
      role: 'admin',
    })
    .select('member_id')
    .single()

  if (memberError) {
    return NextResponse.json({ error: 'Pool created but could not add you as admin: ' + memberError.message }, { status: 500 })
  }

  // 3. Fetch username for entry name
  const { data: userProfile } = await adminClient
    .from('users')
    .select('username')
    .eq('user_id', userData.user_id)
    .single()

  // 4. Auto-create first entry for the creator
  const { error: entryError } = await adminClient
    .from('pool_entries')
    .insert({
      member_id: memberData.member_id,
      entry_name: userProfile?.username || 'Entry 1',
      entry_number: 1,
    })

  if (entryError) {
    console.error('Failed to create first entry:', entryError.message)
  }

  // 4b. Crews: hold a saved spot for each chosen member. The notice and the one
  // reminder are sent separately (Crews step 7). A failure here is reported, not
  // hidden: the pool exists, but nobody was promised a spot.
  let seatsHeld = 0
  if (crew_id) {
    const held = await holdSeats(adminClient, { poolId: newPool.pool_id, crewId: crew_id, userIds: crewSeats })
    if (held.error) console.error('Failed to hold crew seats:', held.error)
    else seatsHeld = crewSeats.length
  }

  // 5. Update pool_settings with default scoring values (trigger auto-creates the row)
  const { error: settingsError } = await adminClient
    .from('pool_settings')
    .update(SCORING_DEFAULTS)
    .eq('pool_id', newPool.pool_id)

  if (settingsError) {
    console.error('Failed to save scoring settings:', settingsError.message)
  }

  // 6. Seed round states for the modes that have rounds.
  //
  // The seven-key World Cup list used to be a literal here (and again in the
  // branded-pool route). It now comes from the competition: a league pool gets
  // one round per matchweek, derived from its imported fixtures, because the
  // count varies by league — 38 for a 20-club division, 34 for 18, 46 for the
  // Championship.
  // `league_pickem` is deliberately NOT in this list. A league's rounds are
  // DERIVED from `league_matchweeks` (fixture_count, lock_at,
  // completed_fixture_count) rather than seeded into `pool_round_states`, which
  // A Showdown pool gets its fixture list the moment it exists. One entry means
  // no duels yet — the generator says so and writes nothing — but every later
  // join regenerates, so the list is always current rather than built once and
  // left to rot.
  if (resolvedLeagueMode === 'showdown') {
    const { regenerateDuelSchedule } = await import('@/lib/league/duels')
    const sched = await regenerateDuelSchedule(adminClient, newPool.pool_id)
    if (sched.error) console.error('[create pool] duel schedule failed:', sched.error)
  }

  // Last Man Standing opens its first round at whichever matchweek is currently
  // open, so a pool created in November starts playing in November rather than
  // carrying eleven weeks of history nobody was there for.
  //
  // ⚠ Nothing is wired into JOIN on purpose. A late joiner enters the NEXT
  // round, not the one in progress: everyone already in it has burned clubs on
  // it, and dropping somebody in with a full set of twenty would hand them an
  // advantage nobody else had. Rounds repeat, so the wait is bounded — which is
  // the same reasoning that made them repeat in the first place.
  if (resolvedLeagueMode === 'last_man_standing' && league_season_id) {
    // ⬅ 143. The admin's matchweek, already floored to the first open one, or
    // that open one when no choice was sent (an API caller; both wizards now
    // always send one). The lookup that used to live here has moved up into the
    // league branch so the round and the stored column cannot disagree — they
    // are the same number, and before 143 the stored one did not exist while
    // this one silently won.
    const startAt = resolvedStartMatchweek ?? firstOpenMatchweek
    if (startAt) {
      const { error: roundErr } = await adminClient.rpc('league_lms_open_round', {
        p_pool_id: newPool.pool_id,
        p_matchweek: startAt,
      })
      if (roundErr) console.error('[create pool] lms round failed:', roundErr.message)
    }
  }

  // is World-Cup-shaped. `seedPoolRoundStates` refuses a league outright.
  if (resolvedMode === 'progressive') {
    const seed = await seedPoolRoundStates(adminClient, {
      poolId: newPool.pool_id,
      tournamentId: newPool.tournament_id,
      predictionMode: prediction_mode,
      predictionDeadline: prediction_deadline,
    })

    if (seed.error) {
      console.error('Failed to create round states:', seed.error)
    }

    // Disable bracket pairing bonus — a pairing bonus needs a bracket, which
    // neither a progressive pool (it predicts fixtures, not the bracket) nor a
    // league (there is no bracket at all) has.
    await adminClient
      .from('pool_settings')
      .update({ bonus_correct_bracket_pairing: 0 })
      .eq('pool_id', newPool.pool_id)
  }

  return NextResponse.json({
    pool_id: newPool.pool_id,
    pool_code: newPool.pool_code,
    pool_name: newPool.pool_name,
    ...(crew_id ? { crew_id, seats_held: seatsHeld } : {}),
  })
}
