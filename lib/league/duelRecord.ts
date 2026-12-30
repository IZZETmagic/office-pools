// =============================================================
// WHAT AN ENTRY'S DUELS ADD UP TO — W / T / L, byes, form, points
// =============================================================
// One owner for the duel record, because two surfaces now render it and they
// were already disagreeing about the same member on the same card.
//
// ## ⚠⚠ WHO WON IS STORED. IT IS NEVER READ OFF THE POINTS.
//
// `league_duels.result` (migration 237) says who won, and `resultOf` reads it
// for one side. Classifying by value has been wrong three ways: a bye pays what
// a draw pays, so byes were counted as draws against nobody; a win went from 3
// to 500 and `headToHead()` kept comparing with 3; and with Double Stakes a
// draw can pay 0, which by value is a defeat.
//
// ⚠ `none` IS A BYE: no opponent, or one who had left by the time it settled.
//
// ## ⚠ THE ENGINE'S POINTS WIN WHERE THEY EXIST
//
// `league_entry_totals.duel_points` is what the ranker adds to `total_points`.
// Summing the per-duel column here is a FALLBACK for a pool whose totals row has
// not been written yet — an entry that never picked has no row at all (migration
// 085 exists because 084 used UPDATE where it needed INSERT). Preferring the
// local sum would let this table and the leaderboard part company after a
// rescore.
//
// ## ⚠ THIS FILE IS CANONICAL. `mobile/lib/duelRecord.ts` IS A COPY.
//
// It used to say "not mirrored to the phone — yet", and RN's version lived
// inside `useDuel.ts`'s `duelTable` memo. That copy pushed `form` in PAYLOAD
// order and sliced the last five, so a phone showed a member's results in an
// order they were never played in whenever the season ran out of numerical
// sequence — which migration 101 measured happening by up to 121 days.
//
// `duelRecordMirror.guard.test.ts` compares the two below their banners. The
// copy's style is the phone's — semicolons — because the mirror is a BYTE
// comparison and the two cannot both be idiomatic.
//
// ⚠ NOTHING HERE MAY IMPORT REACT NATIVE, which is what keeps the copy inside
// the root vitest runner's reach.

import { resultOf } from './duelPoints'
import type { DuelRow } from './duels'

/** One duel's outcome for one side. `bye` is a stored `none`: nobody to beat. */
export type DuelFormResult = 'won' | 'tied' | 'lost' | 'bye'

export type DuelRecord = {
  entry: string
  /** From `league_entry_totals` where it exists; the per-duel sum otherwise. */
  duelPoints: number
  won: number
  tied: number
  lost: number
  byes: number
  /**
   * Every settled duel, OLDEST FIRST.
   *
   * ⚠ ORDERED BY `settled_at`, NEVER BY MATCHWEEK NUMBER. Rounds are played out
   * of numerical order — migration 101 measured a minimum gap of minus 121 days
   * across three real seasons — so a form strip sorted by number would show a
   * member's results in an order they never happened in.
   */
  form: DuelFormResult[]
}

const empty = (entry: string): DuelRecord => ({
  entry, duelPoints: 0, won: 0, tied: 0, lost: 0, byes: 0, form: [],
})

/** The blank record for an entry with no duels — so callers need no `?? {}`. */
export const EMPTY_DUEL_RECORD: DuelRecord = Object.freeze(empty(''))

/**
 * @param duels         every duel the viewer may see. A sealed week is not in
 *                      here at all — migration 116 withholds the rows — which is
 *                      why this can be run over the whole payload safely.
 * @param enginePoints  `league_entry_totals.duel_points`, per entry.
 */
export function buildDuelRecords(
  duels: DuelRow[],
  enginePoints?: Map<string, number>,
): Map<string, DuelRecord> {
  const rows = new Map<string, DuelRecord>()
  /** Σ of the engine's own per-duel column — the fallback, kept separate. */
  const summed = new Map<string, number>()
  /** Settled results with their instant, so `form` can be ordered by time. */
  const timeline = new Map<string, Array<{ at: string; result: DuelFormResult }>>()

  const ensure = (e: string) => {
    let r = rows.get(e)
    if (!r) { r = empty(e); rows.set(e, r) }
    return r
  }
  const push = (e: string, at: string, result: DuelFormResult) => {
    const t = timeline.get(e) ?? []
    t.push({ at, result })
    timeline.set(e, t)
  }

  for (const d of duels) {
    // ⚠ EVERY PARTICIPANT GETS A ROW, settled or not. A member whose only duel
    // is this week's would otherwise be missing from the table entirely rather
    // than sitting on zero — the same call migration 085 makes.
    ensure(d.entry_a)
    if (d.entry_b) ensure(d.entry_b)
    if (!d.settled_at) continue

    // ⚠⚠ THE STORED RESULT SAYS WHO WON, NEVER THE POINTS. A bye pays what a
    // draw pays, and a draw can pay 0.
    for (const [side, e, p] of [['a', d.entry_a, d.points_a], ['b', d.entry_b, d.points_b]] as const) {
      if (e === null) continue
      const r = ensure(e)
      if (p !== null) summed.set(e, (summed.get(e) ?? 0) + p)
      const o = resultOf(d.result, side)
      if (o === null) continue
      if (o === 'none') r.byes++
      else r[o]++
      push(e, d.settled_at, o === 'none' ? 'bye' : o)
    }
  }

  for (const r of rows.values()) {
    r.duelPoints = enginePoints?.get(r.entry) ?? summed.get(r.entry) ?? 0
    r.form = (timeline.get(r.entry) ?? [])
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((x) => x.result)
  }
  return rows
}

/**
 * How far each member moved when the last duel settled — IN DUEL ORDER.
 *
 * ## ⚠⚠ THIS IS NOT `current_rank` / `previous_rank`, AND THAT WAS THE BUG
 *
 * Those two columns are the SEASON table's order: the engine ranks on
 * `(total_points + duel_points) DESC` and stores the movement of that. The
 * Duels board is ordered by duel points alone — nothing in the database ranks
 * by them — so a board that numbers its rows one way and arrows them the other
 * is telling two stories at once. `Dev 1 ▲3` meant "first on duel points, up
 * three in the season table", and nobody would ever read it that way.
 *
 * ⚠ DERIVED, NOT STORED, AND THERE IS NO COLUMN THAT WOULD DO.
 * `league_entry_totals.previous_final_rank` tracks the weekly ACCURACY rank,
 * which is a third order again.
 *
 * ## ⚠ THE MOST RECENTLY SETTLED MATCHWEEK, NOT THE HIGHEST-NUMBERED ONE
 *
 * Rounds are played out of numerical order — migration 101 measured a minimum
 * gap of MINUS 121 days across three real seasons — so `max(matchweek_number)`
 * picks a week that may not have happened yet, and the arrow would describe a
 * movement nobody made.
 *
 * @param currentOrder  the board AS RENDERED, entry ids in display order. Taken
 *                      from the caller rather than re-sorted here: the Duels
 *                      board breaks ties on the season total, which this module
 *                      has never seen, and an arrow computed against a slightly
 *                      different order than the one on screen is worse than no
 *                      arrow. The PRIOR order is approximated (duel points, then
 *                      wins) because the season totals of a week ago are gone.
 *
 * @returns entry_id → places climbed. Positive is a CLIMB. Absent means no
 *          movement, or no prior row at all — a member new to the board is not
 *          a riser, and drawing them one would invent a story.
 */
export function duelMovement(
  duels: DuelRow[],
  currentOrder: string[],
): Map<string, number> {
  const out = new Map<string, number>()
  const settled = duels.filter((d) => d.settled_at)
  if (settled.length === 0) return out

  const latest = settled.reduce((a, b) => (a.settled_at! > b.settled_at! ? a : b))
  // ⚠ NO ENGINE POINTS. `league_entry_totals.duel_points` includes the week
  // being removed, so handing them in would rank the "before" board on the
  // "after" numbers and every arrow would read zero.
  const before = [...buildDuelRecords(
    duels.filter((d) => d.matchweek_number !== latest.matchweek_number),
  ).values()].sort((a, b) => b.duelPoints - a.duelPoints || b.won - a.won)

  const was = new Map(before.map((r, i) => [r.entry, i + 1]))
  currentOrder.forEach((entry, i) => {
    const prior = was.get(entry)
    if (prior !== undefined && prior !== i + 1) out.set(entry, prior - (i + 1))
  })
  return out
}
