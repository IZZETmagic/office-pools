// =============================================================
// SHOWDOWN — keeping the fixture list in step with the pool
// =============================================================
// The schedule is a published round-robin (migration 083), which means it has to
// be regenerated whenever the set of entries changes: someone joins, someone
// leaves, someone stops participating. A fixture list that still names a member
// who left is worse than no fixture list.
//
// One helper, called from every door, because the alternative is four call sites
// that each remember three-quarters of the rule. The generator itself is in SQL
// and never rewrites a settled duel, so calling this more often than necessary
// is harmless — which is exactly what you want from something wired into four
// unrelated routes.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { matchweekNumber } from '@/lib/competitionRounds'
import { resultOf, type StoredDuelResult } from './duelPoints'

export type ScheduleResult = {
  written: number
  skipped: string | null
  error: string | null
}

/**
 * Rebuild the unplayed remainder of a Showdown pool's fixture list.
 *
 * A no-op for every other mode — the SQL returns `not a showdown pool` — so
 * callers do not need to know what kind of pool they are looking at.
 */
export async function regenerateDuelSchedule(
  admin: SupabaseClient,
  poolId: string,
): Promise<ScheduleResult> {
  const { data, error } = await admin.rpc('league_generate_duel_schedule', { p_pool_id: poolId })
  if (error) return { written: 0, skipped: null, error: error.message }
  const r = (data ?? {}) as { written?: number; skipped?: string }
  return { written: r.written ?? 0, skipped: r.skipped ?? null, error: null }
}

export type DuelRow = {
  duel_id: string
  matchweek_number: number
  entry_a: string
  entry_b: string | null
  accuracy_a: number | null
  accuracy_b: number | null
  /** What each side was paid. ⚠ Never who won — that is `result`. */
  points_a: number | null
  points_b: number | null
  /** Who won, stored when the duel settles (237). Read it with `resultOf`. */
  result: StoredDuelResult | null
  settled_at: string | null
}

/**
 * Every duel in a pool — the fixture list and the results are the same rows.
 *
 * ⚠ PAGED, AND IT HAS TO BE. A round-robin draws `ceil(n/2)` duels a matchweek
 * across 38 matchweeks, so the row count is `ceil(n/2) × 38` and crosses
 * PostgREST's 1,000-row cap at **53 members**. The World Cup's largest pool had
 * 192 entries, so this is not a hypothetical size.
 *
 * The cap does not error. It returns exactly 1,000 rows with `error: null`, and
 * every consumer downstream renders a confident wrong answer: the season table
 * loses whole matchweeks, `headToHead` under-counts a rivalry, and the movement
 * arrows describe a table nobody is looking at. Same failure as the email
 * segment that silently resolved to 146 recipients of 3,958.
 *
 * ⚠ The order matters to the page, not only to the paging. `range()` without an
 * `order()` has no defined row order, so a second page could repeat rows from
 * the first. `matchweek_number` alone is not unique across a pool — several
 * duels share one — so `duel_id` breaks the tie and makes the sequence total.
 */
export async function readPoolDuels(
  supabase: SupabaseClient,
  poolId: string,
): Promise<{ duels: DuelRow[]; error: string | null }> {
  const PAGE = 1000
  const duels: DuelRow[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('league_duels')
      .select('duel_id, matchweek_number, entry_a, entry_b, accuracy_a, accuracy_b, points_a, points_b, result, settled_at')
      .eq('pool_id', poolId)
      .order('matchweek_number', { ascending: true })
      .order('duel_id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) return { duels: [], error: error.message }
    const page = (data ?? []) as DuelRow[]
    duels.push(...page)
    // A short page is the last page. A full one might not be, so ask again —
    // an exact-1,000 result is the shape that used to mean "truncated".
    if (page.length < PAGE) break
  }
  return { duels, error: null }
}

/**
 * Lifetime head-to-head between two entries, from the settled duels.
 *
 * ⚠ The concept's SECOND tiebreak — lifetime H2H between tied players — is
 * deliberately NOT wired into `league_finalize_ranks`. It is pairwise, so it
 * cannot be expressed as a sort key over a single row, and approximating it
 * would quietly pick a different champion. This surfaces the record for display;
 * the tiebreak itself is recorded as owed.
 */
export function headToHead(duels: DuelRow[], entryA: string, entryB: string) {
  let won = 0, drawn = 0, lost = 0
  for (const d of duels) {
    if (!d.settled_at || !d.entry_b) continue
    const isPair =
      (d.entry_a === entryA && d.entry_b === entryB) ||
      (d.entry_a === entryB && d.entry_b === entryA)
    if (!isPair) continue
    // ⚠ `none` is not a meeting: one of the two had left by then.
    const r = resultOf(d.result, d.entry_a === entryA ? 'a' : 'b')
    if (r === 'won') won++
    else if (r === 'tied') drawn++
    else if (r === 'lost') lost++
  }
  return { won, drawn, lost }
}

/** What `league_matchweek_points` (migration 130) returns, before shaping. */
type MatchweekPointsPayload = {
  totals?: Record<string, number> | null
  /** ⚠ The inner key is TEXT — JSON object keys always are. */
  per_fixture?: Record<string, Record<string, number>> | null
}

/**
 * Live points per entry for one matchweek — the running duel score.
 *
 * ⚠ NOT `league_duels.accuracy_a/_b`. Those are written by `league_score_duels`
 * when the matchweek settles, so through the weekend — the one time anybody is
 * watching — they are NULL. Reading them is why the duel card showed two names
 * and no numbers while the games were being played.
 *
 * ⚠ AGGREGATED IN SQL — migration 130. This used to select the raw score rows
 * and sum them in a `for` loop here, which was two problems wearing one coat:
 *
 *   1. It broke the scoring architecture rule (settled 2026-07-29, *"aggregates
 *      belong in SQL"*) in the file next door to migration 124, whose header
 *      states that rule.
 *   2. The row count is entries × fixtures, so it crossed PostgREST's 1,000-row
 *      cap at **100 members** — and over the cap PostgREST returns exactly 1,000
 *      rows with `error: null`, so the duel card would have rendered a
 *      plausible, wrong scoreline rather than failing. The World Cup's largest
 *      pool had 192 entries.
 *
 * The RPC returns ONE row whatever the pool size, so neither can recur. The
 * per-fixture breakdown comes back with it rather than as a second read — the
 * team sheet needs a number per entry per fixture and that is real data, not an
 * aggregate anyone can avoid; what it does not need is those numbers as N rows.
 *
 * ⚠ TAKES THE ADMIN CLIENT, AND MUST. `league_match_scores` is DENY-ALL — RLS
 * on, zero policies — and migration 050 lists it as one of exactly four engine
 * tables deliberately closed to clients (with `league_entry_totals`,
 * `league_fixture_state`, `league_score_events`). A user-scoped read returns
 * ZERO ROWS AND NO ERROR, so the duel card renders 0 – 0 and looks like a pool
 * where nobody has scored. Found exactly that way. 130 keeps the same posture:
 * `service_role` holds EXECUTE and `authenticated` does not, so calling this
 * with a user client now fails LOUDLY instead of returning an empty map.
 *
 * Safe because this is a server component that has already established the
 * viewer is a member of the pool, and the query is scoped to that pool.
 */
export async function readMatchweekPoints(
  admin: SupabaseClient,
  poolId: string,
  matchweekNumber: number,
): Promise<{
  points: Map<string, number>
  /** entry_id → fixture_number → points, for the fixture-by-fixture breakdown. */
  perFixture: Map<string, Map<number, number>>
  error: string | null
}> {
  const { data, error } = await admin.rpc('league_matchweek_points', {
    p_pool_id: poolId,
    p_matchweek_number: matchweekNumber,
  })
  if (error) {
    return { points: new Map(), perFixture: new Map(), error: error.message }
  }

  const payload = (data ?? {}) as MatchweekPointsPayload
  const points = new Map<string, number>(Object.entries(payload.totals ?? {}))
  const perFixture = new Map<string, Map<number, number>>()
  for (const [entryId, byFixture] of Object.entries(payload.per_fixture ?? {})) {
    // ⚠ `Number(fx)`, and it is load-bearing. JSON object keys are text, so the
    // fixture number arrives as `"3"`. A Map keyed by `"3"` reads identically
    // to one keyed by `3` in a debugger and misses every numeric lookup — the
    // team sheet would render every fixture as blank with nothing in a log.
    perFixture.set(entryId, new Map(Object.entries(byFixture ?? {}).map(([fx, pts]) => [Number(fx), pts])))
  }
  return { points, perFixture, error: null }
}

/**
 * The matchweeks a Showdown pool has played and moved on from, but which have not settled: a match was postponed.
 *
 * ⚠ OFTEN FOR WEEKS. The next matchweek's lock only ALLOWS one to settle (094). Nothing asks again until one of its
 * own matches is touched, so the old duel can outlast several new ones, and must not lead any of them.
 *
 * Every unsettled matchweek that locked before the latest one is waiting. The latest is waiting too, once it has no
 * game left to play. ⚠ THAT IS ASKED OF THE DATABASE, never worked out here: `league_in_play_is_over` (185) is the one
 * definition, and the notices wait on it too. It needs the admin client. It does count a game as over three hours
 * after its kickoff time, which suits a notice and not a duel, so a match still being played holds the page back.
 *
 * Never the latest one when there is no next matchweek to move on to, or when the read fails: the pool stays on it,
 * which is wrong for a few days at worst, where moving on early would hide a duel being played.
 */
export async function readWaitingMatchweeks(
  admin: SupabaseClient,
  pool: {
    seasonId: string
    duels: Array<Pick<DuelRow, 'matchweek_number' | 'settled_at'>>
    view: {
      inPlayMatchweekNumber: number | null
      openMatchweekNumber: number | null
      roundStates: Array<{ round_key: string; deadline: string | null }>
      matches: Array<{ round_number: number | null; status: string }>
    }
  },
  now: number = Date.now(),
): Promise<number[]> {
  const { inPlayMatchweekNumber: inPlay, openMatchweekNumber: open, roundStates, matches } = pool.view

  const unsettled = new Set(pool.duels.filter((d) => !d.settled_at).map((d) => d.matchweek_number))
  const locked = roundStates
    .map((r) => ({ number: matchweekNumber(r.round_key), at: r.deadline === null ? NaN : Date.parse(r.deadline) }))
    .filter((w): w is { number: number; at: number } => w.number !== null && w.at <= now)
    // ⚠ By lock time, as `inPlayMatchweekId` does: a round can be moved, so N is not always played before N+1.
    .sort((a, b) => a.at - b.at || a.number - b.number)
  const waiting = locked.slice(0, -1).map((w) => w.number).filter((n) => unsettled.has(n))

  if (inPlay === null || open === null) return waiting
  if (matches.some((m) => m.round_number === inPlay && m.status === 'live')) return waiting
  const { data, error } = await admin.rpc('league_in_play_is_over', { p_season_id: pool.seasonId })
  if (error) console.error('[duels] league_in_play_is_over failed, staying on the matchweek:', error.message)
  return data === true ? [...waiting, inPlay] : waiting
}

export type EntryTotals = {
  totalPoints: number
  rank: number | null
  duelPoints: number
  correct: number
  /** Last Man Standing. Zero for every other mode. */
  roundsWon: number
}

/**
 * Season totals per entry — points, rank, duel points, rounds won.
 *
 * Shared by Showdown and Last Man Standing: one row per entry carries both
 * modes' currencies, so both read it here rather than each writing its own
 * query against a deny-all table and getting the client wrong separately.
 *
 * ⚠ ADMIN CLIENT, for the same reason as `readMatchweekPoints`:
 * `league_entry_totals` is one of migration 050's four DENY-ALL engine tables,
 * so a user-scoped read returns zero rows and no error.
 *
 * That is not hypothetical. The pool page read this table with the user client
 * for `duel_points`, so `DuelsTab` has been receiving an empty map and falling
 * back to recomputing `w*3+d` itself — which is exactly the divergence
 * `ShowdownCardFacts.duelPoints` warns about, sitting one settled matchweek
 * away from two screens disagreeing about the same number.
 */
export async function readEntryTotals(
  admin: SupabaseClient,
  poolId: string,
): Promise<{ totals: Map<string, EntryTotals>; error: string | null }> {
  const { data, error } = await admin
    .from('league_entry_totals')
    .select('entry_id, total_points, final_rank, duel_points, correct_count, rounds_won')
    .eq('pool_id', poolId)
  if (error) return { totals: new Map(), error: error.message }

  const totals = new Map<string, EntryTotals>()
  for (const r of (data ?? []) as Array<{
    entry_id: string; total_points: number | null; final_rank: number | null
    duel_points: number | null; correct_count: number | null; rounds_won: number | null
  }>) {
    totals.set(r.entry_id, {
      totalPoints: r.total_points ?? 0,
      rank: r.final_rank,
      duelPoints: r.duel_points ?? 0,
      correct: r.correct_count ?? 0,
      roundsWon: r.rounds_won ?? 0,
    })
  }
  return { totals, error: null }
}
