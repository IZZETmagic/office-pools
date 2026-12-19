// =============================================================
// LEAGUE READ ADAPTERS — league_* rows shaped for the existing UI
// =============================================================
// Ryan's architecture decision (2026-08-15): *"the front end designs will stay
// as much as it is today as possible except it will point to the new data."*
// This is the pointing. Nothing here is a new screen — it turns league rows
// into the four shapes `ProgressivePredictionsFlow` already consumes:
//
//     league_clubs       -> Team[]
//     league_fixtures    -> Match[]
//     league_matchweeks  -> PoolRoundState[]
//     league_predictions -> Prediction[]
//
// The flow itself needs no change. It already resolves rounds through
// `lib/competitionRounds` and already has a matchweek branch that builds
// fixtures directly from teams without bracket resolution.
//
// ⚠ THE LOAD-BEARING CONSTRAINT of the vertical slice (see
// drafts/2026-08-22_league_vertical_slice.md §2): nothing on the league path may
// write `pool_entries.has_submitted_predictions` or `.point_adjustment`. Those
// two columns are the only doors left by which a league entry can enter the
// World Cup scoring selectors — everything else is contained structurally
// because league picks live in `league_predictions`, not `predictions`.
// Submission state is read from `league_predictions` instead, below.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { readLeagueSeasonUncached } from './seasonRead'
import type { Prediction } from '@/lib/tournament'
import type { MatchData, TeamData, ExistingPrediction } from '@/app/pools/[pool_id]/types'
import type { PoolRoundState, EntryRoundSubmission } from '@/app/pools/[pool_id]/types'
import { matchweekKey } from '@/lib/competitionRounds'
import { shortClubName } from './clubName'

/** Everything the prediction flow needs for one league pool. */
export type LeaguePoolView = {
  teams: TeamData[]
  matches: MatchData[]
  roundStates: PoolRoundState[]
  matchweekCount: number
  /**
   * The matchweek open for picks. Null once the season is over.
   *
   * Returned as a number so callers stop parsing it back out of `mw_N` in
   * `roundStates`; the pool page did that for Showdown and LMS.
   */
  openMatchweekNumber: number | null
  /** The matchweek being played right now. Null between rounds. */
  inPlayMatchweekNumber: number | null
  /**
   * The first matchweek whose Showdown duel is still SEALED, in lock order.
   *
   * Its duel rows are not in the payload at all — RLS withholds them — so the
   * sealed card needs the number from somewhere, and this is it. Null when
   * everything left is already open.
   */
  sealedMatchweekNumber: number | null
  /**
   * The matchweek that has to FINISH before that one opens (migration 119).
   *
   * ⚠ Not a timestamp. It used to be the instant the open matchweek locked,
   * back when a duel opened for picks; since 119 a duel opens when the previous
   * matchweek SETTLES, and there is no clock for that — it happens when the
   * last game is played and scored. So the card says "when matchweek 2
   * finishes", which is both true and the thing the member is watching anyway.
   */
  sealedOpensAfterMatchweek: number | null
  /**
   * WHEN that duel opens. An exact instant, and a real countdown target.
   *
   * ⚠ IT USED TO BE AN UPPER BOUND AND IT IS NOT ANY MORE. Under 119 the
   * rule's main arm was "when the previous matchweek is decided", which has no
   * timestamp — nobody knows when the last game will be played and scored — so
   * this could only ever be `lock_at - 24h` and the card had to hedge with "at
   * the latest". Migration **123** added a 48-hour hold from settlement, so
   * once the previous matchweek HAS settled the instant is exactly known, and
   * the anticipation window is a thing a member can watch tick down.
   *
   * ⚠ READ FROM `league_duel_reveals_at`, NEVER RECOMPUTED HERE. This field
   * was a hand-rolled `lock_at - 24h` until 123, which meant the reveal rule
   * lived in two places — and 103 records what that costs: `league_open_
   * matchweek` came to exist FOUR times and the copies drifted.
   */
  sealedOpensAtLatest: string | null
}

type ClubRow = {
  club_id: string
  name: string
  short_name: string
  abbreviation: string
  crest_url: string | null
}

type FixtureRow = {
  fixture_id: string
  matchweek_id: string
  fixture_number: number
  home_club_id: string
  away_club_id: string
  kickoff_at: string
  venue: string | null
  status: string
  // Why these two are read at all: `getMatchStatusBadge` keys on them, and a
  // postponed fixture without them renders its original kickoff time as though
  // the game were still on. See `seasonRead.ts` for the full note.
  status_detail: string | null
  original_kickoff_at: string | null
  home_goals: number | null
  away_goals: number | null
  is_completed: boolean
  // The live clock, written by the per-minute sync (migration 050 defines all
  // three on league_fixtures; 105's RPC keeps them current). `live_added` is the
  // stoppage on top of the minute — a game in 90+8 is live, not finished.
  live_minute: number | null
  live_period: string | null
  live_added: number | null
  // When that minute began, as the sync saw it (216). Null when not live.
  live_clock_at: string | null
}

/**
 * Everything about a season that is identical for every viewer — the cacheable
 * half. Declared HERE, not in `season.ts`, so the dependency runs one way:
 * season.ts (server-only) imports from read.ts (shared), never the reverse.
 */
export type LeagueSeasonView = {
  clubs: unknown[]
  matchweeks: MatchweekRow[]
  fixtures: unknown[]
}

export type MatchweekRow = {
  matchweek_id: string
  matchweek_number: number
  fixture_count: number
  completed_fixture_count: number
  lock_at: string | null
  first_kickoff_at: string | null
  /**
   * When this matchweek was fully played AND fully scored (084's settle stamp).
   *
   * Needed because migration 119 opens a Showdown duel when the matchweek
   * BEFORE it carries this — never on `completed_fixture_count >= fixture_count`,
   * which a postponed fixture leaves false for the rest of the season (094).
   */
  ranks_snapshot_at: string | null
}

/**
 * A club rendered as a `Team`.
 *
 * `country_name` carries the club's name and `country_code` its abbreviation —
 * the World Cup names for those fields are wrong for a club, but the UI reads
 * them positionally and renaming the shared type is a 27-module change the
 * slice deliberately defers. `flag_url` carries the crest, which is what the
 * component actually renders.
 *
 * `group_letter` is empty and `fifa_ranking_points` is 0: a league club has
 * neither, and the matchweek branch of the flow already omits the "Group X"
 * caption when the letter is blank rather than printing "Group null".
 */
function clubToTeam(c: ClubRow): TeamData {
  return {
    team_id: c.club_id,
    country_name: c.name,
    country_code: c.abbreviation,
    group_letter: '',
    fifa_ranking_points: 0,
    flag_url: c.crest_url,
    // ⚠ CARRIED, NOT SUBSTITUTED. `country_name` keeps the full name, because
    // a surface with room for it should show it — the phone's match header
    // gives a name two lines at 16px and "Manchester City" belongs there.
    // This is the SAME `shortClubName` the web renders through, so the two
    // clients cannot drift into two different ideas of what Forest is called;
    // a hand-kept copy under `mobile/` is exactly what this route's header
    // says the shaping exists to avoid.
    short_name: shortClubName(c.name),
  }
}

/**
 * A fixture rendered as a `Match`.
 *
 * `stage` is `'regular_season'` and the matchweek lives in `round_number`.
 * That is the contract `lib/competitionRounds.matchInRound` was built to:
 * `stage === 'regular_season' && round_number === selector.roundNumber`.
 * Putting the matchweek key in `stage` instead — which this adapter first did —
 * makes `matchesInRound` return zero for every round, silently, because the
 * predicate simply never matches.
 *
 * `matches_stage_check` no longer admits `'regular_season'`, and that is fine:
 * this value never reaches the database. It exists only in the object handed to
 * the prediction flow, which reads it through `matchInRound`. Nothing on the
 * league path writes a `matches` row.
 *
 * No placeholders, no PSO, no winner: a league fixture has real clubs from the
 * day the season is published, and a regular-season match cannot go to
 * penalties.
 */
function fixtureToMatch(
  f: FixtureRow,
  matchweekNumber: number,
  tournamentId: string,
  clubById: Map<string, TeamData>,
): MatchData {
  // ⚠ THIS PICKS FIELDS EXPLICITLY, SO ADDING ONE TO `TeamData` IS NOT ENOUGH.
  // A field left out here is not a type error and not a runtime error — the
  // client simply receives `undefined` and renders its fallback forever, which
  // is the same positional-mapping failure the route header warns about. When
  // you add to `clubToTeam`, add here too.
  const asEmbedded = (id: string) => {
    const c = clubById.get(id)
    return c
      ? {
          country_name: c.country_name,
          country_code: c.country_code,
          flag_url: c.flag_url,
          short_name: c.short_name ?? null,
        }
      : null
  }
  return {
    match_id: f.fixture_id,
    tournament_id: tournamentId,
    match_number: f.fixture_number,
    stage: 'regular_season',
    group_letter: null,
    round_number: matchweekNumber,
    match_date: f.kickoff_at,
    venue: f.venue,
    status: f.status,
    home_team_id: f.home_club_id,
    away_team_id: f.away_club_id,
    home_team_placeholder: null,
    away_team_placeholder: null,
    // Real results, so the same rows serve the fixture list and the results
    // view. No PSO and no winner column: a regular-season fixture has neither.
    home_score_ft: f.home_goals,
    away_score_ft: f.away_goals,
    home_score_pso: null,
    away_score_pso: null,
    winner_team_id: null,
    is_completed: f.is_completed,
    completed_at: null,
    // ⚠ These were hard-coded `null` until 2026-09-02, which meant a POSTPONED
    // league fixture rendered a kickoff time on both surfaces as though the
    // game were still on. `getMatchStatusBadge` reads exactly these two fields
    // and the columns have existed on `league_fixtures` since migration 050 —
    // they were simply never carried across the adapter.
    status_detail: f.status_detail,
    original_match_date: f.original_kickoff_at,
    live_minute: f.live_minute,
    live_period: f.live_period,
    live_added: f.live_added,
    // 216. Carried so a client can count the seconds from the minute's real
    // start instead of from when its own screen opened.
    live_clock_at: f.live_clock_at,
    home_team: asEmbedded(f.home_club_id),
    away_team: asEmbedded(f.away_club_id),
  }
}

const isMatchweekDone = (mw: MatchweekRow) =>
  mw.fixture_count === 0 || mw.completed_fixture_count >= mw.fixture_count

const isMatchweekLocked = (mw: MatchweekRow, now: number) =>
  mw.lock_at !== null && Date.parse(mw.lock_at) <= now

/**
 * The season in the order the rhythm rules read it: by when each one locks.
 *
 * A matchweek with no fixtures has no lock; it must not outrank a real one that
 * is about to close. Number is the tiebreak, so the answer is deterministic
 * when two lock at the same instant.
 */
const byLockTime = (a: MatchweekRow, b: MatchweekRow) => {
  const la = a.lock_at === null ? Number.POSITIVE_INFINITY : Date.parse(a.lock_at)
  const lb = b.lock_at === null ? Number.POSITIVE_INFINITY : Date.parse(b.lock_at)
  return la !== lb ? la - lb : a.matchweek_number - b.matchweek_number
}

/**
 * Which single matchweek is open for picks right now.
 *
 * Decision 16: **strictly one matchweek open at a time**, and matchweek N opens
 * the moment N−1 locks. Both fall out of one rule — the open matchweek is the
 * EARLIEST one that is neither locked nor finished. Nothing schedules that and
 * nothing stores it: the instant N−1's `lock_at` passes, N becomes the earliest
 * unlocked matchweek and is open by definition. No cron, no admin button, no
 * state to drift.
 *
 * That is the point of the rule. Over 38 matchweeks and ten months, anything
 * needing a person to press a button is 38 chances for a pool to die in
 * December because its admin lost interest.
 *
 * ⚠ ORDERED BY LOCK TIME, NOT BY NUMBER — and this must stay in step with
 * `league_open_matchweek` (migration 101), which is the same rule in SQL.
 *
 * Ordering by `matchweek_number` assumes round N is played before round N+1.
 * Across three real Premier League seasons that is false: the minimum gap
 * between consecutive rounds' first kickoffs is −121 days, because a whole
 * round can be moved. 2024 round 29 had its earliest fixture on Wed 19 Feb and
 * the rest on Sat 15 Mar, so it locks before round 28. Ordering by number opens
 * a matchweek whose games are weeks away while a later-numbered one is being
 * played.
 *
 * Returns null once the season is over.
 */
export function openMatchweekId(
  rows: MatchweekRow[],
  now: number,
  /**
   * ⬅ 143. The pool's `league_start_matchweek`, when the caller has a pool.
   *
   * A FLOOR, not a filter on equality: a pool that starts at matchweek 5 has no
   * business in 4, but it has every business in 6 once 5 has been played. NULL
   * or omitted means no floor, which is what a season-level caller wants and
   * what every pool created before 143 has.
   *
   * ⚠ Compared on `matchweek_number`, which is the ONE place in this file that
   * is legitimately about the number rather than the lock time. The number is
   * what the admin chose in the wizard and what the pool tells its members; the
   * ORDER the weeks are considered in is still lock time, below, because a
   * whole round can be moved and round 29 can lock before round 28. Those are
   * two different questions and this is the only function that asks both.
   */
  startMatchweek?: number | null,
): string | null {
  const inOrder = [...rows].sort(byLockTime)
  for (const mw of inOrder) {
    if (isMatchweekDone(mw)) continue
    // A locked-but-unfinished matchweek is SKIPPED, not returned. Postponements
    // mean a matchweek can sit locked with fixtures still to play for weeks, and
    // that must not hold the whole season shut behind it.
    if (isMatchweekLocked(mw, now)) continue
    if (startMatchweek != null && mw.matchweek_number < startMatchweek) continue
    return mw.matchweek_id
  }
  return null
}

/**
 * Which matchweek is being PLAYED right now. The other half of the rhythm.
 *
 * `openMatchweekId` answers "what can I still pick", and for four days a week
 * that is also the answer to "where is the season up to". For the three days the
 * football is actually on, it is not — and those are the days a member looks.
 *
 * Ryan, 2026-08-29, on the pools list showing **Matchweek 3** while every club
 * was playing its second game: MW2 locked at its own first kickoff on the
 * Friday night, so from that moment MW3 was the earliest unlocked matchweek and
 * correctly open. The card put that number under the word "Matchweek" and told
 * four members the season was a week further along than it was.
 *
 * Walking the same lock-time order from the END gives the matchweek the season
 * has most recently reached:
 *
 *   not locked yet        -> keep walking back; it has not started
 *   locked and unfinished -> IN PLAY
 *   locked and finished   -> null; the round is over and nothing has replaced it
 *
 * Null between rounds is the point, not a gap. From Monday night to Friday
 * evening there is no football, and a caller that wants something to show then
 * should fall back to the open matchweek — which is the honest answer to "what
 * happens next".
 *
 * ⚠ THE LAST ONE TO LOCK, NOT THE HIGHEST-NUMBERED. Same reason
 * `openMatchweekId` orders by lock time: a whole round can be moved, so round N
 * is not always played before N+1.
 *
 * ⚠ Postponements cannot freeze this. A matchweek with one called-off fixture
 * stays unfinished for weeks, but the moment the next one locks it is no longer
 * the last to have locked, so it stops being in play. That is deliberately the
 * same boundary migration 094 settles a matchweek on — "the next matchweek has
 * locked" — reached from the other side. 094 phrases it by NUMBER because it is
 * asking a conservative question (has the competition moved on at all, may I
 * settle); this is asking which round the football is in, so it uses the
 * ordering the rest of this module uses.
 */
export function inPlayMatchweekId(rows: MatchweekRow[], now: number): string | null {
  const inOrder = [...rows].sort(byLockTime)
  for (let i = inOrder.length - 1; i >= 0; i--) {
    const mw = inOrder[i]
    if (!isMatchweekLocked(mw, now)) continue
    return isMatchweekDone(mw) ? null : mw.matchweek_id
  }
  return null
}

/**
 * A matchweek rendered as a `PoolRoundState`.
 *
 * DERIVED, never stored. A league pool holds zero `pool_round_states` rows by
 * design — the World-Cup-shaped table cannot express 38 matchweeks whose locks
 * are per-week facts of the fixture list. State comes from the matchweek's own
 * columns, which the L1 window trigger maintains:
 *
 *   fixture_count = 0                 -> 'completed'   (a terminal state, never
 *                                        'open': an empty matchweek has nothing
 *                                        to predict and must not invite picks)
 *   completed_fixture_count = count   -> 'completed'
 *   lock_at <= now                    -> 'locked'
 *   the earliest of whatever is left  -> 'open'
 *   everything after it               -> 'locked'
 *
 * ⚠ CHANGED — this used to open EVERY matchweek whose lock was in the future,
 * on the reasoning that "week 30 is predictable in August, which is the whole
 * difference from a bracket". That was deliberate and it is now overruled by
 * Ryan's decision 16: one at a time. The accepted cost, recorded rather than
 * re-argued: somebody away for a fortnight cannot work ahead and scores zero for
 * two weeks. Letting people pick ahead again is a DISPLAY rule, not a data one,
 * so nothing here closes that door.
 *
 * ⚠ `'locked'` now carries two meanings — "its deadline passed" and "its turn
 * has not come". That is not new vocabulary: the World Cup already seeds every
 * unopened bracket round `'locked'` (lib/poolRoundStates.ts). But it matters for
 * one caller. `computeReveal` treats a *progressive* round as revealable once
 * its state is locked/in_progress/completed — so if `league_pickem` is ever
 * added to that branch, every future matchweek would reveal everyone's picks on
 * day one. It is safe TODAY only because league pools fall through to the
 * pool-wide deadline gate. Whoever builds the weekly reveal must gate on the
 * deadline having actually passed, not on the state string.
 */
function matchweekToRoundState(
  mw: MatchweekRow,
  poolId: string,
  now: number,
  openId: string | null,
): PoolRoundState {
  const locked = isMatchweekLocked(mw, now)
  const empty = mw.fixture_count === 0
  const allDone = mw.fixture_count > 0 && mw.completed_fixture_count >= mw.fixture_count

  const state = empty || allDone ? 'completed' : mw.matchweek_id === openId ? 'open' : 'locked'

  return {
    // Synthetic id: these rows are DERIVED and have no database identity. The
    // matchweek id is stable and unique, which is all any consumer keys on.
    id: mw.matchweek_id,
    pool_id: poolId,
    round_key: matchweekKey(mw.matchweek_number) as PoolRoundState['round_key'],
    state: state as PoolRoundState['state'],
    deadline: mw.lock_at,
    opened_at: mw.first_kickoff_at,
    closed_at: locked ? mw.lock_at : null,
    completed_at: allDone || empty ? mw.lock_at : null,
    opened_by: null,
    created_at: mw.first_kickoff_at ?? new Date(now).toISOString(),
    updated_at: new Date(now).toISOString(),
  } as PoolRoundState
}

/**
 * Read everything the prediction flow needs for one league pool.
 *
 * Paged where the row count is unbounded by design. A season is 380 fixtures
 * today, comfortably under the 1,000-row PostgREST cap — but the cap is silent,
 * and a 24-club division is 552.
 */
export async function readLeaguePoolView(
  supabase: SupabaseClient,
  args: {
    poolId: string
    seasonId: string
    tournamentId: string
    now?: number
    /**
     * The shared, cached season — supplied by a SERVER caller via
     * `getLeagueSeasonCached`. Omitted, the three reads happen inline below.
     */
    season?: LeagueSeasonView
    /**
     * ⬅ 143. `pools.league_start_matchweek` — the week this pool plays from.
     *
     * ⚠ PASSED IN, NEVER READ HERE, for the same reason `season` is: this
     * module is imported by client components, and a pool read inside it would
     * be a second source for a fact the caller already holds on the pool row it
     * loaded to get here. Omitted means no floor.
     */
    startMatchweek?: number | null
  },
): Promise<{ view: LeaguePoolView | null; error: string | null }> {
  const now = args.now ?? Date.now()

  // ⚠ THE CACHING DECISION BELONGS TO THE CALLER, NOT TO THIS FILE.
  //
  // `args.season` is the shared, cached season when a SERVER caller has one —
  // `lib/league/season.ts` owns that, keyed per season so every pool playing it
  // shares one entry and one invalidation (Decision 12).
  //
  // ⚠ IT IS PASSED IN RATHER THAN IMPORTED, and that is not a style choice. This
  // module is imported by CLIENT components — `PoolDetail.tsx:816` dynamically
  // imports `readLeaguePredictions`, and `SurvivorTab` and `LeagueTableTab`
  // import from here too — so a static import of `next/cache` here puts
  // `revalidateTag` in the browser bundle and the build fails outright:
  //
  //     You're importing a component that needs "revalidateTag"
  //
  // Which it did, for about twenty minutes on 2026-09-02. `tsc` was clean
  // throughout; a module-boundary problem is a bundler concern, not a type one.
  // The dependency runs season.ts → read.ts and must never run back.
  //
  // Without a season the three reads happen here, as they always did — the path
  // scripts and any non-caching caller take.
  let clubs: unknown[]
  let fixtures: FixtureRow[]
  let matchweekRows: MatchweekRow[]

  if (args.season) {
    clubs = args.season.clubs
    fixtures = args.season.fixtures as unknown as FixtureRow[]
    matchweekRows = args.season.matchweeks
  } else {
    // ⚠ ONE COPY OF THE QUERY, in `seasonRead.ts`. It briefly lived here as well
    // as there — two copies of the same three reads, which is two things to keep
    // in step and exactly the duplication this codebase has a written bill for.
    // `seasonRead.ts` holds no `next/cache` import, so it is safe for this file
    // to reach; `season.ts`, which does, is not.
    try {
      const s = await readLeagueSeasonUncached(supabase, args.seasonId)
      clubs = s.clubs
      fixtures = s.fixtures as unknown as FixtureRow[]
      matchweekRows = s.matchweeks
    } catch (err) {
      return { view: null, error: (err as Error).message }
    }
  }
  const numberByMatchweekId = new Map(matchweekRows.map((m) => [m.matchweek_id, m.matchweek_number]))

  // A fixture whose matchweek we did not read cannot be placed in a round, and
  // silently dropping it would show a short matchweek with no explanation.
  const orphans = fixtures.filter((f) => !numberByMatchweekId.has(f.matchweek_id))
  if (orphans.length > 0) {
    return { view: null, error: `${orphans.length} fixture(s) reference a matchweek not in this season` }
  }

  const teams = ((clubs ?? []) as unknown as ClubRow[]).map(clubToTeam)
  const clubById = new Map(teams.map((t) => [t.team_id, t]))

  // Which matchweek is open — and which is being played — are facts about the
  // whole list, so both are resolved once here rather than re-derived for each
  // of the 38 rows below.
  // ⬅ 143. The pool's own floor. `inPlayMatchweekId` deliberately gets NO
  // floor: what is being PLAYED is a fact about the football, not about this
  // pool, and a pool starting at matchweek 5 still wants matchweek 4's scores
  // on its screens while they are coming in. Only what it can be asked to
  // DECIDE is floored.
  const openId = openMatchweekId(matchweekRows, now, args.startMatchweek)
  const inPlayId = inPlayMatchweekId(matchweekRows, now)

  /**
   * The first matchweek still SEALED, the instant it opens, and the matchweek
   * that has to settle first — ASKED, not worked out.
   *
   * ⚠ THIS USED TO BE A HAND-ROLLED MIRROR OF THE REVEAL RULE, and the mirror
   * drifted. It implemented migration 119 — *a duel opens the moment the
   * previous matchweek settles* — and stayed that way after 123 replaced it
   * with a 48-hour hold. So the instant matchweek 2 settled at 20:59, this
   * file declared matchweek 3 revealed at 20:59:01 and offered a countdown to
   * matchweek 4, while the database said matchweek 3 opens two days later and
   * RLS quite correctly withheld the row. The card named the wrong week and
   * then described THAT week accurately, which is why it looked plausible.
   *
   * Migration 123's header had already called this exact failure — "the front
   * end now READS this instead of recomputing it" — and it was only half true:
   * 123 wired up the countdown INSTANT and left the SELECTION mirrored here.
   *
   * One call, one row, one owner (127). It also replaces two round trips with
   * one, since the reveal instant comes back with the number.
   */
  type SealedRow = {
    matchweek_number: number
    reveals_at: string | null
    opens_after: number | null
  }
  let sealed: SealedRow | null = null
  {
    const { data, error } = await supabase
      .rpc('league_first_sealed_matchweek', { p_pool_id: args.poolId })
    // Swallowed to null rather than thrown, as the countdown was before: a
    // missing sealed card is quieter than failing the whole pool view. Logged,
    // because a silent null here is indistinguishable from "nothing is sealed".
    if (error) console.error('[league] first sealed matchweek failed:', error.message)
    else sealed = ((data ?? []) as SealedRow[])[0] ?? null
  }

  // `-infinity` means "always open" and is not a countdown target. The SQL
  // already excludes it; this is the belt to that braces, and it also drops the
  // `reveals_at IS NULL` case rather than rendering an empty clock.
  const sealedRevealsAt =
    typeof sealed?.reveals_at === 'string' && !sealed.reveals_at.startsWith('-infinity')
      ? sealed.reveals_at
      : null

  return {
    view: {
      teams,
      matches: fixtures.map((f) =>
        fixtureToMatch(f, numberByMatchweekId.get(f.matchweek_id)!, args.tournamentId, clubById),
      ),
      roundStates: matchweekRows.map((m) => matchweekToRoundState(m, args.poolId, now, openId)),
      matchweekCount: matchweekRows.length,
      openMatchweekNumber: openId === null ? null : numberByMatchweekId.get(openId) ?? null,
      inPlayMatchweekNumber: inPlayId === null ? null : numberByMatchweekId.get(inPlayId) ?? null,
      sealedMatchweekNumber: sealed?.matchweek_number ?? null,
      sealedOpensAfterMatchweek: sealed?.opens_after ?? null,
      sealedOpensAtLatest: sealedRevealsAt,
    },
    error: null,
  }
}

/**
 * One entry's saved picks, shaped as `Prediction[]`.
 *
 * No PSO and no winner: a regular-season fixture has neither, and the flow's
 * matchweek branch does not ask for them.
 */
export async function readLeaguePredictions(
  supabase: SupabaseClient,
  entryId: string,
): Promise<{
  predictions: ExistingPrediction[]
  /**
   * Results-depth picks, keyed by fixture id. Returned SEPARATELY rather than
   * folded into `predictions`, and that is a deliberate boundary: a Results pick
   * has no scoreline, so carrying it as an `ExistingPrediction` would mean
   * making `predicted_home_score` nullable on a type the World Cup shares — a
   * hole in the World Cup schema to serve a league feature, which is exactly
   * what Ryan's 2026-08-15 split forbids.
   *
   * The Results screen is a different control anyway (three-way segmented, not
   * two steppers), so it never needs to travel through `Prediction`.
   */
  outcomes: Map<string, 'home' | 'draw' | 'away'>
  error: string | null
}> {
  // ExistingPrediction, not Prediction: these are real stored rows, so
  // `prediction_id` is always present. The looser type would make the page cast.
  const out: ExistingPrediction[] = []
  const outcomes = new Map<string, 'home' | 'draw' | 'away'>()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('league_predictions')
      .select('prediction_id, fixture_id, predicted_home_score, predicted_away_score, predicted_outcome')
      .eq('entry_id', entryId)
      .range(from, from + 999)
    if (error) return { predictions: [], outcomes, error: `league_predictions: ${error.message}` }
    const page = (data ?? []) as unknown as Array<{
      prediction_id: string
      fixture_id: string
      // Nullable since migration 064: a Results pick carries an outcome instead.
      predicted_home_score: number | null
      predicted_away_score: number | null
      predicted_outcome: 'home' | 'draw' | 'away' | null
    }>
    for (const p of page) {
      // Exactly one shape per row — the database guarantees it (shape_ck).
      if (p.predicted_outcome !== null) {
        outcomes.set(p.fixture_id, p.predicted_outcome)
        continue
      }
      out.push({
        prediction_id: p.prediction_id,
        match_id: p.fixture_id,
        predicted_home_score: p.predicted_home_score as number,
        predicted_away_score: p.predicted_away_score as number,
        predicted_home_pso: null,
        predicted_away_pso: null,
        predicted_winner_team_id: null,
      })
    }
    if (page.length < 1000) break
  }
  return { predictions: out, outcomes, error: null }
}

/**
 * Per-matchweek submission state, derived from `league_predictions`.
 *
 * NOT from `entry_round_submissions`, and NOT from
 * `pool_entries.has_submitted_predictions` — see the constraint at the top of
 * this file. A matchweek counts as submitted when the entry has a pick for
 * every fixture in it, which is a fact about the picks rather than a flag that
 * can drift from them.
 */
export function deriveRoundSubmissions(
  entryId: string,
  matches: MatchData[],
  predictions: Prediction[],
  /**
   * Results-depth picks, keyed by fixture id (migration 064). Optional because
   * every Scores pool and every World Cup pool has none.
   *
   * ⚠ Without this a RESULTS pool would never show a matchweek as submitted:
   * its picks are all taps, so `predictions` is legitimately empty and the
   * count below would be 0 out of 10 forever. Derived from the picks, never
   * from a flag — which means it has to see BOTH kinds of pick.
   */
  outcomes?: Map<string, unknown>,
): EntryRoundSubmission[] {
  const predicted = new Set<string>(predictions.map((p) => p.match_id))
  if (outcomes) for (const id of outcomes.keys()) predicted.add(id)
  const byRound = new Map<string, { total: number; done: number }>()
  for (const m of matches) {
    // Group by the MATCHWEEK, not by `stage`. Every league fixture carries
    // stage='regular_season' — that is the round selector's contract — so
    // grouping on it collapses all 380 fixtures into a single bucket and no
    // matchweek is ever complete. A fixture with no matchweek is skipped rather
    // than filed under a wrong one.
    if (typeof m.round_number !== 'number') continue
    const key = matchweekKey(m.round_number)
    const cur = byRound.get(key) ?? { total: 0, done: 0 }
    cur.total++
    if (predicted.has(m.match_id)) cur.done++
    byRound.set(key, cur)
  }
  const out: EntryRoundSubmission[] = []
  for (const [roundKey, c] of byRound) {
    if (c.total > 0 && c.done >= c.total) {
      out.push({
        id: `${entryId}:${roundKey}`,
        entry_id: entryId,
        round_key: roundKey as EntryRoundSubmission['round_key'],
        has_submitted: true,
        submitted_at: null,
        auto_submitted: false,
        prediction_count: c.done,
        created_at: '',
        updated_at: '',
      } as EntryRoundSubmission)
    }
  }
  return out
}

/**
 * The real league table, as ingested from the feed (migration 075).
 *
 * Joined to `league_clubs` for the name and crest, and ordered by the FEED'S
 * rank — never re-sorted here. That rank already applies the competition's own
 * tiebreakers, including head-to-head, and re-deriving the order in the client
 * is exactly the mistake plan §0.3 exists to prevent.
 */
export async function readLeagueStandings(
  supabase: SupabaseClient,
  seasonId: string,
): Promise<{
  rows: Array<{
    club_id: string; club_name: string; crest_url: string | null
    rank: number; points: number; played: number; won: number; drawn: number; lost: number
    goals_for: number; goals_against: number; goals_diff: number
    form: string | null; description: string | null
    movement: 'up' | 'down' | 'same' | null
  }>
  fetchedAt: string | null
  error: string | null
}> {
  const { data, error } = await supabase
    .from('league_standings')
    .select('club_id, rank, points, played, won, drawn, lost, goals_for, goals_against, goals_diff, form, description, movement, fetched_at, league_clubs!inner(name, crest_url)')
    .eq('season_id', seasonId)
    .order('rank', { ascending: true })

  if (error) return { rows: [], fetchedAt: null, error: `league_standings: ${error.message}` }

  const raw = (data ?? []) as unknown as Array<Record<string, unknown> & {
    league_clubs: { name: string; crest_url: string | null } | null
  }>

  return {
    rows: raw.map((s) => ({
      club_id: s.club_id as string,
      club_name: s.league_clubs?.name ?? 'Unknown',
      crest_url: s.league_clubs?.crest_url ?? null,
      rank: s.rank as number,
      points: s.points as number,
      played: s.played as number,
      won: s.won as number,
      drawn: s.drawn as number,
      lost: s.lost as number,
      goals_for: s.goals_for as number,
      goals_against: s.goals_against as number,
      goals_diff: s.goals_diff as number,
      form: (s.form as string | null) ?? null,
      description: (s.description as string | null) ?? null,
      movement: (s.movement as 'up' | 'down' | 'same' | null) ?? null,
    })),
    fetchedAt: (raw[0]?.fetched_at as string | undefined) ?? null,
    error: null,
  }
}

// =============================================================
// THE WEEKLY REVEAL — plan §0.9
// =============================================================
// "See everyone's picks after lock" got strong feedback on the World Cup, where
// it fires ONCE, before match one. The league version fires thirty-eight times,
// which is the whole difference: in a tournament the reveal is an event, and in
// a league it is a rhythm.
//
// The gate itself lives in `lib/predictions/revealGate.ts` and is shared with
// the World Cup. These two functions supply the league's half of its inputs —
// which matchweeks have locked, and everybody's picks — because a league pool
// keeps neither in the tables the World Cup path reads: it has no
// `pool_round_states` rows (its round states are derived, not stored) and its
// picks are in `league_predictions`, not `predictions`.
// =============================================================

/**
 * Round states shaped for the reveal gate, plus the fixture → matchweek map the
 * gate needs to filter individual picks.
 *
 * `state` is deliberately left NULL. The gate's league branch reads only the
 * deadline, and handing it the derived state string would be handing it a word
 * that means "not yet open" for future matchweeks and "closed" for past ones —
 * see the branch's own comment.
 */
export async function readLeagueRevealContext(
  supabase: SupabaseClient,
  seasonId: string,
): Promise<{
  roundStates: Array<{ round_key: string; state: null; deadline: string | null }>
  stageById: Map<string, string>
  error: string | null
}> {
  const empty = { roundStates: [], stageById: new Map<string, string>(), error: null }

  const { data: mws, error: mwErr } = await supabase
    .from('league_matchweeks')
    .select('matchweek_id, matchweek_number, lock_at')
    .eq('season_id', seasonId)
    .order('matchweek_number')
  if (mwErr) return { ...empty, error: `league_matchweeks: ${mwErr.message}` }

  const rows = (mws ?? []) as Array<{ matchweek_id: string; matchweek_number: number; lock_at: string | null }>
  const keyByMatchweek = new Map(rows.map((m) => [m.matchweek_id, matchweekKey(m.matchweek_number)]))

  const stageById = new Map<string, string>()
  // Paged: 380 fixtures today, but a 24-club division is 552 and the PostgREST
  // cap is silent at 1,000.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('league_fixtures')
      .select('fixture_id, matchweek_id')
      .eq('season_id', seasonId)
      .range(from, from + 999)
    if (error) return { ...empty, error: `league_fixtures: ${error.message}` }
    const page = (data ?? []) as Array<{ fixture_id: string; matchweek_id: string }>
    for (const f of page) {
      const key = keyByMatchweek.get(f.matchweek_id)
      if (key) stageById.set(f.fixture_id, key)
    }
    if (page.length < 1000) break
  }

  return {
    roundStates: rows.map((m) => ({
      round_key: matchweekKey(m.matchweek_number),
      state: null,
      deadline: m.lock_at,
    })),
    stageById,
    error: null,
  }
}

/**
 * Everybody's league picks, in the shape the pool-wide surfaces already consume.
 *
 * Outcomes come back SEPARATELY, exactly as `readLeaguePredictions` does it for
 * a single entry: `PredictionData` requires non-null scores, and a Results pick
 * has none. Widening that type would put a nullable hole through four World Cup
 * call sites to describe a league concept — the thing phase 5 already declined
 * to do.
 *
 * ⚠ THE PREDICTIONS CARRY `entry_id` AND THE RETURN TYPE NOW SAYS SO. This read
 * is pool-WIDE — the entry is the whole reason it exists, and every caller has
 * to know whose pick it is looking at. `ExistingPrediction` is the World Cup's
 * per-entry select shape and has no such field, so the push below cast the
 * information away with `as ExistingPrediction` while setting it three lines
 * above. `outcomes` beside it had the field declared all along, which is what
 * made the omission look deliberate.
 *
 * It cost a broken build: `scripts/verify-pickem-reveal.ts` reads `entry_id`
 * off both halves the same way, was written after the last green deploy, and
 * only failed on Vercel — nothing local type-checks `scripts/` unless you ask
 * it to.
 *
 * ⚠ AN INTERSECTION, NOT A WIDENED `ExistingPrediction`. Adding an optional
 * `entry_id` to that type would let every World Cup call site read a field its
 * own select never asks for, and get `undefined` at runtime with no complaint.
 * The extra field belongs to THIS function's result, so it is declared here.
 */
export async function readAllLeaguePredictions(
  supabase: SupabaseClient,
  entryIds: string[],
  /**
   * Only these fixtures — one matchweek's, for `readMatchweekPicks`. Omitted,
   * it is the whole season, which is what `/bulk` and the per-entry route read.
   */
  fixtureIds?: string[],
): Promise<{
  predictions: Array<ExistingPrediction & { entry_id: string }>
  outcomes: Array<{ entry_id: string; match_id: string; outcome: 'home' | 'draw' | 'away' }>
  error: string | null
}> {
  const out: Array<ExistingPrediction & { entry_id: string }> = []
  const outcomes: Array<{ entry_id: string; match_id: string; outcome: 'home' | 'draw' | 'away' }> = []
  if (entryIds.length === 0) return { predictions: out, outcomes, error: null }
  if (fixtureIds && fixtureIds.length === 0) return { predictions: out, outcomes, error: null }

  for (let from = 0; ; from += 1000) {
    let query = supabase
      .from('league_predictions')
      .select('prediction_id, entry_id, fixture_id, predicted_home_score, predicted_away_score, predicted_outcome')
      .in('entry_id', entryIds)
    if (fixtureIds) query = query.in('fixture_id', fixtureIds)
    const { data, error } = await query
      .order('entry_id', { ascending: true })
      .order('fixture_id', { ascending: true })
      .range(from, from + 999)
    if (error) return { predictions: [], outcomes: [], error: `league_predictions: ${error.message}` }
    const page = (data ?? []) as unknown as Array<{
      prediction_id: string
      entry_id: string
      fixture_id: string
      predicted_home_score: number | null
      predicted_away_score: number | null
      predicted_outcome: 'home' | 'draw' | 'away' | null
    }>
    for (const p of page) {
      if (p.predicted_outcome !== null) {
        outcomes.push({ entry_id: p.entry_id, match_id: p.fixture_id, outcome: p.predicted_outcome })
        continue
      }
      out.push({
        prediction_id: p.prediction_id,
        entry_id: p.entry_id,
        match_id: p.fixture_id,
        predicted_home_score: p.predicted_home_score as number,
        predicted_away_score: p.predicted_away_score as number,
        predicted_home_pso: null,
        predicted_away_pso: null,
        predicted_winner_team_id: null,
        // ⚠ The cast stays for the World Cup half of the shape (the nullable
        // score columns above are asserted non-null), but `entry_id` is now
        // part of the declared type rather than something a cast hides.
      } as ExistingPrediction & { entry_id: string })
    }
    if (page.length < 1000) break
  }
  return { predictions: out, outcomes, error: null }
}

/**
 * The last N results per entry, for the leaderboard's form dots.
 *
 * ⚠ NOT the same read as `readRecentForm` in lib/scoring/readSource. That one
 * answers "this ONE entry's last five" for the pool-list and dashboard cards,
 * bounded per entry. This answers it for EVERY entry in a pool at once, which
 * is a different query shape — one round trip instead of one per member.
 *
 * ## Newest means KICKED OFF last, not numbered last
 *
 * Ordered by `kicked_off_at`, with `fixture_number` only as the tie-break.
 * `fixture_number` runs 1–380 through the season in FIXTURE-LIST order, and
 * that is not the order the games are played: measured 2026-12-08, 13 of the
 * Premier League's 38 matchweeks number their fixtures out of kickoff order, and
 * a postponed game keeps the number of the week it was moved out of. Ordered by
 * number, the dots of 40 of the 51 league entries in production were not the
 * last five games those entries had played.
 *
 * ## The 1,000-row cap is handled by ordering, not by hoping
 *
 * `league_match_scores` grows to (entries × fixtures) — 3,800 rows for a
 * ten-person pool by May, well past PostgREST's silent 1,000-row ceiling. So
 * this takes the newest slice: the newest rows are exactly the ones form needs,
 * and truncation removes only ancient history that would have been discarded
 * anyway. A ten-entry pool still gets ~100 fixtures each, twenty times what it
 * uses. (It stops being enough at roughly 170 entries in one pool.)
 *
 * Returns oldest-first per entry, matching how the dots read left to right.
 *
 * ⚠ TAKES THE ADMIN CLIENT, AND MUST. `league_match_scores` is DENY-ALL — RLS
 * on, zero policies — and migration 050 lists it as one of exactly four engine
 * tables deliberately closed to clients. A user-scoped read returns ZERO ROWS
 * AND NO ERROR.
 *
 * This function was written to end "a permanent em-dash in the form column",
 * and it did not, because it was handed the user client: the read succeeded,
 * returned nothing, and the em-dash stayed. Found 2026-08-30 while building the
 * live duel score against the same table — the leaderboard of every league pool
 * in production had an empty Form column the whole time.
 */
export async function readLeagueFormByEntry(
  admin: SupabaseClient,
  poolId: string,
  perEntry = 5,
): Promise<{ form: Map<string, string[]>; error: string | null }> {
  const { data, error } = await admin
    .from('league_match_scores')
    .select('entry_id, score_type, fixture_number, kicked_off_at')
    .eq('pool_id', poolId)
    // nullsFirst: false — Postgres puts NULLs FIRST in a descending sort, which
    // would make a row with no kickoff the "newest". None exist today.
    .order('kicked_off_at', { ascending: false, nullsFirst: false })
    .order('fixture_number', { ascending: false })
    .limit(1000)
  if (error) return { form: new Map(), error: error.message }

  const rows = (data ?? []) as Array<{ entry_id: string; score_type: string; fixture_number: number }>
  const form = new Map<string, string[]>()
  for (const r of rows) {
    const got = form.get(r.entry_id) ?? []
    // Newest first out of the query, so the first `perEntry` seen are the most
    // recent; reversed below so the dots render oldest to newest.
    if (got.length < perEntry) {
      got.push(r.score_type)
      form.set(r.entry_id, got)
    }
  }
  for (const [k, v] of form) form.set(k, v.reverse())
  return { form, error: null }
}

/** Who a club plays next, for the league table's Next column. */
export type NextFixture = {
  opponentId: string
  opponentName: string
  opponentAbbr: string | null
  opponentCrest: string | null
  /** True when the club in question is at home. */
  isHome: boolean
  kickoffAt: string
}

/**
 * The next unplayed fixture for every club in a season.
 *
 * ⚠ Ordered by kickoff and filtered to `is_completed = false`, NOT derived from
 * the open matchweek. A postponed fixture keeps its original matchweek but is
 * played later, and a matchweek can sit locked with games outstanding for weeks
 * (which is exactly why migration 058 skips locked-but-unfinished weeks). Asking
 * the fixture list "what is next for this club" answers the question a member is
 * actually asking; asking the calendar would sometimes answer a different one.
 *
 * A season is 380 rows and this reads the unplayed tail, comfortably inside
 * PostgREST's silent 1,000-row ceiling — but the ceiling is silent, so the query
 * is bounded and the first fixture per club wins.
 */
export async function readNextFixtureByClub(
  supabase: SupabaseClient,
  seasonId: string,
): Promise<{ next: Map<string, NextFixture>; error: string | null }> {
  const [fixturesRes, clubsRes] = await Promise.all([
    supabase
      .from('league_fixtures')
      .select('home_club_id, away_club_id, kickoff_at')
      .eq('season_id', seasonId)
      .eq('is_completed', false)
      .not('kickoff_at', 'is', null)
      .order('kickoff_at', { ascending: true })
      .limit(1000),
    supabase
      .from('league_clubs')
      .select('club_id, name, abbreviation, crest_url')
      .eq('season_id', seasonId),
  ])
  if (fixturesRes.error) return { next: new Map(), error: fixturesRes.error.message }
  if (clubsRes.error) return { next: new Map(), error: clubsRes.error.message }

  const clubs = new Map(
    ((clubsRes.data ?? []) as Array<{ club_id: string; name: string; abbreviation: string | null; crest_url: string | null }>)
      .map((c) => [c.club_id, c]),
  )

  const next = new Map<string, NextFixture>()
  for (const f of (fixturesRes.data ?? []) as Array<{ home_club_id: string; away_club_id: string; kickoff_at: string }>) {
    for (const [self, other, isHome] of [
      [f.home_club_id, f.away_club_id, true],
      [f.away_club_id, f.home_club_id, false],
    ] as const) {
      if (next.has(self)) continue
      const opp = clubs.get(other)
      if (!opp) continue
      next.set(self, {
        opponentId: other,
        opponentName: opp.name,
        opponentAbbr: opp.abbreviation,
        opponentCrest: opp.crest_url,
        isHome,
        kickoffAt: f.kickoff_at,
      })
    }
  }
  return { next, error: null }
}

/**
 * Who every club plays in ONE named matchweek.
 *
 * ⚠ NOT `readNextFixtureByClub`, and the difference matters for Last Man
 * Standing. That one returns each club's next unplayed fixture ANYWHERE in the
 * season, which is usually this matchweek's — but when a club's game here has
 * been postponed it is a fixture weeks away, and showing it would tell a member
 * the club plays this week when it does not. Under the LMS rules a club with no
 * game is precisely the case where a picker survives without being tested, so
 * the distinction is the difference between an informed pick and a misled one.
 *
 * A club missing from the returned map has no fixture in this matchweek. That is
 * a real answer, not an error, and the caller is expected to say so.
 */
export async function readMatchweekFixtureByClub(
  supabase: SupabaseClient,
  seasonId: string,
  matchweekNumber: number,
): Promise<{ byClub: Map<string, NextFixture>; error: string | null }> {
  // ⚠ VIA matchweek_id. `league_fixtures` has NO `matchweek_number` column —
  // the first draft of this filtered on one, PostgREST refused the whole select,
  // and every club rendered "no game this week". Wrong, silently, at HTTP 200:
  // the same shape as the dropped-column outage, and the reason
  // scripts/verify-select-columns.ts exists.
  const { data: mw, error: mwErr } = await supabase
    .from('league_matchweeks')
    .select('matchweek_id')
    .eq('season_id', seasonId)
    .eq('matchweek_number', matchweekNumber)
    .maybeSingle()
  if (mwErr) return { byClub: new Map(), error: mwErr.message }
  if (!mw) return { byClub: new Map(), error: null }

  const [fixturesRes, clubsRes] = await Promise.all([
    supabase
      .from('league_fixtures')
      .select('home_club_id, away_club_id, kickoff_at')
      .eq('matchweek_id', (mw as { matchweek_id: string }).matchweek_id)
      // ⚠ ORDERED, and the loop below takes the FIRST. A club can hold two
      // fixtures in one matchweek — `planRehome` attaches a makeup game to the
      // weekend BEFORE and has no clash guard — and this map has room for one.
      // Unordered, last-wins, the answer was whichever row PostgREST happened to
      // return last: the same club showing a different opponent between two
      // loads of the same screen. Earliest kickoff is the first game they play
      // that week, and it is the same tie-break `league_lms_deciding_fixture`
      // uses for an unplayed game, so the live view and the frozen record agree.
      .order('kickoff_at', { ascending: true, nullsFirst: false }),
    supabase
      .from('league_clubs')
      .select('club_id, name, abbreviation, crest_url')
      .eq('season_id', seasonId),
  ])
  if (fixturesRes.error) return { byClub: new Map(), error: fixturesRes.error.message }
  if (clubsRes.error) return { byClub: new Map(), error: clubsRes.error.message }

  const clubs = new Map(
    ((clubsRes.data ?? []) as Array<{ club_id: string; name: string; abbreviation: string | null; crest_url: string | null }>)
      .map((c) => [c.club_id, c]),
  )

  const byClub = new Map<string, NextFixture>()
  for (const f of (fixturesRes.data ?? []) as Array<{
    home_club_id: string; away_club_id: string; kickoff_at: string | null
  }>) {
    for (const [self, other, isHome] of [
      [f.home_club_id, f.away_club_id, true],
      [f.away_club_id, f.home_club_id, false],
    ] as const) {
      if (byClub.has(self)) continue
      const opp = clubs.get(other)
      if (!opp) continue
      byClub.set(self, {
        opponentId: other,
        opponentName: opp.name,
        opponentAbbr: opp.abbreviation,
        opponentCrest: opp.crest_url,
        isHome,
        kickoffAt: f.kickoff_at ?? '',
      })
    }
  }

  return { byClub, error: null }
}

/**
 * Live and upcoming league fixtures for the dashboard's matches panel.
 *
 * ⚠ THE PANEL WAS EMPTY FOR EVERY LEAGUE MEMBER. It reads `matches` filtered by
 * the tournaments a member has pools in, and a league tournament has ZERO rows
 * there — a league's fixtures are `league_fixtures`. So a member whose only pool
 * was a Premier League one saw "No upcoming matches scheduled" on a Saturday
 * morning with ten games to come. Nothing errored: an empty result is valid.
 *
 * Shaped to the panel's existing contract rather than given a new one, the same
 * trade the rest of this file makes — `country_name` carries the club's name,
 * `country_code` its abbreviation and `flag_url` its crest, because the panel
 * reads those fields positionally.
 *
 * `competition` is the one ADDITION. A member in a Premier League pool and a La
 * Liga pool now sees both leagues' fixtures in one list, and two crests with no
 * caption cannot say which competition a game belongs to.
 */
/**
 * Every fixture of a season, in the World Cup match shape — the not-pool-scoped
 * reader.
 *
 * ⚠ WHY THIS EXISTS SEPARATELY FROM `readLeaguePoolView`. That one answers
 * "what does this POOL look like": round states, the open matchweek, the sealed
 * duel. A phone's Results tab is asking a different question — *what football is
 * there* — and has no pool in hand. Handing it the pool view would mean picking
 * an arbitrary pool to ask on behalf of, and paying for round states nobody
 * renders.
 *
 * ⚠ AND WHY IT IS NOT `readLeagueDashboardFixtures` EITHER. That returns live +
 * upcoming, bounded, for a decorative panel. A results list is mostly the PAST,
 * and its date, matchweek and team filters each need the whole set — a windowed
 * read would make two of the three lie.
 *
 * The shaping — club name into `country_name`, abbreviation into `country_code`,
 * crest into `flag_url`, matchweek into `round_number` — is `fixtureToMatch`'s,
 * shared with the pool view. That is the half where a mis-mapped key renders a
 * crestless card reading "TBD" rather than throwing, so it has exactly one
 * owner. The two Maps below are rebuilt rather than shared, which is cheap and
 * keeps this off the pool page's path entirely.
 *
 * Takes the season rather than reading it: the caller holds the cached copy
 * (`getLeagueSeasonCached`), and this module must never import `next/cache` —
 * it is reachable from client components. See the header of `season.ts`.
 */
export function readLeagueSeasonMatches(
  season: LeagueSeasonView,
  tournamentId: string,
): { teams: TeamData[]; matches: MatchData[]; error: string | null } {
  const fixtures = season.fixtures as unknown as FixtureRow[]
  const numberByMatchweekId = new Map(season.matchweeks.map((m) => [m.matchweek_id, m.matchweek_number]))

  // ⚠ Surfaced, not dropped. A fixture whose matchweek is missing cannot be
  // placed in a round, and quietly skipping it shows a short matchweek with no
  // explanation — the same call `readLeaguePoolView` makes.
  const orphans = fixtures.filter((f) => !numberByMatchweekId.has(f.matchweek_id))
  if (orphans.length > 0) {
    return {
      teams: [],
      matches: [],
      error: `${orphans.length} fixture(s) reference a matchweek not in this season`,
    }
  }

  const teams = (season.clubs as unknown as ClubRow[]).map(clubToTeam)
  const clubById = new Map(teams.map((t) => [t.team_id, t]))

  return {
    teams,
    matches: fixtures.map((f) =>
      fixtureToMatch(f, numberByMatchweekId.get(f.matchweek_id)!, tournamentId, clubById),
    ),
    error: null,
  }
}

export type DashboardFixture = {
  match_id: string
  match_number: number
  stage: string
  match_date: string
  status: string
  venue: string | null
  home_team: { country_name: string; country_code: string | null; flag_url: string | null } | null
  away_team: { country_name: string; country_code: string | null; flag_url: string | null } | null
  home_team_placeholder: null
  away_team_placeholder: null
  home_score_ft: number | null
  away_score_ft: number | null
  /**
   * The live clock, straight off the feed: the running minute, the phase (1H,
   * HT, 2H, ET, PEN) and the stoppage on top of the minute.
   *
   * ⚠ The panel used to DERIVE its clock from `match_date` and wall time, which
   * called a game finished 120 minutes after kick-off — so a match still being
   * played in 90+8 read "FT" under a LIVE badge. The feed knows the difference;
   * a clock built from kick-off time never can.
   */
  live_minute: number | null
  live_period: string | null
  live_added: number | null
  /** The competition's display name, e.g. "Premier League". */
  competition: string | null
}

export async function readLeagueDashboardFixtures(
  supabase: SupabaseClient,
  seasonIds: string[],
  upcomingLimit: number,
): Promise<{ live: DashboardFixture[]; upcoming: DashboardFixture[]; error: string | null }> {
  const empty = { live: [], upcoming: [], error: null }
  if (seasonIds.length === 0) return empty

  // ⚠ Bounded, and ordered by kickoff so the bound takes the SOONEST rather
  // than an arbitrary page. A season is 380 rows and a member can be in pools
  // across several, so an unbounded select here would eventually meet
  // PostgREST's silent 1,000-row cap — which would drop fixtures without
  // saying so, the exact failure this function exists to fix.
  const nowIso = new Date().toISOString()
  const [liveRes, upcomingRes, clubsRes, seasonsRes] = await Promise.all([
    supabase
      .from('league_fixtures')
      .select(FIXTURE_PANEL_COLS)
      .in('season_id', seasonIds)
      .eq('status', 'live')
      .order('kickoff_at', { ascending: true })
      .limit(50),
    supabase
      .from('league_fixtures')
      .select(FIXTURE_PANEL_COLS)
      .in('season_id', seasonIds)
      .eq('status', 'scheduled')
      .gte('kickoff_at', nowIso)
      .order('kickoff_at', { ascending: true })
      .limit(upcomingLimit),
    supabase
      .from('league_clubs')
      .select('club_id, name, abbreviation, crest_url')
      .in('season_id', seasonIds),
    supabase
      .from('league_seasons')
      .select('season_id, competition_name')
      .in('season_id', seasonIds),
  ])

  const err = liveRes.error ?? upcomingRes.error ?? clubsRes.error ?? seasonsRes.error
  // Decorative panel: a failure must not take the dashboard down with it.
  if (err) return { live: [], upcoming: [], error: err.message }

  const clubById = new Map(
    ((clubsRes.data ?? []) as Array<{ club_id: string; name: string; abbreviation: string | null; crest_url: string | null }>)
      .map((c) => [c.club_id, c]),
  )
  const competitionBySeason = new Map(
    ((seasonsRes.data ?? []) as Array<{ season_id: string; competition_name: string }>)
      .map((s) => [s.season_id, s.competition_name]),
  )

  const shape = (f: FixturePanelRow): DashboardFixture => {
    const club = (id: string) => {
      const c = clubById.get(id)
      return c ? { country_name: c.name, country_code: c.abbreviation, flag_url: c.crest_url } : null
    }
    return {
      match_id: f.fixture_id,
      match_number: f.fixture_number,
      // Same value fixtureToMatch uses. The panel only reads `stage` in its
      // "awaiting results" branch, which a league fixture never reaches — both
      // clubs are known from the day the season is published.
      stage: 'regular_season',
      match_date: f.kickoff_at,
      status: f.status,
      venue: f.venue,
      home_team: club(f.home_club_id),
      away_team: club(f.away_club_id),
      home_team_placeholder: null,
      away_team_placeholder: null,
      home_score_ft: f.home_goals,
      away_score_ft: f.away_goals,
      live_minute: f.live_minute,
      live_period: f.live_period,
      live_added: f.live_added,
      competition: competitionBySeason.get(f.season_id) ?? null,
    }
  }

  return {
    live: ((liveRes.data ?? []) as FixturePanelRow[]).map(shape),
    upcoming: ((upcomingRes.data ?? []) as FixturePanelRow[]).map(shape),
    error: null,
  }
}

const FIXTURE_PANEL_COLS =
  'fixture_id, fixture_number, season_id, kickoff_at, venue, status, home_goals, away_goals, home_club_id, away_club_id, live_minute, live_period, live_added'

type FixturePanelRow = {
  fixture_id: string
  fixture_number: number
  season_id: string
  kickoff_at: string
  venue: string | null
  status: string
  home_goals: number | null
  away_goals: number | null
  home_club_id: string
  away_club_id: string
  live_minute: number | null
  live_period: string | null
  live_added: number | null
}
