import { NextResponse } from 'next/server'
import { matchweekNumber } from '@/lib/competitionRounds'

import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { readLeaguePoolView, readLeaguePredictions, deriveRoundSubmissions } from '@/lib/league/read'
import { readEntryTotals, readPoolDuels, readWaitingMatchweeks } from '@/lib/league/duels'
import { getLeagueSeasonCached } from '@/lib/league/season'
import { leagueModeInfo, type LeagueMode } from '@/lib/leagueModeInfo'

// =============================================================
// /api/pools/:pool_id/league — ONE READ, TWO SURFACES
// =============================================================
// Decision 12, 2026-09-02. This is the contract the React Native league build
// is gated on, and it is not an optimisation with a nice-to-have second
// consumer — **without it there is no RN league build at all.**
//
// ## Why RN cannot simply do what it does everywhere else
//
// Mobile is direct-to-PostgREST: ~110 `.from()` table reads against 14 API
// routes, every one of which is a write or a notification. That works for the
// World Cup and **cannot** work for a league, because migration 050 closed four
// tables to clients on purpose — `league_match_scores`, `league_entry_totals`,
// `league_fixture_state`, `league_score_events`. RLS on, zero policies.
//
// The failure is the dangerous kind. RLS with no policy is not a 403: PostgREST
// returns `[]` with `error: null`, so the read "succeeds", the map is empty and
// the screen renders a confident zero. `denyAllTables.guard.test.ts` exists
// because that bug was found four times in one afternoon on 2026-08-30 — on the
// WEB, where the pattern is better understood than it would be in a new RN file.
//
// The web does not read those tables the way mobile would either: the pool page
// is a `force-dynamic` **server component** holding the service-role client,
// having already established the viewer is a member. RN has no server component
// and must never hold that key. So there is no port of the web screens — there
// is this, a server surface both call.
//
// ## What it returns, and what it deliberately does not
//
// The season half comes from `getLeagueSeasonCached` (see `lib/league/season.ts`)
// — one entry shared by every pool playing that season, invalidated by the
// fixture sync off its own `changed` array. Before this, `readLeaguePoolView`
// made three uncached reads per viewer per page load, 175 kB of fixtures among
// them, whichever tab was open.
//
// ⚠ IT DOES NOT CARRY THE LIVE HALF, AND THAT IS THE DESIGN. Score, status and
// minute reach an open page over the `pool:{id}:leaderboard` broadcast (migration
// 125), applied straight from the payload with no fetch. This route is what a
// screen needs to LOAD. A client that polls it for live scores has misunderstood
// it and will pay 175 kB a goal for the privilege.
//
// ⚠ NOR IS IT A REPLACEMENT FOR `/duel-live`. That returns ten fixtures and a
// points map for one matchweek; this returns a season. They are different
// budgets for different jobs.
//
// ## Auth
//
// Membership is proven with the CALLER's client, then the admin client does the
// engine-table reads — the same order `/duel-live` and `/live` use. Never the
// reverse, and never the admin client for the membership test itself.
// =============================================================

export const dynamic = 'force-dynamic'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ pool_id: string }> },
) {
  const { pool_id } = await params

  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  const { data: membership } = await supabase
    .from('pool_members')
    .select('member_id')
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .maybeSingle()
  if (!membership) {
    return NextResponse.json({ error: 'Not a member of this pool' }, { status: 403 })
  }

  const admin = createAdminClient()

  const { data: pool } = await admin
    .from('pools')
    .select('pool_id, pool_name, league_season_id, tournament_id, league_mode, league_depth, league_table_lock_at, league_start_matchweek, league_chips_from')
    .eq('pool_id', pool_id)
    .maybeSingle()
  if (!pool?.league_season_id) {
    return NextResponse.json({ error: 'Not a league pool' }, { status: 404 })
  }

  // ⚠ THE CACHED SEASON IS PASSED IN, not fetched inside `readLeaguePoolView`.
  // That helper is imported by client components, so it cannot import
  // `next/cache` itself — the caching decision belongs to server callers, which
  // is what this is. Omit `season` and it silently falls back to three uncached
  // reads per request, which is the thing this whole contract exists to stop.
  let season
  try {
    season = await getLeagueSeasonCached(pool.league_season_id)
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 })
  }

  const { view, error: viewErr } = await readLeaguePoolView(supabase, {
    poolId: pool_id,
    seasonId: pool.league_season_id,
    tournamentId: pool.tournament_id as string,
    season,
    // ⬅ 143. The pool does not owe a decision in a week it has not started.
    startMatchweek: pool.league_start_matchweek as number | null,
  })
  // ⚠ Surfaced, never swallowed. Every number below is derived from this, so a
  // failed read that returned 200 would render an empty season as a real one —
  // the discarded-PostgREST-error pattern this codebase has paid for repeatedly.
  if (viewErr || !view) {
    return NextResponse.json({ error: viewErr ?? 'league view unavailable' }, { status: 502 })
  }

  // The viewer's own entries in this pool. Scoped to the caller — this is the
  // half that is NOT shared and must never be cached.
  const { data: entries } = await admin
    .from('pool_entries')
    .select('entry_id, entry_name, member_id')
    .eq('member_id', membership.member_id)
    .is('retired_at', null)
  const entryIds = (entries ?? []).map((e) => e.entry_id as string)

  // ⚠ ADMIN, AND REQUIRED. `league_entry_totals` is one of migration 050's four
  // deny-all tables; a user-scoped read returns zero rows and no error, which is
  // exactly how a duel card once showed 0–0 for a matchweek everybody scored in.
  const { totals, error: totalsErr } = await readEntryTotals(admin, pool_id)
  if (totalsErr) {
    return NextResponse.json({ error: `entry totals: ${totalsErr}` }, { status: 502 })
  }

  // The viewer's picks per entry, and whether each matchweek counts as submitted
  // — derived from the picks rather than from a flag, which is what the league
  // already does and what *Submitting an entry is a step that shouldn't exist*
  // is generalising to the other two modes.
  //
  // ⚠ BOTH KINDS OF PICK. `readLeaguePredictions` returns scorelines and
  // Results-depth `outcomes` SEPARATELY on purpose — a Results pick has no
  // scoreline, and folding it into `ExistingPrediction` would mean punching a
  // nullable hole in a type the World Cup shares. `deriveRoundSubmissions` has
  // to see both or a Results pool reads as 0-of-10 picked for ever.
  //
  // One round trip per entry, and almost always exactly one: a member has a
  // single entry in every league pool the product can currently create.
  const picks: Array<{
    entry_id: string
    predictions: Awaited<ReturnType<typeof readLeaguePredictions>>['predictions']
    outcomes: Record<string, 'home' | 'draw' | 'away'>
    submissions: ReturnType<typeof deriveRoundSubmissions>
  }> = []
  for (const entryId of entryIds) {
    const { predictions, outcomes, error: predErr } = await readLeaguePredictions(admin, entryId)
    if (predErr) {
      return NextResponse.json({ error: `league predictions: ${predErr}` }, { status: 502 })
    }
    picks.push({
      entry_id: entryId,
      predictions,
      // A Map does not survive JSON. Sent as an object, which is also the shape
      // the client rebuilds a Map from.
      outcomes: Object.fromEntries(outcomes),
      submissions: deriveRoundSubmissions(entryId, view.matches, predictions, outcomes),
    })
  }

  /**
   * What a fixture pays, READ from the same columns the engine COALESCEs
   * against so this can never describe scoring nobody is using.
   *
   * ⚠⚠ AT RESULTS DEPTH A CORRECT TAP IS CHARGED AT `group_exact_score` — the
   * pool's TOP price — not at `group_correct_result`. Migration 066: *"getting
   * the outcome right is the most that can be achieved, so the top price is the
   * semantically right one to charge it at."* The World Cup scoring screen
   * showed that same number under "Exact Score" and then "Correct Result — 50"
   * beneath it, so a member who called Arsenal to win read that their pick was
   * worth 50. It is worth 100. Shipping the raw three and letting ONE place
   * decide what they mean is how that stays fixed.
   *
   * Defaults mirror 066 exactly: 100 / 75 / 50.
   */
  const { data: settings } = await admin
    .from('pool_settings')
    .select('group_exact_score, group_correct_difference, group_correct_result')
    .eq('pool_id', pool_id)
    .maybeSingle()

  /**
   * SHOWDOWN — the duel rows, and the names on them.
   *
   * ⚠⚠ `supabase`, THE VIEWER'S CLIENT. NEVER `admin`.
   *
   * This is the one read in this route where the client choice is a security
   * boundary rather than a workaround. Migration 116 seals the draw in RLS:
   * `league_duels` is readable only where `league_duel_is_revealed()` says that
   * matchweek has opened. A user-scoped read therefore returns exactly the
   * duels this member is allowed to see, and the seal enforces itself with no
   * filtering here at all.
   *
   * Swapping in the admin client — the reflex everywhere else in this file,
   * because migration 050's four engine tables are deny-all — would bypass the
   * gate completely and ship every member their whole season's opponents in one
   * JSON payload. The seal would still LOOK like it was holding: the web page
   * would be unchanged, the RLS policy would still be there, and only the phone
   * would quietly know the future. That is the same shape as the LMS
   * admin-client warning, and it is why this comment is longer than the code.
   *
   * Names come second and are scoped to entries that actually appear in those
   * revealed rows, so a sealed opponent's name cannot arrive early either.
   */
  type DuelPayload = {
    duels: Awaited<ReturnType<typeof readPoolDuels>>['duels']
    /** entry_id → display name, for both sides of every revealed duel. */
    names: Record<string, string>
    /** Your points and the room's median, per matchweek (migration 124). */
    series: Array<{ matchweek_number: number; your_points: number; median_points: number }>
  }
  let showdown: DuelPayload | null = null
  let waitingMatchweekNumbers: number[] = []
  if (pool.league_mode === 'showdown') {
    const { duels, error: duelErr } = await readPoolDuels(supabase, pool_id)
    if (duelErr) {
      return NextResponse.json({ error: `duels: ${duelErr}` }, { status: 502 })
    }
    waitingMatchweekNumbers = await readWaitingMatchweeks(admin, { seasonId: pool.league_season_id, duels, view })

    const seen = new Set<string>()
    for (const d of duels) {
      seen.add(d.entry_a)
      if (d.entry_b) seen.add(d.entry_b)
    }

    const names: Record<string, string> = {}
    if (seen.size > 0) {
      // The join shape `lib/league/poolCards.ts` already uses for exactly this.
      const { data: roster, error: nameErr } = await admin
        .from('pool_entries')
        .select('entry_id, entry_name, pool_members!inner(users!inner(username, full_name))')
        .in('entry_id', [...seen])
      // Logged, not swallowed: names failing is a card full of "Unknown", which
      // is survivable — a 502 for the whole pool is not.
      if (nameErr) console.error('[league] duel names failed:', nameErr.message)
      type RosterRow = {
        entry_id: string
        entry_name: string | null
        pool_members: { users: { username: string | null; full_name: string | null } } | null
      }
      for (const r of (roster ?? []) as unknown as RosterRow[]) {
        names[r.entry_id] =
          r.entry_name || r.pool_members?.users?.username || r.pool_members?.users?.full_name || 'Entry'
      }
    }

    /**
     * Your points and the room's MEDIAN, per matchweek — migration 124.
     *
     * ⚠ AGGREGATED IN SQL, and it has to be. The raw `league_match_scores` is
     * ~3,800 rows for a ten-member season, well over PostgREST's 1,000-row cap,
     * to produce 38. Reading it here would truncate silently and draw a season
     * that stops in February.
     *
     * ⚠ SECURITY DEFINER, because that table is deny-all (050). It takes the
     * entry id as a PARAMETER and does not check who is asking, so the caller
     * must pass the VIEWER'S OWN entry — passing somebody else's would hand
     * over a member's week-by-week record. That is why `entryIds[0]` is used
     * and never an id from the request.
     */
    let series: Array<{
      matchweek_number: number
      your_points: number
      median_points: number
    }> = []
    if (entryIds[0]) {
      const { data: rows, error: seriesErr } = await supabase.rpc('league_matchweek_series', {
        p_pool_id: pool_id,
        p_entry_id: entryIds[0],
      })
      // Logged, never swallowed: an empty chart and a failed read look
      // identical on screen, and one of them is a bug.
      if (seriesErr) console.error('[league] matchweek series failed:', seriesErr.message)
      else series = (rows ?? []) as typeof series
    }

    showdown = { duels, names, series }
  }

  return NextResponse.json({
    pool: {
      pool_id: pool.pool_id,
      pool_name: pool.pool_name,
      // ⚠ An ADDRESS, not decoration: the app listens for live fixture state
      // on `season:{league_season_id}:fixtures` (migration 203), and this is
      // the only payload the duel screens hold that names the season.
      league_season_id: pool.league_season_id,
      league_mode: pool.league_mode,
      prices: {
        exact: settings?.group_exact_score ?? 100,
        goalDifference: settings?.group_correct_difference ?? 75,
        result: settings?.group_correct_result ?? 50,
      },
      // ⚠ `?? null`, and the polarity matters. A pool created before migration
      // 077 has NULL depth, the engine reads NULL as Scores (066, deliberately),
      // and three copy sites once read it as Results — telling members they were
      // playing one game while being scored at another. Ship the raw value; let
      // one place decide what it means.
      league_depth: pool.league_depth ?? null,
      league_table_lock_at: pool.league_table_lock_at ?? null,
      // Null in a pool without chips, so the app does not ask for the chips of a pool that has none.
      league_chips_from: pool.league_chips_from ?? null,
      /**
       * What this mode asks of a player, in the product's own words.
       *
       * ⚠⚠ SENT, NOT MIRRORED. The obvious alternative was a copy of
       * `leagueModeInfo` under `mobile/`, and it would have been the fifth
       * place this prose lives — `LeagueScoringRulesTab`, `LeagueHowToPlayTab`,
       * `DuelsTab` and this file already say the same things, and
       * `leagueModeCopy.guard.test.ts` exists to stop them drifting. A copy the
       * guard cannot see is the one that goes stale, and it would go stale
       * SILENTLY: nothing fails when a phone describes last month's rules.
       *
       * Shipping the resolved copy means one owner, one guard, and a phone that
       * cannot be out of date with the web by construction.
       */
      modeInfo: pool.league_mode
        ? leagueModeInfo(pool.league_mode as LeagueMode, pool.league_depth ?? null, pool.league_chips_from != null)
        : null,
    },
    season: {
      teams: view.teams,
      matches: view.matches,
      /**
       * When each matchweek CLOSES for picks, and when its football starts.
       *
       * ⚠ SHIPPED NARROW, ON PURPOSE. `view.roundStates` carries a `state`
       * string too, and sending it would invite the client to read it — but in
       * this vocabulary `'locked'` means BOTH *"its deadline passed"* and
       * *"its turn has not come"* (read.ts:508). A screen reading the string
       * would call matchweek 30 revealed in August. The reveal question is a
       * CLOCK question, which is exactly how `computeReveal` answers it, so
       * only the clock crosses the wire.
       *
       * ⚠ `lock_at` is NOT the first kickoff. Migration 101 closes picks an
       * HOUR before the first game. Deriving one from the other is a live bug
       * on the web today (`LeagueScoringRulesTab` still says picks close "at
       * the moment the first match starts"), so both are sent rather than
       * computed.
       */
      matchweeks: view.roundStates.map((r) => ({
        number: matchweekNumber(r.round_key),
        lock_at: r.deadline,
        first_kickoff_at: r.opened_at,
      })).filter((m): m is { number: number; lock_at: string | null; first_kickoff_at: string | null } =>
        m.number !== null,
      ),
      matchweekCount: view.matchweekCount,
      openMatchweekNumber: view.openMatchweekNumber,
      inPlayMatchweekNumber: view.inPlayMatchweekNumber,
      /**
       * Showdown only: matchweeks that were played and have not settled, because a match was postponed. The one in
       * play is among them once only postponed matches are left.
       *
       * ⚠ BESIDE `inPlayMatchweekNumber`, NOT INSTEAD OF IT. App versions from before this field would take a null
       * there for a duel nobody has played yet, and show the old one as still to come.
       */
      waitingMatchweekNumbers,
      sealedMatchweekNumber: view.sealedMatchweekNumber,
      sealedOpensAfterMatchweek: view.sealedOpensAfterMatchweek,
      /**
       * WHEN the sealed duel opens — the countdown target on the sealed card.
       *
       * ⚠ Read from `league_duel_reveals_at` via `league_first_sealed_matchweek`
       * (127), never recomputed. Migration 127 exists because `read.ts` mirrored
       * the reveal rule in TypeScript and the mirror still implemented 119
       * (*open when the previous week settles*) after 123 replaced it with a
       * 48-hour hold — so the card skipped a week and counted down to the wrong
       * one, accurately. The web already reads this; sending it means the phone
       * cannot start a second mirror.
       */
      sealedOpensAtLatest: view.sealedOpensAtLatest,
    },
    /**
     * Showdown only; `null` for every other mode, which is the signal to render
     * no duel surface at all rather than an empty one.
     *
     * ⚠ `duels` HAS ALREADY BEEN THROUGH THE SEAL. It holds the revealed rows
     * and nothing else, because it was read with the viewer's client and
     * migration 116's policy did the filtering. A matchweek missing from here is
     * missing on purpose — pair it with `season.sealedMatchweekNumber` and the
     * countdown, never with "no fixture this week".
     */
    showdown,
    you: {
      entries: (entries ?? []).map((e) => {
        const mine = picks.find((p) => p.entry_id === e.entry_id)
        return {
          entry_id: e.entry_id,
          entry_name: e.entry_name,
          // The STORED totals, never recomputed here. One owner per number —
          // the engine wrote them, this hands them over unchanged.
          totals: totals.get(e.entry_id as string) ?? null,
          predictions: mine?.predictions ?? [],
          outcomes: mine?.outcomes ?? {},
          submissions: mine?.submissions ?? [],
        }
      }),
    },
  })
}
