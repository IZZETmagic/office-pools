// =============================================================
// THE FIRST HOOK ON THE CONTRACT
// =============================================================
// `GET /api/pools/:id/league` (Decision 12), read through React Query.
//
// ## Why this is the shape every league hook should copy
//
// Mobile's 34 existing hooks are hand-rolled `useState`/`useEffect`, and they
// read tables directly — ~110 `.from()` calls. **That pattern cannot work for a
// league at all**, and the reason is worth stating once here so nobody
// rediscovers it: migration 050 closed four tables to clients on purpose
// (`league_match_scores`, `league_entry_totals`, `league_fixture_state`,
// `league_score_events`) — RLS on, zero policies.
//
// RLS with no policy is not a 403. PostgREST returns `[]` with `error: null`,
// so the read "succeeds", the map is empty, and the screen renders a confident
// zero. That bug was found FOUR TIMES IN ONE AFTERNOON on 2026-08-30 — on the
// web, where the pattern is better understood than it would be in a new RN
// file. `denyAllTables.guard.test.ts` exists because of it.
//
// So: league data comes over the contract, never from a table. There is nothing
// to copy from the World Cup hooks here.
//
// ## ⚠ IT DOES NOT POLL, AND MUST NOT
//
// The payload is the season — 165.7 kB on the Premier League, measured. It is
// what a screen needs when it OPENS. Live scores arrive on the
// `pool:{id}:leaderboard` broadcast and are applied from the payload with no
// fetch, exactly as web does it (migration 125).
//
// A `refetchInterval` here would cost 165 kB per tick per viewer and would be
// the single most expensive line in the mobile app. If a number needs to move
// while the screen is open, it belongs in the broadcast — not in a timer.
// =============================================================

import { useQuery } from '@tanstack/react-query'
import { apiFetch, fetchEntryPredictionsView } from './api'
import type { StoredDuelResult } from './duelPoints'

/** ⚠ Mirrors the route's response. Widening one without the other is how two
 *  surfaces start disagreeing — the route is the contract, this is the copy. */
export type LeaguePoolPayload = {
  pool: {
    pool_id: string
    pool_name: string
    /**
     * The season this pool plays: the `season:{id}:fixtures` topic its live
     * fixture state arrives on (migration 203). ⚠ OPTIONAL: a payload cached
     * before the route sent it has no such key, and `useDuelLive` falls back
     * to the pool topic for it.
     */
    league_season_id?: string | null
    league_mode: 'pickem' | 'showdown' | 'last_man_standing' | 'table' | null
    /**
     * ⚠ NULL IS NOT "RESULTS". A pool created before migration 077 carries NULL,
     * and the engine reads NULL as **Scores** — deliberately, byte for byte
     * (066). Three web copy sites once read it the other way and told members
     * they were playing one game while being scored at another. If this needs a
     * default, `depth === 'results'` is the polarity that agrees with the
     * engine; never `depth === 'scores'`.
     */
    league_depth: 'results' | 'scores' | null
    league_table_lock_at: string | null
    /**
     * What a fixture pays. Read from the same `pool_settings` columns the
     * engine COALESCEs against, so a screen cannot quote scoring nobody uses.
     *
     * ⚠⚠ AT RESULTS DEPTH A CORRECT TAP COSTS `exact`, NOT `result`. Migration
     * 066 charges a correct outcome at the pool's TOP price, because getting
     * the outcome right is the most that can be achieved there. The World Cup
     * screen printed `result` next to it and told members their pick was worth
     * half what it pays. Read the depth before reading these.
     */
    prices: { exact: number; goalDifference: number; result: number }
    /**
     * What this mode asks of a player — RESOLVED ON THE SERVER.
     *
     * ⚠ Deliberately not a mobile copy of `lib/leagueModeInfo.ts`. That prose
     * already lives in four places on the web and `leagueModeCopy.guard.test.ts`
     * keeps them in step; a fifth copy over here would be the one the guard
     * cannot see, and it would go stale silently — nothing fails when a phone
     * describes last month's rules.
     */
    modeInfo: {
      label: string
      summary: string
      description: string
      points: string[]
    } | null
  }
  season: {
    teams: LeagueTeam[]
    matches: LeagueMatch[]
    /**
     * Every matchweek's clock. ⚠ `lock_at` is when PICKS CLOSE, an hour before
     * `first_kickoff_at` (migration 101) — never derive one from the other.
     *
     * ⚠ A matchweek whose `lock_at` has PASSED is one whose picks are revealed
     * pool-wide. That is the only test: the server's own reveal gate reads the
     * clock and nothing else, because a matchweek that has not opened yet also
     * carries the state string 'locked'.
     */
    matchweeks: LeagueMatchweek[]
    matchweekCount: number
    openMatchweekNumber: number | null
    inPlayMatchweekNumber: number | null
    sealedMatchweekNumber: number | null
    sealedOpensAfterMatchweek: number | null
    /**
     * The instant the sealed duel opens — the sealed card's countdown target.
     *
     * ⚠ NEVER DERIVE THIS. Not from `lock_at`, not from the previous
     * matchweek's settle time, not from a 48-hour offset applied here. The rule
     * has already changed twice (119 → 123) and the last hand-rolled copy of it
     * shipped a countdown to the wrong matchweek that looked entirely correct.
     * `league_duel_reveals_at` is the single owner; this is its answer.
     */
    sealedOpensAtLatest: string | null
  }
  /**
   * Showdown only. `null` in every other mode — the signal to render no duel
   * surface, rather than an empty one.
   */
  showdown: ShowdownPayload | null
  you: {
    entries: {
      entry_id: string
      entry_name: string
      /** The engine's STORED totals. Never recomputed on a client. */
      totals: {
        totalPoints: number
        rank: number | null
        duelPoints: number
        correct: number
        roundsWon: number
      } | null
      /** Scores depth. Empty at Results depth, where `outcomes` carries the pick. */
      predictions: LeaguePrediction[]
      /** fixture_id → 'home' | 'draw' | 'away'. An object, not a Map — JSON. */
      outcomes: Record<string, 'home' | 'draw' | 'away'>
      submissions: unknown[]
    }[]
  }
}

/**
 * A club, as the season contract sends it.
 *
 * ⚠⚠ THE FIELD NAMES ARE THE WORLD CUP'S AND THE MAPPING IS POSITIONAL. A league
 * fixture is drawn by components written for national teams, so `fixtureToMatch`
 * files the club NAME under `country_name`, its abbreviation under
 * `country_code` and its CREST under `flag_url`. Renaming them here would not
 * fail — it would silently render "TBD" with no crest, because the adapter
 * picks fields explicitly and anything it does not name arrives `undefined`.
 */
/**
 * One head-to-head duel, as the contract sends it.
 *
 * ⚠⚠ THE ABSENCE OF A ROW IS INFORMATION. Migration 116 seals the draw in RLS,
 * and the route reads these with the VIEWER's client — so this array holds the
 * duels this member is allowed to see and nothing else. A matchweek with no row
 * here is SEALED, not empty and not a bye. The two are told apart structurally:
 *
 *   · a BYE is a row that exists with `entry_b === null`
 *   · a SEALED week has no row at all, and `season.sealedMatchweekNumber`
 *     names it with `sealedOpensAtLatest` as its countdown
 *
 * Reading a missing row as "no opponent this week" would show a member the bye
 * card for a duel that is simply still hidden.
 */
export type DuelRow = {
  duel_id: string
  matchweek_number: number
  entry_a: string
  /** `null` is a BYE — nobody was drawn against this entry that week. */
  entry_b: string | null
  /** What each side's picks scored that week. Written when the duel settles. */
  accuracy_a: number | null
  accuracy_b: number | null
  /**
   * The duel's own points: 500 a win, 250 a tie or a bye, 0 a loss.
   *
   * ⚠ NEVER COMPARE AGAINST 3 OR 1. Migration 121 raised the scale from 3/1/0,
   * and `headToHead()` on the web read `=== 3` for a week afterwards — which
   * scored every meeting as a loss, silently, for everybody. Who won is
   * `result`, below.
   */
  points_a: number | null
  points_b: number | null
  /** Who won, stored when the duel settles. Read it with `resultOf`. */
  result: StoredDuelResult | null
  settled_at: string | null
}

export type ShowdownPayload = {
  /** Revealed duels only — see `DuelRow`. Ordered by matchweek. */
  duels: DuelRow[]
  /** entry_id → display name, for both sides of every revealed duel. */
  names: Record<string, string>
  /**
   * Your points and the room's MEDIAN, per matchweek — migration 124.
   *
   * ⚠ Median, not mean. One member who forgets to pick scores 0 and drags a
   * mean down far enough to flatter everybody else; a median is what the room
   * actually did.
   *
   * ⚠ A matchweek the viewer did not pick in is present as a ZERO, not absent.
   * Dropping the row would close the gap and draw a season they did not play.
   */
  series: { matchweek_number: number; your_points: number; median_points: number }[]
}

export type LeagueTeam = {
  team_id: string
  country_name: string
  country_code: string | null
  flag_url: string | null
  short_name?: string | null
}

/** One fixture. Same caveat as `LeagueTeam` — these are World Cup field names. */
export type LeagueMatch = {
  /** ⚠ The FIXTURE id. `league_predictions.fixture_id` joins on this. */
  match_id: string
  match_number: number
  /**
   * ⚠ THE MATCHWEEK NUMBER, under the World Cup's name for it. This is what
   * every matchweek filter on this screen keys on — there is no
   * `matchweek_number` field on a match.
   */
  round_number: number
  match_date: string | null
  status: string | null
  status_detail: string | null
  original_match_date: string | null
  home_team_id: string
  away_team_id: string
  home_score_ft: number | null
  away_score_ft: number | null
  is_completed: boolean
  home_team: LeagueTeam | null
  away_team: LeagueTeam | null
}

/** One matchweek's clock. */
export type LeagueMatchweek = {
  number: number
  /** When picks close. NULL for a matchweek with no fixtures scheduled yet. */
  lock_at: string | null
  first_kickoff_at: string | null
}

/**
 * One Scores-depth pick.
 *
 * ⚠⚠ THE KEY IS `match_id`, NOT `fixture_id`, AND THAT COST A WHOLE SCREEN.
 * The row in the database is keyed `fixture_id`, but `readLeaguePredictions`
 * maps it to `match_id` on the way out so a league pick can travel through the
 * World Cup's `ExistingPrediction` type. This copy said `fixture_id` for one
 * commit, so every lookup was `scores[undefined]` — no error, no empty array to
 * notice, just a picker that opened blank over ten saved scorelines.
 *
 * ⚠ Results-depth picks do NOT come through here. They arrive in `outcomes`,
 * keyed by fixture id, which is why Results looked fine while Scores did not —
 * the two halves of the same payload disagree about the name of one column.
 */
export type LeaguePrediction = {
  /** The FIXTURE this pick is for. Named `match_id` by the contract — see above. */
  match_id: string
  predicted_home_score: number | null
  predicted_away_score: number | null
}

export function leaguePoolQueryKey(poolId: string) {
  return ['league-pool', poolId] as const
}

export function useLeaguePool(poolId: string | null | undefined) {
  return useQuery({
    queryKey: leaguePoolQueryKey(poolId ?? ''),
    queryFn: () => apiFetch<LeaguePoolPayload>(`/api/pools/${poolId}/league`),
    enabled: Boolean(poolId),
    // ⚠ NO `refetchInterval`. See the header — the broadcast owns what moves.
    // The inherited 30s staleTime is what makes a tab switch free; it is not a
    // freshness mechanism for scores.
  })
}

// =============================================================
// OTHER MEMBERS' PICKS — one matchweek, or one entry, never the pool
// =============================================================
// ⚠⚠ THE REVEAL GATE IS THE WHOLE FEATURE, AND IT RUNS ON THE SERVER. You may
// never see a pick for a week you can still change yourself. Both routes below
// apply it before anything crosses the wire — `computeReveal` +
// `gatePoolPredictions`, the same two calls the website makes — so there is no
// second implementation of the rule on the phone. Filtering here would ship
// every unlocked pick and merely hide it.
//
// ⚠ UNTIL 2026-12-08 THE APP READ `/bulk` HERE: every revealed pick in the pool,
// for the whole season, fetched on every Showdown pool open once matchweek 1 had
// locked — (entries × locked fixtures) rows to draw one week's sheet. The header
// this replaces said what to do if it outgrew that: "a matchweek parameter on
// the route — NOT a second reveal gate here". This is that.
//
// ⚠ Both gate `outcomes` (Results-depth taps) exactly like scorelines.
// =============================================================

/** One matchweek's picks: everyone's once it has locked, only yours before. */
export type MatchweekPicksPayload = {
  matchweek: number
  /** Has the week locked? Before it, a rival's column is "not yet", never "did not pick". */
  locked: boolean
  predictions: {
    entry_id: string
    /** ⚠ The FIXTURE id for a league pool — `match_id` is the World Cup's name. */
    match_id: string
    predicted_home_score: number
    predicted_away_score: number
  }[]
  outcomes: { entry_id: string; match_id: string; outcome: 'home' | 'draw' | 'away' }[]
}

/**
 * One matchweek's picks, from `GET /api/pools/:id/matchweek-picks`.
 *
 * ⚠ A LOCKED WEEK NEVER GOES STALE: its picks cannot change after lock, so
 * walking back and forth through the Room reads each week once. An open week
 * holds only your own picks, which you may still be changing, so it keeps the
 * app's ordinary 30-second staleness.
 *
 * @param matchweek null disables the read.
 */
export function useMatchweekPicks(poolId: string | null | undefined, matchweek: number | null) {
  return useQuery({
    queryKey: ['league-matchweek-picks', poolId ?? '', matchweek] as const,
    queryFn: () => apiFetch<MatchweekPicksPayload>(`/api/pools/${poolId}/matchweek-picks?matchweek=${matchweek}`),
    enabled: Boolean(poolId) && matchweek !== null,
    staleTime: (query) => (query.state.data?.locked ? Infinity : 30_000),
  })
}

/**
 * One entry's revealed picks for the season, from
 * `GET /api/pools/:id/entries/:entryId/predictions` — a rival's sheet, or the
 * opponent's tendencies on the Duel tab. Only weeks that have locked come back
 * (the route's league branch), and the route answers 403 while none has, so
 * enable it only once something has locked.
 */
export function useEntryPicks(
  poolId: string | null | undefined,
  entryId: string | null | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['league-entry-picks', poolId ?? '', entryId ?? ''] as const,
    queryFn: () => fetchEntryPredictionsView(poolId as string, entryId as string),
    enabled: Boolean(poolId) && Boolean(entryId) && enabled,
  })
}
