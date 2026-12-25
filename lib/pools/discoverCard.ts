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

/** Predict the Table's prices and bands, with the engine's own defaults already applied. */
export type TableFacts = {
  clubs: number | null
  /** 'headline_only' pools pay for the bands alone. */
  bandsOnly: boolean
  exact: number
  step: number
  champion: number
  top: number
  topSet: number
  /** Null where the competition has no such places. */
  europa: number | null
  conference: number | null
  relegation: number
  topN: number
  relegationN: number
}

/**
 * Where a public pool's game has got to, for someone who is not in it — migration 222's
 * `public_pool_game_facts` (and, on the invite page, 223's `pool_game_facts`, which answers for private
 * pools too). A pool has the part its game has. The card and the preview say less without it, never something wrong.
 */
export type GameFacts = {
  /** Last Man Standing's open round. `lockAt` is its first lock: after that, joining means the next round. */
  round?: { number: number; startsAt: number; lockAt: string | null; entries: number; standing: number }
  /** Showdown: the first matchweek whose pairs are not drawn yet. */
  firstDuel?: number
  /** A round-by-round cup: the stage taking picks now. */
  stage?: { key: string; lockAt: string | null }
  table?: TableFacts
}

/** The games with facts only the server can read. The others never ask for them. */
export function hasGameFacts(predictionMode: string | null, leagueMode: string | null): boolean {
  if (predictionMode === 'progressive') return true
  return isLeague(predictionMode) && (leagueMode === 'last_man_standing' || leagueMode === 'showdown' || leagueMode === 'table')
}

/** A cup's stages: the card's word, the sentence's, and the points card's. */
export const STAGES = [
  { key: 'group', short: 'Groups', phrase: 'the group stage', label: 'Group stage' },
  { key: 'round_32', short: 'Last 32', phrase: 'the last 32', label: 'Last 32' },
  { key: 'round_16', short: 'Last 16', phrase: 'the last 16', label: 'Last 16' },
  { key: 'quarter_final', short: 'Quarters', phrase: 'the quarter-finals', label: 'Quarter-finals' },
  { key: 'semi_final', short: 'Semis', phrase: 'the semi-finals', label: 'Semi-finals' },
  { key: 'third_place', short: '3rd place', phrase: 'the third place match', label: 'Third place' },
  { key: 'final', short: 'Final', phrase: 'the final', label: 'Final' },
] as const

export type CardPool = {
  predictionMode: string | null
  leagueMode: string | null
  /** `pools.league_start_matchweek` — a pool can start later than the open matchweek. */
  leagueStartMatchweek: number | null
  /** Predict the Table's one deadline. */
  leagueTableLockAt: string | null
  /** A World Cup pool's deadline. ⚠ On a league pool this is the season's LAST kickoff — never shown. */
  predictionDeadline: string | null
  /** Migration 222's facts about this pool's game. */
  gameFacts?: GameFacts | null
}

export type DiscoverCardFacts = {
  /** Null for a tournament pool, and for a league season with nothing left to pick. */
  matchweek: { current: number; total: number; startsAt: number | null } | null
  /** When a joiner's next picks lock, or null if nothing is waiting to be picked. */
  lockAt: string | null
}

/**
 * Last Man Standing: the open round, and the one a joiner would play.
 *
 * ⚠ THE SAME TEST THE DATABASE MAKES (`lms_entry_joins_open_round`, 212): once the round's first
 * matchweek has locked, a new entry waits for the next round.
 */
export function openRound(
  pool: CardPool,
  now: Date,
): { number: number; joins: number; startsAt: number; underWay: boolean; entries: number; standing: number } | null {
  const round = pool.leagueMode === 'last_man_standing' ? pool.gameFacts?.round : null
  if (!round) return null
  const underWay = round.lockAt != null && new Date(round.lockAt).getTime() <= now.getTime()
  return {
    number: round.number,
    joins: underWay ? round.number + 1 : round.number,
    startsAt: round.startsAt,
    underWay,
    entries: round.entries,
    standing: round.standing,
  }
}

/** The stage a round-by-round cup is taking picks for, or null when it does not say. */
export function stageOf(pool: CardPool) {
  const key = pool.predictionMode === 'progressive' ? pool.gameFacts?.stage?.key : null
  return STAGES.find((s) => s.key === key) ?? null
}

export function discoverCardFacts(pool: CardPool, clock: SeasonClock | null, now: Date): DiscoverCardFacts {
  const future = (iso: string | null) => (iso && new Date(iso).getTime() > now.getTime() ? iso : null)

  if (!isLeague(pool.predictionMode)) {
    // A round-by-round cup locks one stage at a time.
    const stage = stageOf(pool) ? pool.gameFacts?.stage : null
    return { matchweek: null, lockAt: future(stage ? stage.lockAt : pool.predictionDeadline) }
  }
  if (!clock || clock.openMatchweek == null) {
    // The table's deadline is the pool's own, whatever the season's dates say.
    return { matchweek: null, lockAt: pool.leagueMode === 'table' ? future(pool.leagueTableLockAt) : null }
  }

  const startsAt =
    pool.leagueStartMatchweek != null && pool.leagueStartMatchweek > clock.openMatchweek
      ? pool.leagueStartMatchweek
      : null

  const matchweek = { current: clock.openMatchweek, total: clock.total, startsAt }

  // Predict the Table is one decision with its own deadline, not a weekly lock.
  if (pool.leagueMode === 'table') return { matchweek, lockAt: future(pool.leagueTableLockAt) }

  // A running round takes no new picks from a joiner; one that has not started locks at its first week.
  const round = openRound(pool, now)
  if (round) return { matchweek, lockAt: round.underWay ? null : future(pool.gameFacts?.round?.lockAt ?? null) }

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

/** One number on the card's strip. */
export type DiscoverCell = { value: string; label: string; soon?: boolean }

/** "7 of 12", or "104/192" once the words would not fit a phone's strip. */
const outOf = (n: number, total: number) => (total > 99 ? `${n}/${total}` : `${n} of ${total}`)

/**
 * The strip, per game (Ryan, 2026-12-24). Pick'em's three numbers are everyone's start; a game changes
 * the ones that would mislead a joiner: which duel is their first, which round they would play, which
 * stage a cup has reached, and Predict the Table's one deadline.
 */
export function discoverCells(
  pool: CardPool & { memberCount: number; seasonClock: SeasonClock | null },
  now: Date,
): DiscoverCell[] {
  const facts = discoverCardFacts(pool, pool.seasonClock, now)
  const countdown = formatCountdown(facts.lockAt, now)
  const players = { value: String(pool.memberCount), label: pool.memberCount === 1 ? 'Player' : 'Players' }
  const lock = (label: string): DiscoverCell[] =>
    countdown ? [{ value: countdown.text, label, soon: countdown.soon }] : []

  if (isLeague(pool.predictionMode) && pool.leagueMode === 'table') {
    const closed = pool.leagueTableLockAt != null && new Date(pool.leagueTableLockAt).getTime() <= now.getTime()
    return [players, ...(closed ? [{ value: 'Closed', label: 'Table' }] : lock('Table locks'))]
  }

  const round = openRound(pool, now)
  if (round) {
    const number = { value: String(round.number), label: 'Round' }
    if (!round.underWay) return [players, number, ...lock('Picks lock')]
    // No "You join" once the season has no matchweek left for another round to start in.
    const joins = facts.matchweek ? [{ value: `Round ${round.joins}`, label: 'You join' }] : []
    return [round.entries > 0 ? { value: outOf(round.standing, round.entries), label: 'Still in' } : players, number, ...joins]
  }

  const stage = stageOf(pool)
  if (stage) return [players, { value: stage.short, label: 'Stage' }, ...lock('Picks lock')]

  if (pool.leagueMode === 'showdown' && pool.gameFacts?.firstDuel != null && facts.matchweek) {
    return [players, { value: `MW${pool.gameFacts.firstDuel}`, label: 'First duel' }, ...lock('Picks lock')]
  }

  if (!facts.matchweek) return [players, ...lock('Picks lock')]
  // A pool that starts later than the open week says so, rather than implying you would be picking now.
  const { current, startsAt, total } = facts.matchweek
  return [
    players,
    { value: `${startsAt ?? current}/${total}`, label: startsAt != null ? 'Starts' : 'Matchweek' },
    ...lock('Picks lock'),
  ]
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

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * "26 Aug", in the reader's own calendar. `timeZone` is for a page the server draws first (the invite):
 * it names the visitor's zone, so the server and the browser agree on the day (lib/viewerClock.ts).
 */
export function formatSince(iso: string, timeZone: string | null = null): string {
  const d = new Date(iso)
  if (!timeZone) return `${d.getDate()} ${MONTHS[d.getMonth()]}`
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, month: 'numeric', day: 'numeric' }).formatToParts(d)
  const part = (type: 'month' | 'day') => Number(parts.find((p) => p.type === type)?.value)
  return `${part('day')} ${MONTHS[part('month') - 1]}`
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
