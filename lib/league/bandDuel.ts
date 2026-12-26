// What the Showdown header shows, for each phase of the duel. PURE.
//
// The website's half of the app's header (mobile/components/pool-detail/ShowdownDuelHeader.tsx):
// who stands in each corner, and what stands between them. `duelPhase` decides the PHASE; this only
// dresses its answer, so the header has no opinion of its own about which week or duel it is showing.
//
// ⚠ A SEALED OPPONENT IS THE WORD 'sealed', NEVER AN ENTRY ID. The header colours a corner from the
// member behind it, and a colour identifies someone as surely as their name does. With no id to look
// up, neither the name, the face, the rank nor the colour can be drawn before the reveal.
//
// ⚠ A BYE IS `them === null`, NEVER READ OFF THE POINTS. `DUEL_BYE === DUEL_TIE === 250`, so a value
// test calls it a draw against someone who never existed. And it is not the sealed corner: one is
// nobody, the other is a person being held back.

import { duelResult, type DuelResult } from './duelPoints'
import type { ShowdownPhase } from './showdownPhase'

export type BandMiddle =
  /** The running score. `firstKickoff` is set only while no game of the week has started: picks close
   *  an hour before the football, and a 0–0 in that hour is a score for a game nobody is playing. */
  | { kind: 'live'; you: number; them: number; firstKickoff: string | null }
  /** The week's picking points (`accuracy`), not the 500/250/0 the result pays. */
  | { kind: 'final'; you: number; them: number; result: DuelResult | null }
  | { kind: 'reveal' }
  /** Opponent known, football not started: counting to the first game. */
  | { kind: 'kickoff'; at: string }
  /** Counting to the draw. Null when there is no instant yet: last week is still being played. */
  | { kind: 'sealed'; opensAt: string | null }
  | { kind: 'words'; text: string }

export type BandDuel = {
  matchweek: number
  you: string
  them: { entry: string } | 'sealed' | 'bye'
  middle: BandMiddle
}

export function bandDuel(input: {
  phase: ShowdownPhase
  /** The viewer's own entry — a sealed week has no duel row to read it from. */
  youEntry: string | null
  /** entry_id → points in the matchweek being played. */
  livePoints: Map<string, number>
  /** The matchweek being played, for its first kickoff. */
  fixtures: Array<{ kickoffAt: string; homeScore: number | null; isCompleted: boolean }>
  /** First kickoff of the matchweek open for picks. */
  openFirstKickoff: string | null
  sealedOpensAt: string | null
  /** False when there is nobody the walkout could introduce. */
  canReveal: boolean
}): BandDuel | null {
  const { phase, youEntry } = input
  const { current } = phase

  if (phase.phase === 'sealed') {
    if (!youEntry || phase.matchweek === null) return null
    return {
      matchweek: phase.matchweek, you: youEntry, them: 'sealed',
      middle: { kind: 'sealed', opensAt: input.sealedOpensAt },
    }
  }
  if (phase.phase === 'none' || !current) return null

  const corner = { matchweek: current.matchweek, you: current.you.entry }
  if (!current.them) return { ...corner, them: 'bye', middle: { kind: 'words', text: 'No opponent' } }

  if (!phase.opponentVisible) {
    return {
      ...corner, them: 'sealed',
      middle: input.canReveal ? { kind: 'reveal' } : { kind: 'words', text: 'Not started' },
    }
  }

  const them = { entry: current.them.entry }
  if (phase.phase === 'live') {
    return {
      ...corner, them,
      middle: {
        kind: 'live',
        you: input.livePoints.get(current.you.entry) ?? 0,
        them: input.livePoints.get(current.them.entry) ?? 0,
        firstKickoff: firstKickoffIfNoneStarted(input.fixtures),
      },
    }
  }
  if (phase.phase === 'decided' && current.duel.settled_at !== null) {
    return {
      ...corner, them,
      middle: {
        kind: 'final',
        you: current.you.accuracy ?? 0,
        them: current.them.accuracy ?? 0,
        result: duelResult(current.you.points),
      },
    }
  }
  return {
    ...corner, them,
    middle: input.openFirstKickoff ? { kind: 'kickoff', at: input.openFirstKickoff } : { kind: 'words', text: 'To play' },
  }
}

/** Kickoffs come from one feed in one ISO form, so the earliest is the first in string order. */
function firstKickoffIfNoneStarted(
  fixtures: Array<{ kickoffAt: string; homeScore: number | null; isCompleted: boolean }>,
): string | null {
  if (fixtures.some((f) => f.isCompleted || f.homeScore !== null)) return null
  return fixtures.map((f) => f.kickoffAt).sort()[0] ?? null
}
