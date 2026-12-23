// =============================================================
// THE APP CARD'S STATUS LINE, FOR THE WEBSITE — the one shared copy
// =============================================================
// Design review Decision 22: the website's pool card is the app's Pools-tab card, and its foot
// says what the app's says — "Predictions needed", "Picks open", "Submitted", or the finished
// pool's "Completed · final standings".
//
// ⚠ THE APP'S RULE, CARRIED OVER (mobile/lib/needsPredictions.ts — `poolNeedsPredictions`,
// `isAskingForPicks`, `isWaitingForPicks`; the app cannot import this lib/). The reasoning lives
// there in full and matters:
//   · a league pool's answer is the SERVER's (`leagueHasSubmitted`); null is not false;
//   · OWING A PICK IS NOT BEING ASKED FOR ONE — a league pool whose matchweek before is still being
//     played owes next week's picks but isn't chased (`picksDue === false` → "Picks open").
// lib/__tests__/appCardRules.parity.test.ts runs both copies over every case and fails on any
// difference.
// =============================================================

import { isPoolFinished, poolStatusDisplay } from '@/lib/poolStatus'
import { lmsOut, type CardLeagueFacts } from './appCardBlocks'

export type NeedsPredictionsInput = {
  entryCount: number
  predictionMode: string | null
  /** The server's answer for a league pool; NULL for a World Cup pool. Null is NOT false. */
  leagueHasSubmitted: boolean | null
  /** Progressive pools only: an OPEN round still unsubmitted. */
  progressiveUnsubmitted: boolean
  /** `pool_entries.has_submitted_predictions` on the best entry. */
  entryHasSubmitted: boolean
}

export function poolNeedsPredictions(p: NeedsPredictionsInput): boolean {
  if (p.entryCount === 0) return false
  if (p.leagueHasSubmitted !== null) return !p.leagueHasSubmitted
  if (p.predictionMode === 'progressive') return p.progressiveUnsubmitted
  return !p.entryHasSubmitted
}

export type PicksAsked = { needsPredictions: boolean; picksDue: boolean }

/** Owed, and it's time to say so. */
export function isAskingForPicks(p: PicksAsked): boolean {
  return p.needsPredictions && p.picksDue !== false
}

/** Owed, but the matchweek before it is still being played. Pickable; not chased. */
export function isWaitingForPicks(p: PicksAsked): boolean {
  return p.needsPredictions && p.picksDue === false
}

/** What the card's foot says. */
export type CardStatus =
  | { kind: 'finished'; label: string }
  /** Last Man Standing, knocked out of the open round: "Out · matchweek 16". */
  | { kind: 'out'; matchweek: number | null }
  | { kind: 'needed' }
  | { kind: 'open' }
  | { kind: 'submitted' }

/** The app card's inputs (`AppPoolCard`), mapped exactly as the app maps them (mobile/lib/poolSummary.ts). */
export type CardStatusInput = {
  status: string
  entryCount: number
  predictionMode: string | null
  leagueHasSubmitted: boolean | null
  openRoundUnsubmitted: boolean
  bestEntrySubmitted: boolean
  picksDue: boolean
  /** Last Man Standing's facts, for "Out" (`lmsOut`). */
  league?: { lms?: CardLeagueFacts['lms'] } | null
}

/** The foot, in the app's order: a finished pool says so; then out; otherwise needed → open → submitted. */
export function cardStatus(card: CardStatusInput): CardStatus {
  const pool = { status: card.status }
  if (isPoolFinished(pool)) return { kind: 'finished', label: poolStatusDisplay(pool).label }
  const out = lmsOut(card)
  if (out) return { kind: 'out', matchweek: out.matchweek }
  const asked = {
    needsPredictions: poolNeedsPredictions({
      entryCount: card.entryCount,
      predictionMode: card.predictionMode,
      leagueHasSubmitted: card.leagueHasSubmitted,
      progressiveUnsubmitted: card.openRoundUnsubmitted,
      entryHasSubmitted: card.bestEntrySubmitted,
    }),
    picksDue: card.picksDue,
  }
  if (isAskingForPicks(asked)) return { kind: 'needed' }
  if (isWaitingForPicks(asked)) return { kind: 'open' }
  return { kind: 'submitted' }
}
