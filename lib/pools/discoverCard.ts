// =============================================================
// WHAT A DISCOVER CARD TELLS SOMEONE DECIDING WHETHER TO JOIN — the website's copy
// =============================================================
// ⚠ THE APP'S RULES, RESTATED. `mobile/lib/discoverCard.ts` is the other copy (the app cannot import
// lib/), and `__tests__/discoverMirror.guard.test.ts` runs both on the same pools and fails if their
// answers differ. Change one, change the other. Until 2026-12-24 the website had no copy at all: its
// Discover card showed the season's LAST kick-off (30 May) where the app shows when picks lock.
//
// Players · Matchweek · Picks lock. "Open" is the first matchweek whose lock has not passed — derived,
// never stored — so the card shows the week you would play next and counts down to THAT week's lock.
//
// PURE, and safe in the browser: the countdown and "since" are the reader's own clock and calendar.
// =============================================================

import { isLeaguePoolMode, LEAGUE_MODES, type LeagueMode } from '@/lib/design/poolMode'
import type { BracketPredictionMode } from '@/lib/predictionMode'

const isLeague = (mode: string | null) => mode != null && isLeaguePoolMode(mode)

/** One `league_matchweeks` row, as Discover reads it. */
export type MatchweekRow = {
  season_id: string
  matchweek_number: number
  lock_at: string | null
  first_kickoff_at?: string | null
  fixture_count?: number | null
}

/** Where one league season is, for every pool playing it. */
export type SeasonClock = {
  /** The matchweek a joiner would pick in next, or null once the season is over. */
  openMatchweek: number | null
  openLockAt: string | null
  /** How many matches the open week has — "all 10 Premier League matches". */
  openFixtureCount: number | null
  /**
   * Minutes between the open week's lock and its first kick-off. Read, not
   * assumed: migration 101 made it 60 from matchweek 3 on, and 0 before.
   */
  openLockLeadMinutes: number | null
  total: number
  /** Every matchweek's lock, for a pool that starts later than the open one. */
  lockAt: Record<number, string | null>
}

/** One clock per season, from all of their matchweeks. */
export function seasonClocks(rows: MatchweekRow[], now: Date): Map<string, SeasonClock> {
  const bySeason = new Map<string, MatchweekRow[]>()
  for (const r of rows) {
    const list = bySeason.get(r.season_id) ?? []
    list.push(r)
    bySeason.set(r.season_id, list)
  }
  const out = new Map<string, SeasonClock>()
  for (const [seasonId, list] of bySeason) {
    list.sort((a, b) => a.matchweek_number - b.matchweek_number)
    const open = list.find((r) => r.lock_at != null && new Date(r.lock_at).getTime() > now.getTime()) ?? null
    const lead =
      open?.lock_at && open.first_kickoff_at
        ? Math.round((new Date(open.first_kickoff_at).getTime() - new Date(open.lock_at).getTime()) / 60_000)
        : null
    out.set(seasonId, {
      openMatchweek: open?.matchweek_number ?? null,
      openLockAt: open?.lock_at ?? null,
      openFixtureCount: open?.fixture_count ?? null,
      openLockLeadMinutes: lead,
      total: list.reduce((max, r) => Math.max(max, r.matchweek_number), 0),
      lockAt: Object.fromEntries(list.map((r) => [r.matchweek_number, r.lock_at])),
    })
  }
  return out
}

export type CardPool = {
  predictionMode: string | null
  leagueMode: string | null
  /** `pools.league_start_matchweek` — a pool can start later than the open matchweek. */
  leagueStartMatchweek: number | null
  /** Predict the Table's one deadline. */
  leagueTableLockAt: string | null
  /** A World Cup pool's deadline. ⚠ On a league pool this is the season's LAST kickoff — never shown. */
  predictionDeadline: string | null
}

export type DiscoverCardFacts = {
  /** Null for a tournament pool, and for a league season with nothing left to pick. */
  matchweek: { current: number; total: number; startsAt: number | null } | null
  /** When a joiner's next picks lock, or null if nothing is waiting to be picked. */
  lockAt: string | null
}

export function discoverCardFacts(pool: CardPool, clock: SeasonClock | null, now: Date): DiscoverCardFacts {
  const future = (iso: string | null) => (iso && new Date(iso).getTime() > now.getTime() ? iso : null)

  if (!isLeague(pool.predictionMode)) {
    return { matchweek: null, lockAt: future(pool.predictionDeadline) }
  }
  if (!clock || clock.openMatchweek == null) return { matchweek: null, lockAt: null }

  const startsAt =
    pool.leagueStartMatchweek != null && pool.leagueStartMatchweek > clock.openMatchweek
      ? pool.leagueStartMatchweek
      : null

  const matchweek = { current: clock.openMatchweek, total: clock.total, startsAt }

  // Predict the Table is one decision with its own deadline, not a weekly lock.
  if (pool.leagueMode === 'table') return { matchweek, lockAt: future(pool.leagueTableLockAt) }

  const lockAt = startsAt != null ? future(clock.lockAt[startsAt] ?? null) : clock.openLockAt
  return { matchweek, lockAt }
}

/**
 * "45m", "14h", "3d". `soon` under a day — the card tints it.
 *
 * ⚠ THE URGENCY IS THE FIXTURE'S, NOT OURS: the lock is the first kickoff of
 * the matchweek. Nothing here invents a deadline (gate 5).
 */
export function formatCountdown(lockAt: string | null, now: Date): { text: string; soon: boolean } | null {
  if (!lockAt) return null
  const ms = new Date(lockAt).getTime() - now.getTime()
  if (ms <= 0) return null
  const minutes = Math.floor(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  const soon = hours < 24
  if (hours < 1) return { text: `${Math.max(1, minutes)}m`, soon }
  if (hours < 48) return { text: `${hours}h`, soon }
  return { text: `${Math.floor(hours / 24)}d`, soon }
}

/**
 * How much a pool asks of you each week — only the two games with weekly score
 * picks have a style; everything else is null.
 *
 * ⚠ NULL `league_depth` IS 'scores': the picker draws score steppers for
 * anything that is not 'results' (three production pools carry NULL, and both
 * public pools on 2026-10-09 did).
 */
export type PredictionStyle = 'results' | 'scores'

export function predictionStyleOf(pool: {
  predictionMode: string | null
  leagueMode: string | null
  leagueDepth: string | null
}): PredictionStyle | null {
  if (!isLeague(pool.predictionMode)) return null
  if (pool.leagueMode !== null && pool.leagueMode !== 'pickem' && pool.leagueMode !== 'showdown') return null
  return pool.leagueDepth === 'results' ? 'results' : 'scores'
}

export const PREDICTION_STYLE_LABEL: Record<PredictionStyle, string> = {
  results: 'Pick a winner',
  scores: 'Predict the score',
}

/** "26 Aug", in the reader's own calendar. */
export function formatSince(iso: string): string {
  const d = new Date(iso)
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]
  return `${d.getDate()} ${month}`
}

/** The seven games a pool can be. */
export type PoolType = LeagueMode | BracketPredictionMode

/**
 * Which game a pool is playing, or null for a mode nothing here knows. A league pool with a NULL
 * `leagueMode` reads as Pick'em, as in the app (`poolTypeOf`, mobile/lib/poolsFilter.ts).
 */
export function poolTypeOf(pool: { predictionMode: string | null; leagueMode: string | null }): PoolType | null {
  const mode = pool.predictionMode
  if (isLeague(mode)) {
    return (LEAGUE_MODES as readonly string[]).includes(pool.leagueMode ?? '') ? (pool.leagueMode as LeagueMode) : 'pickem'
  }
  return mode === 'full_tournament' || mode === 'progressive' || mode === 'bracket_picker' ? mode : null
}
