// =============================================================
// POOL AWARDS AND SUPERLATIVES: ONE SET OF RULES
// =============================================================
// Item 9, step 7. Two copies of these rules existed: the website's leaderboard
// (`app/pools/[pool_id]/LeaderboardTab.tsx`) and the app's leaderboard route
// (`app/api/pools/[pool_id]/leaderboard/route.ts`). Both read the same stored
// stats (`entry_xp_state`), but they picked winners differently, so the same pool
// could name a different Contrarian King on a phone and on the website. Both
// now call this file. Ryan chose the rules on 2026-12-12 ("Use recommended"):
//
//   Ties                  the better leaderboard place wins. The caller passes
//                         entries in leaderboard order; every pick below keeps
//                         the FIRST entry on a tie (strict `>`). The website
//                         used to take whatever order the stats rows came back
//                         in.
//   Crowd Follower        needs 3+ finished matches, chip and card alike. The
//                         website's chip had no minimum, so one match at 100%
//                         agreement could win it.
//   Sharpshooter          a chip as well as a card. It was card-only on the
//                         website.
//   Ice Cold chip         carries the count, "Ice Cold (4)", like "On Fire (4)".
//   Ice Cold card         "N misses in a row". The website's "in last N+2" was
//                         invented for any streak shorter than 3.
//   Contrarian King card  "N contrarian wins". The website printed wins as a
//                         share of matches and called it "% picks against
//                         consensus", which it is not.
//   Climber / Faller      "Up N places", no "this matchday": a rank change spans
//                         one scoring run, which is not always one matchday.
//   Bracket picker        no awards. Its entries have no stats rows.
//   League pools          no awards, in any mode. The league engine writes no
//                         stats rows either.
//
// ⚠ PURE AND CLIENT-SAFE. The website runs this in the browser on purpose: its
// board takes live ranks and stats mid-match (`PoolDetail` merges `/live` and
// the leaderboard broadcast), and awards worked out once on the server would
// lag behind the rows they sit on. Same code, same answer, at the right moment.
// Do not import anything server-only here.
//
// ⚠ NAMES ARE NOT DECIDED HERE. Each surface already has its own rule for what
// to call an entry (the website switches on multi-entry pools; the app uses the
// entry name, else the member's name) and its awards must match its own rows.
// This file returns entry ids; the caller names them.
// =============================================================

export type AwardStreak = { type: 'hot' | 'cold' | 'none'; length: number }

/** The stored stats an award reads. Null means the entry has no stats row. */
export type AwardStats = {
  contrarian_wins: number
  crowd_agreement_pct: number
  total_completed: number
  exact_count: number
  current_streak: AwardStreak
}

/** One leaderboard row, as the rules need it. Pass rows in LEADERBOARD ORDER. */
export type AwardCandidate = {
  entry_id: string
  current_rank: number | null
  previous_rank: number | null
  stats: AwardStats | null
}

export type PoolAwardType = 'mvp' | 'contrarian' | 'crowd' | 'hot' | 'cold' | 'sharpshooter'

/** A chip on a leaderboard row. */
export type PoolAwardResult = { type: PoolAwardType; label: string; entry_id: string }

export type PoolSuperlativeType =
  | 'hot'
  | 'cold'
  | 'contrarian'
  | 'crowd'
  | 'sharpshooter'
  | 'climber'
  | 'faller'

/** A card under the leaderboard. */
export type PoolSuperlativeResult = {
  type: PoolSuperlativeType
  title: string
  entry_id: string
  detail: string
}

export type PoolAwardsResult = {
  awards: PoolAwardResult[]
  superlatives: PoolSuperlativeResult[]
}

/** Streak length a chip needs. The cards show a shorter streak. */
export const STREAK_CHIP_MIN = 3
/** Streak length a "Hottest Right Now" or "Ice Cold" card needs. */
export const STREAK_CARD_MIN = 2
/** Finished matches before an entry can be the Crowd Follower. */
export const CROWD_MIN_COMPLETED = 3

const NONE: PoolAwardsResult = { awards: [], superlatives: [] }

/**
 * Whether a pool has awards at all. False for a bracket picker pool and for every
 * league pool, in any mode.
 *
 * ⚠ `isLeague` must come from `league_season_id`, as everywhere else: two
 * production pools carry a season with a NULL `league_mode`.
 */
export function poolHasAwards(pool: { predictionMode: string | null | undefined; isLeague: boolean }): boolean {
  if (pool.isLeague) return false
  if (pool.predictionMode === 'bracket_picker') return false
  return true
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * The first entry with the largest positive value. Ties keep the earlier entry,
 * which is the better leaderboard place because the caller passes rows in order.
 */
function best(
  entries: AwardCandidate[],
  value: (e: AwardCandidate) => number | null,
): { entry: AwardCandidate; value: number } | null {
  let out: { entry: AwardCandidate; value: number } | null = null
  for (const e of entries) {
    const v = value(e)
    if (v == null || v <= 0) continue
    if (!out || v > out.value) out = { entry: e, value: v }
  }
  return out
}

const streakOf = (e: AwardCandidate, type: 'hot' | 'cold') =>
  e.stats && e.stats.current_streak.type === type ? e.stats.current_streak.length : null

/** Places gained since the last scoring run (negative = fell). Null without both ranks. */
const movementOf = (e: AwardCandidate) =>
  e.current_rank != null && e.previous_rank != null ? e.previous_rank - e.current_rank : null

/**
 * The pool's award chips and superlative cards.
 *
 * `entries` must be in leaderboard order (rank, then points): MVP is the first
 * row and every tie goes to the earlier row. Call `poolHasAwards` first; this
 * function does not know which game the pool plays.
 */
export function computePoolAwards(entries: AwardCandidate[]): PoolAwardsResult {
  if (entries.length === 0) return NONE

  const contrarian = best(entries, (e) => e.stats?.contrarian_wins ?? null)
  const crowd = best(entries, (e) =>
    e.stats && e.stats.total_completed >= CROWD_MIN_COMPLETED ? e.stats.crowd_agreement_pct : null,
  )
  const sharpshooter = best(entries, (e) => e.stats?.exact_count ?? null)
  const hot = best(entries, (e) => streakOf(e, 'hot'))
  const cold = best(entries, (e) => streakOf(e, 'cold'))
  const climber = best(entries, (e) => movementOf(e))
  const faller = best(entries, (e) => {
    const m = movementOf(e)
    return m == null ? null : -m
  })

  const awards: PoolAwardResult[] = [{ type: 'mvp', label: 'MVP', entry_id: entries[0].entry_id }]
  if (contrarian) awards.push({ type: 'contrarian', label: 'Contrarian King', entry_id: contrarian.entry.entry_id })
  if (crowd) awards.push({ type: 'crowd', label: 'Crowd Follower', entry_id: crowd.entry.entry_id })
  if (hot && hot.value >= STREAK_CHIP_MIN) {
    awards.push({ type: 'hot', label: `On Fire (${hot.value})`, entry_id: hot.entry.entry_id })
  }
  if (cold && cold.value >= STREAK_CHIP_MIN) {
    awards.push({ type: 'cold', label: `Ice Cold (${cold.value})`, entry_id: cold.entry.entry_id })
  }
  if (sharpshooter) awards.push({ type: 'sharpshooter', label: 'Sharpshooter', entry_id: sharpshooter.entry.entry_id })

  const superlatives: PoolSuperlativeResult[] = []
  if (hot && hot.value >= STREAK_CARD_MIN) {
    superlatives.push({
      type: 'hot',
      title: 'Hottest Right Now',
      entry_id: hot.entry.entry_id,
      detail: `${hot.value}-match win streak`,
    })
  }
  if (cold && cold.value >= STREAK_CARD_MIN) {
    superlatives.push({
      type: 'cold',
      title: 'Ice Cold',
      entry_id: cold.entry.entry_id,
      detail: `${cold.value} misses in a row`,
    })
  }
  if (contrarian) {
    superlatives.push({
      type: 'contrarian',
      title: 'Contrarian King',
      entry_id: contrarian.entry.entry_id,
      detail: plural(contrarian.value, 'contrarian win', 'contrarian wins'),
    })
  }
  if (crowd) {
    superlatives.push({
      type: 'crowd',
      title: 'Crowd Follower',
      entry_id: crowd.entry.entry_id,
      detail: `${Math.round(crowd.value)}% consensus picks`,
    })
  }
  if (sharpshooter) {
    superlatives.push({
      type: 'sharpshooter',
      title: 'Sharpshooter',
      entry_id: sharpshooter.entry.entry_id,
      detail: plural(sharpshooter.value, 'exact score', 'exact scores'),
    })
  }
  if (climber) {
    superlatives.push({
      type: 'climber',
      title: 'Biggest Climber',
      entry_id: climber.entry.entry_id,
      detail: `Up ${plural(climber.value, 'place', 'places')}`,
    })
  }
  if (faller) {
    superlatives.push({
      type: 'faller',
      title: 'Biggest Faller',
      entry_id: faller.entry.entry_id,
      detail: `Down ${plural(faller.value, 'place', 'places')}`,
    })
  }

  return { awards, superlatives }
}
