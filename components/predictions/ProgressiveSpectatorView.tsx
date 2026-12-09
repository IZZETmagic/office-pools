'use client'

import { useRef } from 'react'
import ProgressivePredictionsFlow from './ProgressivePredictionsFlow'
import { SpectatorFrame } from './SpectatorFrame'
import type { ExistingPrediction, PoolRoundState } from '@/app/pools/[pool_id]/types'
import type { Match, Team } from '@/lib/tournament'

type ProgressiveSpectatorViewProps = {
  ownerName: string
  entryName: string
  entryId: string
  matches: Match[]
  teams: Team[]
  poolId: string
  psoEnabled: boolean
  /**
   * The spectated member's picks — read for this entry from the per-entry route,
   * which gates them to revealed rounds server-side.
   */
  existingPredictions: ExistingPrediction[]
  /**
   * THE SPECTATED ENTRY'S league Results-depth taps, from the same read. A tap
   * has no scoreline, so it cannot travel in `existingPredictions`.
   *
   * ⚠ NEVER THE VIEWER'S OWN. The page also loads the viewer's own taps for
   * their default entry, and handing those in here would show your picks under
   * someone else's name. This prop is filled from the spectated entry's read.
   */
  existingOutcomes?: Map<string, 'home' | 'draw' | 'away'>
  roundStates: PoolRoundState[]
  /**
   * League pools only, and passed for one reason: the flow picks its control
   * from this. Without it a Results pool rendered the SCORES form here, so
   * spectating a pool where nobody can type a scoreline offered two score
   * boxes per fixture.
   *
   * Its taps come in `existingOutcomes` — the spectated entry's, never the
   * viewer's (see that prop).
   */
  leagueDepth?: 'results' | 'scores' | null
  onBack: () => void
}

/**
 * Read-only view of ANOTHER member's progressive entry (Phase 3b). Reuses
 * ProgressivePredictionsFlow with predictionsLocked forced true → isReadOnly is
 * always true, so no input is editable and savePredictions short-circuits. Only
 * the rounds already locked pool-wide are present in existingPredictions (the
 * SSR reveal filter strips the rest), so unlocked rounds simply render empty.
 *
 * ✅ THE LEAGUE GAP IS CLOSED (2026-12-08). This used to be fed from the
 * pool-wide read, which held no Results-depth taps, so a league Results pool's
 * spectated sheets came up empty. The page now reads the spectated entry from
 * the per-entry route, which returns a league entry's scorelines AND taps.
 */
export function ProgressiveSpectatorView({
  ownerName,
  entryName,
  entryId,
  matches,
  teams,
  poolId,
  psoEnabled,
  existingPredictions,
  existingOutcomes,
  roundStates,
  leagueDepth = null,
  onBack,
}: ProgressiveSpectatorViewProps) {
  const noopRef = useRef<{ hasUnsaved: () => boolean; save: () => Promise<void> } | null>(null)

  return (
    <SpectatorFrame ownerName={ownerName} entryName={entryName} onBack={onBack}>
      <ProgressivePredictionsFlow
        key={entryId}
        matches={matches}
        teams={teams}
        entryId={entryId}
        poolId={poolId}
        existingPredictions={existingPredictions}
        existingOutcomes={existingOutcomes}
        psoEnabled={psoEnabled}
        predictionsLocked={true}
        roundStates={roundStates}
        roundSubmissions={[]}
        leagueDepth={leagueDepth}
        onUnsavedChangesRef={noopRef}
        onStatusChange={() => {}}
      />
    </SpectatorFrame>
  )
}
