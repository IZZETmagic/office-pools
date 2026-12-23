// =============================================================
// What the app's HOME card shows, worked out once for the website
// =============================================================
// Ryan, 2026-12-16: "The pool cards on the mobile web view should be the same
// cards used on the mobile app and scroll horizontally" — an amendment to
// Decision 22 for phone widths. The website draws the app's Home card
// (mobile/components/home/PoolCard.tsx) from the same shared card read
// (lib/pools/appCards.ts), and these are the four things that card decides:
//
//   · the rank, large — "#2", with "of 12" — or a muted "—" before anyone has
//     scored;
//   · the first three members' faces, and "+N" for the rest;
//   · "7,200 pts";
//   · (the picks ring, which `WebPoolCard.ring` already carries).
//
// ⚠ MIRRORED, NOT SHARED. The app cannot import from here (separate npm
// project), so `lib/pools/__tests__/homeCard.test.ts` reads the app card's
// SOURCE and fails if its rules move without these following.
// =============================================================

import type { AppPoolCard } from './appCards'
import { lmsHomeLine, type LmsHomeLine } from './appCardBlocks'

export type HomeCardFace = {
  userId: string
  fullName: string | null
  avatarBuild: unknown
  avatarColour: string | null
}

export type HomeCardView = {
  /** "#2", or "—" before scoring starts. */
  rank: string
  /** "of 12", or null alongside the dash. */
  of: string | null
  /** The dash is slate in the app; a real rank is ink. */
  rankMuted: boolean
  /** At most three, in the order the read gives them (join order). */
  faces: HomeCardFace[]
  /** Everyone not shown as a face — "+9". Zero shows nothing. */
  more: number
  /** "7,200 pts". */
  points: string
  /**
   * Last Man Standing only (option A, Ryan 2026-12-23): the big line says In / Out / Next with
   * "3 of 3 left" and the club's crest, where other games show the rank, and the footer shows
   * rounds won where they show points. Null in every other game.
   */
  lms: LmsHomeLine | null
}

/** The app's `toLocaleString()` on a phone set to English — commas every three digits. */
const n = (value: number) => value.toLocaleString('en-US')

export function homeCardView(card: AppPoolCard): HomeCardView {
  // ⚠ The app's rule exactly: a rank only once scoring has started AND there is
  // a rank. Either alone shows the dash.
  const ranked = card.hasScoringStarted && card.currentRank !== null
  const faces = (card.members ?? []).slice(0, 3)
  return {
    rank: ranked ? `#${card.currentRank}` : '—',
    of: ranked ? `of ${n(card.totalEntries)}` : null,
    rankMuted: !ranked,
    faces,
    more: Math.max(0, card.memberCount - faces.length),
    points: `${n(card.totalPoints)} pts`,
    lms: lmsHomeLine(card),
  }
}
