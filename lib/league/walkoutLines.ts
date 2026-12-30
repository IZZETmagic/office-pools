// =============================================================
// The walk-out's announcer lines — three sentences about the red corner
// =============================================================
// The Showdown walk-out introduces your opponent with three lines, one at a
// time, before the hit reveals who they are:
//
//   1. who they are        — one habit, from the scouting report
//   2. how they are going  — your history together, form, or their record
//   3. where they stand    — the giveaway, always last
//
// This file is the approved line bank as code:
// drafts/2026-12-16_showdown_walkout_review/line-bank.md (Ryan, 2026-12-19).
// A wording changes there first, then here.
//
// ## ⚠⚠ NO DICE
//
// Facts pick the line type and the MATCHWEEK NUMBER picks the wording
// (`matchweek % count`). Nothing is random, so one duel reads the same on the
// website, in the app, on a replay and in a screenshot in Banter — the call
// `describeDossier` makes for the same reason. It is also gate 5: the only
// uncertainty is the football's.
//
// ## ⚠⚠ NEVER THE OPPONENT'S NAME
//
// All three lines play BEFORE the hit, which is where the name lands. A line
// that names them spoils the reveal it is building up to, so it is always
// "they" — and this function is never given a name to leak.
//
// ## ⚠ NEUTRAL OR FLATTERING, AND IT NEVER PREDICTS
//
// The scouting report's blind spot ("has an Arsenal problem"), missed picks
// and hit rate are not read here; they stay behind the Scout button. Every
// line reports what happened — the scouting rule — and none is a tip.
//
// ## ⚠ THE SAME THRESHOLDS AS THE SCOUT CARD
//
// Line 1's first seven habits use `describeDossier`'s own comparisons, written
// the same way, so the walk-out can never call somebody an optimist that the
// Scout card two taps away does not.
//
// ⚠ PURE: no client, no DB, no network, no react-native. The caller reads; this
// writes sentences. Inside the root vitest runner's reach.
// =============================================================

import { MIN_RATE_SAMPLE, type OpponentDossier } from '@/lib/scouting/opponent'
import { resultOf, type DuelResult } from './duelPoints'
import { buildDuelRecords, type DuelFormResult } from './duelRecord'
import type { DuelRow } from './duels'

/** What the opponent has done outside this pool, as counts only — never which pools. */
export type WalkoutCareer = {
  /** Pools they are in besides this one, any competition. 0 = new to SportPool. */
  otherPools: number
  /** Of those, league pools (`league_season_id` set). 0 = their first league season. */
  otherLeaguePools: number
  /** Have they had a settled duel in another Showdown pool? */
  showdownBefore: boolean
}

export type WalkoutLinesInput = {
  /** The duel's matchweek. Picks the wording, and nothing else. */
  matchweek: number
  viewerEntry: string
  opponentEntry: string
  /**
   * The OPPONENT's scouting report, merged across scopes by
   * `mergeDossierScopes` so the habits are lifetime and `exactCount` is this
   * pool's.
   *
   * ⚠⚠ BUILT FROM `readOpponentPicks` AND NOTHING ELSE. It is the one read that
   * cannot see a matchweek before its lock; a dossier over live picks would
   * announce this week's sealed picks on the big screen.
   */
  dossier: OpponentDossier
  /**
   * This pool's duels, as the viewer may see them — a sealed week is withheld
   * by migration 116 and is simply not here.
   */
  duels: DuelRow[]
  /**
   * Pick points per entry in this pool's most recently SETTLED matchweek
   * (`league_matchweek_points.totals`), or null before any has settled.
   *
   * ⚠ MOST RECENTLY SETTLED, NOT HIGHEST-NUMBERED. Rounds are played out of
   * numerical order; `duelRecord.ts` has the measurement.
   */
  lastSettledTotals: Map<string, number> | null
  /**
   * The opponent's place, read from the standings
   * (`league_entry_totals.final_rank`, via `readEntryTotals`) — the same
   * column the walk-out's tape shows in its STANDING row.
   * ⚠ NEVER WORKED OUT FROM POINTS here or by the caller — the standings rule.
   */
  rank: number | null
  career: WalkoutCareer
}

export type Line1Kind =
  | 'draws_often' | 'draws_rarely' | 'draws_less'
  | 'goals_lots' | 'goals_few'
  | 'home_side' | 'away_side'
  | 'favourite_score' | 'never_nil' | 'one_club' | 'against_crowd'
  | 'no_clear_habit' | 'unknown_quantity' | 'first_league_season' | 'new_to_sportpool'

export type Line2Kind =
  | 'rematch' | 'winning_run' | 'unbeaten_run' | 'top_score' | 'exact_scores'
  | 'record' | 'debut' | 'first_fight'

export type Line3Kind = 'level_start' | 'leader' | 'place' | 'unranked'

export type WalkoutLines = {
  /** Finished strings, ready for the Rive text slots. See `finishLine`. */
  lines: [string, string, string]
  kinds: [Line1Kind, Line2Kind, Line3Kind]
}

/**
 * Every wording, by line and type. Placeholders are facts only: {score},
 * {club}, {n}, {backed}, {seen}, {round}, {place}.
 *
 * ⚠ AT LEAST TWO PER TYPE, so a type that fires two weeks running never says
 * the same words twice. The record is the exception and is not in here: one
 * wording per shape (`recordLine`), because its numbers change every week.
 */
export const WALKOUT_WORDINGS = {
  line1: {
    draws_often: ['Sees draws everywhere', 'Never afraid to call a draw', 'Calls more draws than the league produces'],
    draws_rarely: ['Almost never calls a draw', 'Rarely sits on the fence'],
    draws_less: ['Calls fewer draws than the league produces', 'Under-calls the draw'],
    goals_lots: ['A high-scoring optimist', 'Expects goals, and plenty of them', 'Predicts more goals than the league scores'],
    goals_few: ['A cautious, low-scoring picker', 'Keeps the scores tight', 'Expects fewer goals than the league scores'],
    home_side: ['Backs the home side', 'A great believer in home advantage'],
    away_side: ['Distrusts home advantage', 'Happy to back the away side'],
    favourite_score: ['Goes {score} more than any other score', 'Favourite score: {score}', 'Their go-to score is {score}'],
    never_nil: ['Has never predicted a 0–0', 'Not a single 0–0 predicted, ever'],
    // ⚠ "x of y" IN FIGURES, the one exception to words-for-one-to-nine:
    // "in nine of 10" reads as a typo.
    one_club: ['{club} loyalist', 'Backed {club} in {backed} of {seen}'],
    against_crowd: ['Goes against the crowd, and gets it right', 'Happy to go against the crowd'],
    // ⚠ NOT IN THE APPROVED BANK (added 2026-12-19, flagged to Ryan): enough
    // picks to read, and nothing in them past a threshold. The bank had no line
    // for an ordinary picker.
    no_clear_habit: ['Gives nothing away', 'No obvious habits'],
    unknown_quantity: ['An unknown quantity', 'Hard to read so far'],
    first_league_season: ['New to league pools', 'First league season with us'],
    new_to_sportpool: ['New to SportPool', 'Brand new to SportPool'],
  },
  line2: {
    rematch_won: ['Rematch — you took round one', 'Round two — you won the first'],
    rematch_lost: ['Rematch — they took round one', 'Round two — they won the first'],
    rematch_tied: ['Rematch — round one was a tie', 'Round two — the first ended level'],
    // ⚠ NOT IN THE APPROVED BANK (added 2026-12-19, flagged to Ryan): round
    // three and later. A round-robin comes round every n − 1 matchweeks, so a
    // 10-member pool meets four times in 38 and a 3-member pool nineteen.
    again_won: ['Rematch — you took the last one', 'Round {round} — you won the last one'],
    again_lost: ['Rematch — they took the last one', 'Round {round} — they won the last one'],
    again_tied: ['Rematch — the last one was a tie', 'Round {round} — the last one ended level'],
    winning_run: ['{n} wins on the bounce', 'Won their last {n}', '{n} straight wins'],
    unbeaten_run: ['Unbeaten in {n}', '{n} without defeat'],
    top_score: ['Top score in the pool last matchweek', 'Best matchweek in the pool last time out'],
    exact_scores: ['{n} exact scores this season', 'Has nailed {n} exact scores'],
    debut: ['Making their Showdown debut', 'A Showdown debutant'],
    first_fight: ['First fight of the season', 'Back for another season'],
  },
  line3: {
    level_start: ['Everyone starts level', 'All square at the start', "Nobody's ahead yet"],
    leader: ['Comes in top of the pool', 'Fighting out of 1st place', 'The pool leader'],
    place: ['Fighting out of {place} place', 'Comes in from {place}', 'Sitting {place} in the pool'],
    // ⚠ NOT IN THE APPROVED BANK (added 2026-12-19, flagged to Ryan): duels have
    // settled but the standings hold no place for them (an entry that never
    // picked has no totals row). "Everyone starts level" would be false.
    unranked: ['Not on the board yet', 'Yet to be ranked'],
  },
} as const satisfies Record<string, Record<string, readonly string[]>>

// ---- the thresholds -----------------------------------------------------------
// The first four are `describeDossier`'s, live on the Scout card. The rest are
// new with the walk-out (decision 3, Ryan 2026-12-19).

const DRAW_GAP = 12        // percentage points either side of the league's draws
const DRAW_ALMOST_NEVER = 10 // % — "almost never" needs a low absolute, not just a gap
const GOALS_GAP = 0.2      // goals a game either side of what the league scored
const HOME_GAP = 10        // percentage points either side of the league's home wins
const FAVOURITE_SHARE = 20 // % of their scorelines on one score
const NEVER_NIL_PICKS = 20 // scorelines, none of them 0–0
const CLUB_SHARE = 0.8     // of a club's games, backed to win
const CLUB_MIN_GAMES = 5
const CROWD_AGAINST = 25   // % of picks against the platform's majority
const CROWD_RIGHT = 50     // % of those right
const RUN_MIN = 3          // duels in a winning or unbeaten run
const EXACT_MIN = 3        // exact scores this season

// ---- the function ---------------------------------------------------------------

export function walkoutLines(i: WalkoutLinesInput): WalkoutLines {
  const [l1Kind, l1Text] = lineOne(i)
  const [l2Kind, l2Text] = lineTwo(i)
  const [l3Kind, l3Text] = lineThree(i)
  return {
    lines: [finishLine(l1Text), finishLine(l2Text), finishLine(l3Text)],
    kinds: [l1Kind, l2Kind, l3Kind],
  }
}

/** One of a type's wordings, by matchweek. */
function pick(wordings: readonly string[], matchweek: number): string {
  const n = wordings.length
  return wordings[((matchweek % n) + n) % n]
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole)
}

/** One to nine in words, 10 and up in figures. */
export function numberWord(n: number): string {
  return ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] ?? String(n)
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  switch (n % 10) {
    case 1: return `${n}st`
    case 2: return `${n}nd`
    case 3: return `${n}rd`
    default: return `${n}th`
  }
}

// ---- line 1 ---------------------------------------------------------------------

type Habit = { kind: Line1Kind; strength: number; values?: Record<string, string> }

function lineOne(i: WalkoutLinesInput): [Line1Kind, string] {
  const words = WALKOUT_WORDINGS.line1
  const best = strongestHabit(i.dossier)
  if (best) return [best.kind, fill(pick(words[best.kind], i.matchweek), best.values ?? {})]

  // Nothing past a threshold. What that means depends on how much there was to read.
  const sample = i.dossier.lifetime?.picks ?? i.dossier.picks
  const kind: Line1Kind =
    sample >= MIN_RATE_SAMPLE ? 'no_clear_habit'
    : i.career.otherPools === 0 ? 'new_to_sportpool'
    : i.career.otherLeaguePools === 0 ? 'first_league_season'
    : 'unknown_quantity'
  return [kind, pick(words[kind], i.matchweek)]
}

/**
 * The habit furthest past its own threshold, as a multiple of it — so a draw
 * gap of 24 points (2.0 × 12) beats a home lean of 12 (1.2 × 10). A tie goes to
 * the earlier habit in this list.
 *
 * ⚠ EVERY RATE IS READ THROUGH `pct`, which is null below `MIN_RATE_SAMPLE`.
 * That null is the floor: no habit is claimed over four picks.
 */
function strongestHabit(d: OpponentDossier): Habit | null {
  const out: Habit[] = []
  const fp = d.fingerprint
  const base = d.baseline

  // ---- the draw — `describeDossier`'s comparison, both directions -------------
  const theirDraw = fp.theirDrawRate.pct
  const realDraw = base.drawRate.pct
  if (theirDraw !== null && realDraw !== null) {
    if (theirDraw - realDraw >= DRAW_GAP) {
      out.push({ kind: 'draws_often', strength: (theirDraw - realDraw) / DRAW_GAP })
    } else if (realDraw - theirDraw >= DRAW_GAP) {
      out.push({
        kind: theirDraw <= DRAW_ALMOST_NEVER ? 'draws_rarely' : 'draws_less',
        strength: (realDraw - theirDraw) / DRAW_GAP,
      })
    }
  }

  // ---- goals — Scores histories only (null otherwise) ------------------------------
  // ⚠ WRITTEN EXACTLY AS `describeDossier` WRITES IT, float edge and all: both
  // figures are rounded to tenths, so 2.9 − 2.7 is 0.19999… and misses the bar
  // there. Matching it means the two never disagree; fixing it is one change in
  // both places, not a quiet difference in one.
  const theirs = fp.goalsPerPrediction
  const league = base.goalsPerGame
  if (theirs !== null && league !== null && base.played >= MIN_RATE_SAMPLE) {
    if (theirs - league >= GOALS_GAP) out.push({ kind: 'goals_lots', strength: (theirs - league) / GOALS_GAP })
    else if (league - theirs >= GOALS_GAP) out.push({ kind: 'goals_few', strength: (league - theirs) / GOALS_GAP })
  }

  // ---- the home side ---------------------------------------------------------------
  const theirHome = fp.theirHomeWinRate.pct
  const realHome = base.homeWinRate.pct
  if (theirHome !== null && realHome !== null) {
    if (theirHome - realHome >= HOME_GAP) out.push({ kind: 'home_side', strength: (theirHome - realHome) / HOME_GAP })
    else if (realHome - theirHome >= HOME_GAP) out.push({ kind: 'away_side', strength: (realHome - theirHome) / HOME_GAP })
  }

  // ---- scorelines: only a history that has them -------------------------------------
  // ⚠ `signature` IS NULL WITHOUT SCORELINES, and `share.of` is how many
  // scorelines there are — the denominator "never a 0–0" is claimed over.
  const sig = fp.signature
  if (fp.hasScorelines && sig) {
    if (sig.share.pct !== null && sig.share.pct >= FAVOURITE_SHARE) {
      out.push({ kind: 'favourite_score', strength: sig.share.pct / FAVOURITE_SHARE, values: { score: sig.score } })
    }
    if (!fp.hasPredictedNil && sig.share.of >= NEVER_NIL_PICKS) {
      out.push({ kind: 'never_nil', strength: sig.share.of / NEVER_NIL_PICKS })
    }
  }

  // ---- one club — the Scout card's own "most backed" -------------------------------
  const mb = d.mostBacked
  if (mb && mb.seen >= CLUB_MIN_GAMES && mb.backed / mb.seen >= CLUB_SHARE) {
    out.push({
      kind: 'one_club',
      strength: mb.backed / mb.seen / CLUB_SHARE,
      values: { club: mb.club.name, backed: String(mb.backed), seen: String(mb.seen) },
    })
  }

  // ---- against the crowd, and right — the weaker of the two bars is the strength ----
  const ct = d.contrarian
  if (ct && ct.against.pct !== null && ct.andRight.pct !== null
      && ct.against.pct >= CROWD_AGAINST && ct.andRight.pct >= CROWD_RIGHT) {
    out.push({
      kind: 'against_crowd',
      strength: Math.min(ct.against.pct / CROWD_AGAINST, ct.andRight.pct / CROWD_RIGHT),
    })
  }

  // ⚠ `reduce` keeps the FIRST on a tie, so equal strengths resolve by list order.
  return out.reduce<Habit | null>((a, b) => (a === null || b.strength > a.strength ? b : a), null)
}

// ---- line 2 ---------------------------------------------------------------------

function lineTwo(i: WalkoutLinesInput): [Line2Kind, string] {
  const words = WALKOUT_WORDINGS.line2
  const mw = i.matchweek

  // ---- 1. your history together comes first -------------------------------------
  const meetings = i.duels
    // ⚠ `none` is not a meeting: one of the two had left by then.
    .filter((d) => d.settled_at && d.entry_b !== null && d.result !== 'none' && (
      (d.entry_a === i.viewerEntry && d.entry_b === i.opponentEntry)
      || (d.entry_a === i.opponentEntry && d.entry_b === i.viewerEntry)))
    // ⚠ BY WHEN IT SETTLED, never by matchweek number — see `lastSettledTotals`.
    .sort((a, b) => (a.settled_at ?? '').localeCompare(b.settled_at ?? ''))
  const last = meetings[meetings.length - 1]
  if (last) {
    const outcome = viewerOutcome(resultOf(last.result, last.entry_a === i.viewerEntry ? 'a' : 'b'))
    const key = `${meetings.length === 1 ? 'rematch' : 'again'}_${outcome}` as const
    return ['rematch', fill(pick(words[key], mw), { round: numberWord(meetings.length + 1) })]
  }

  // ---- 2–3. runs, over results in the order they happened -----------------------
  const record = buildDuelRecords(i.duels).get(i.opponentEntry)
  // ⚠ A BYE NEITHER COUNTS NOR BREAKS A RUN — it is not a fight.
  const fights = (record?.form ?? []).filter((r): r is Exclude<DuelFormResult, 'bye'> => r !== 'bye')
  const wins = trailing(fights, (r) => r === 'won')
  if (wins >= RUN_MIN) return ['winning_run', fill(pick(words.winning_run, mw), { n: numberWord(wins) })]
  const unbeaten = trailing(fights, (r) => r !== 'lost')
  if (unbeaten >= RUN_MIN) return ['unbeaten_run', fill(pick(words.unbeaten_run, mw), { n: numberWord(unbeaten) })]

  // ---- 4. top score in the last settled matchweek, shared tops included --------
  const totals = i.lastSettledTotals
  const theirs = totals?.get(i.opponentEntry)
  if (totals && theirs !== undefined && theirs > 0 && theirs >= Math.max(...totals.values())) {
    return ['top_score', pick(words.top_score, mw)]
  }

  // ---- 5. exact scores in this pool ----------------------------------------------
  if (i.dossier.exactCount >= EXACT_MIN) {
    return ['exact_scores', fill(pick(words.exact_scores, mw), { n: numberWord(i.dossier.exactCount) })]
  }

  // ---- 6–7. the record, or the first fight --------------------------------------
  if (record && record.won + record.tied + record.lost > 0) return ['record', recordLine(record)]
  return i.career.showdownBefore
    ? ['first_fight', pick(words.first_fight, mw)]
    : ['debut', pick(words.debut, mw)]
}

/** The viewer's side of a meeting. A null result (no points) reads as a defeat, as `buildDuelRecords` does. */
function viewerOutcome(r: DuelResult | 'none' | null): 'won' | 'lost' | 'tied' {
  return r === 'won' ? 'won' : r === 'tied' ? 'tied' : 'lost'
}

/** How many of the most recent results in a row pass `test`. */
function trailing<T>(xs: readonly T[], test: (x: T) => boolean): number {
  let n = 0
  for (let k = xs.length - 1; k >= 0 && test(xs[k]); k--) n++
  return n
}

/**
 * The record in words, wins first, zeros left out.
 *
 * ⚠ DECISION 1 (Ryan, 2026-12-19): no wins and no ties is "Chasing a first
 * win", not a skipped line and not a count of defeats on its own.
 */
function recordLine(r: { won: number; tied: number; lost: number }): string {
  if (r.won === 0 && r.tied === 0) return 'Chasing a first win'
  if (r.tied === 0 && r.lost === 0) return `Perfect so far — ${numberWord(r.won)} from ${numberWord(r.won)}`
  const parts: string[] = []
  if (r.won) parts.push(`${numberWord(r.won)} ${r.won === 1 ? 'win' : 'wins'}`)
  if (r.tied) parts.push(`${numberWord(r.tied)} ${r.tied === 1 ? 'tie' : 'ties'}`)
  if (r.lost) parts.push(`${numberWord(r.lost)} ${r.lost === 1 ? 'defeat' : 'defeats'}`)
  return parts.join(', ')
}

// ---- line 3 ---------------------------------------------------------------------

function lineThree(i: WalkoutLinesInput): [Line3Kind, string] {
  const words = WALKOUT_WORDINGS.line3
  const mw = i.matchweek
  // Before the first settle nobody has a place, whatever a stale rank says.
  if (!i.duels.some((d) => d.settled_at)) return ['level_start', pick(words.level_start, mw)]
  if (i.rank === null) return ['unranked', pick(words.unranked, mw)]
  if (i.rank === 1) return ['leader', pick(words.leader, mw)]
  // ⚠ DECISION 2 (Ryan, 2026-12-19): the bottom place says its number like any
  // other. No wording says "last", "bottom" or "of 10".
  return ['place', fill(pick(words.place, mw), { place: ordinal(i.rank) })]
}

// ---- typography ------------------------------------------------------------------

const NBSP = ' '
/** WORD JOINER: invisible, and forbids a line break where it sits. */
const WJ = '⁠'

/**
 * Ready a line for the Rive text slot.
 *
 * - **A capital first letter,** for a line that opens on a number.
 * - **A word joiner after a dash inside a word.** Measured in the Rive file on
 *   2026-12-19: Rive breaks AFTER a dash, so "10–10" wrapped as "10–" / "10"
 *   and "go-to" as "go-" / "to". The joiner stops it and draws nothing. A
 *   spaced em dash ("Rematch — they…") is left alone; it breaks at its spaces.
 * - **A no-break space between the last two words,** so no line ends on one
 *   word ("…predicted / a 0–0", never "…predicted a / 0–0").
 *
 * ⚠ THE RESULT IS FOR THE ANIMATION. Both characters are invisible and screen
 * readers skip them, but anything that measures or compares these strings
 * should strip them first.
 */
export function finishLine(s: string): string {
  const capped = s.charAt(0).toUpperCase() + s.slice(1)
  const joined = capped.replace(/(?<=\S)([-–])(?=\S)/g, `$1${WJ}`)
  const lastSpace = joined.lastIndexOf(' ')
  return lastSpace === -1 ? joined : joined.slice(0, lastSpace) + NBSP + joined.slice(lastSpace + 1)
}
