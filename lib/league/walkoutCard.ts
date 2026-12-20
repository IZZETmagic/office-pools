// =============================================================
// The walk-out's text slots — every string the Rive file shows
// =============================================================
// The Fight Night walk-out (assets/showdown-walkout-rive/walkout.rml) has one
// view model, `Walkout`, with a string property per piece of text. This turns
// the facts both apps already hold — names, records, duel points, standings —
// plus the server's three announcer lines into those strings.
//
// ⚠ ONE FORMATTER, so the website and the app print the same tale of the tape.
// The app's copy is `mobile/lib/walkoutCard.ts`, held to this file by a parity
// guard; change both or neither.
//
// ⚠ THE KEYS ARE THE RIVE FILE'S PROPERTY NAMES. Renaming one here without the
// file (or the reverse) leaves that slot showing the file's example text.
//
// ⚠ PURE: no React, no DOM, no client.
// =============================================================

export type WalkoutSideFacts = {
  /** The entry's display name, as the pool shows it. */
  name: string
  record: { won: number; tied: number; lost: number }
  duelPoints: number
  /** `league_entry_totals.final_rank`; null before a ranking exists. */
  rank: number | null
}

/** Every string property on the `Walkout` view model. */
export type WalkoutStrings = {
  matchweekCaps: string
  matchweekTitle: string
  youName: string
  youLine: string
  line1: string
  line2: string
  line3: string
  themNameCaps: string
  themSub: string
  themName: string
  youRecord: string
  youPoints: string
  youStanding: string
  themRecord: string
  themPoints: string
  themStanding: string
}

/**
 * Names longer than this are cut with an ellipsis. The file shrinks a name to
 * fit its plate (`fitFontSize`), and past ~28 characters the plate's type gets
 * too small to read at the face-off.
 */
export const WALKOUT_NAME_MAX = 28

export function walkoutName(name: string): string {
  const n = name.trim() || 'Unknown'
  return [...n].length > WALKOUT_NAME_MAX ? [...n].slice(0, WALKOUT_NAME_MAX - 1).join('').trimEnd() + '…' : n
}

/** 1 → 1st, 2 → 2nd, 11 → 11th, 22 → 22nd. */
export function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

export function recordText(r: WalkoutSideFacts['record']): string {
  return `${r.won}W ${r.tied}T ${r.lost}L`
}

/** Thousands with a comma, the way the duel card prints them. */
export function pointsText(n: number): string {
  return Math.round(n).toLocaleString('en-GB')
}

/** "1st", or an en dash before a ranking exists — never "0th". */
export function standingText(rank: number | null): string {
  return rank !== null && rank > 0 ? ordinal(rank) : '–'
}

/**
 * All sixteen strings for one walk-out.
 *
 * @param them null for a bye. The face-off slots then stay empty: the bye
 *   version never shows them.
 * @param lines the server's three announcer lines (`/api/pools/:id/walkout`),
 *   already finished — non-breaking spaces and word joiners included — so they
 *   go in verbatim. Null when there are none (a bye, or the read failed).
 */
export function walkoutStrings(
  matchweek: number,
  you: WalkoutSideFacts,
  them: WalkoutSideFacts | null,
  lines: readonly [string, string, string] | null,
): WalkoutStrings {
  const youName = walkoutName(you.name)
  const themName = them ? walkoutName(them.name) : ''
  const join = (...parts: string[]) => parts.filter(Boolean).join(' · ')
  const rankOrNothing = (rank: number | null) => (rank !== null && rank > 0 ? ordinal(rank) : '')
  return {
    matchweekCaps: `MATCHWEEK ${matchweek}`,
    matchweekTitle: `Matchweek ${matchweek}`,
    youName,
    youLine: join('You', rankOrNothing(you.rank), recordText(you.record)),
    line1: lines?.[0] ?? '',
    line2: lines?.[1] ?? '',
    line3: lines?.[2] ?? '',
    themNameCaps: themName.toLocaleUpperCase('en-GB'),
    themSub: them ? join(rankOrNothing(them.rank), recordText(them.record)) : '',
    themName,
    youRecord: recordText(you.record),
    youPoints: pointsText(you.duelPoints),
    youStanding: standingText(you.rank),
    themRecord: them ? recordText(them.record) : '',
    themPoints: them ? pointsText(them.duelPoints) : '',
    themStanding: them ? standingText(them.rank) : '',
  }
}
