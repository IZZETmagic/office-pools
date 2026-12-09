'use client'

// =============================================================
// ONE entry's picks, when a screen needs one entry.
// =============================================================
// The Results tab's entry switcher, the Predictions tab's spectator sheet and
// its entries list, and the admin's "View predictions" used to read every
// member's picks in the pool (`/bulk`) to show one entry. This reads that one
// entry from GET /api/pools/:id/entries/:entryId/predictions, which applies the
// reveal gate server-side: the owner and a World Cup pool's admin see the whole
// entry; anyone else only the scopes that have locked for everyone; nothing
// at all (a 403 with `locked`) before the first one has. It reads either kind of
// pool, and returns a league Results pool's taps beside its scorelines.
// Recommendation 4, step 2 (drafts/2026-12-08_all_picks_download_plan.md).
// =============================================================

import { useEffect, useState } from 'react'
import type { ExistingPrediction } from './types'

type Outcome = 'home' | 'draw' | 'away'

export type EntryPicksState = 'idle' | 'loading' | 'ready' | 'locked' | 'error'

export type EntryPicksResult = {
  predictions: ExistingPrediction[]
  /** A league Results pool's taps, by fixture. Empty for every other pool. */
  outcomes: Map<string, Outcome>
  /** Nothing of this entry is revealed to the caller yet (the route's 403). */
  locked: boolean
}

/** Reads one entry's revealed picks. Throws on any failure but "not revealed yet". */
export async function fetchEntryPicks(poolId: string, entryId: string): Promise<EntryPicksResult> {
  const res = await fetch(`/api/pools/${poolId}/entries/${entryId}/predictions`, { cache: 'no-store' })
  const body = (await res.json().catch(() => null)) as {
    locked?: boolean
    predictions?: ExistingPrediction[]
    outcomes?: Array<{ match_id: string; outcome: Outcome }>
  } | null
  if (res.status === 403 && body?.locked) {
    return { predictions: [], outcomes: new Map(), locked: true }
  }
  if (!res.ok || !body) throw new Error(`entry picks ${res.status}`)
  return {
    predictions: body.predictions ?? [],
    outcomes: new Map((body.outcomes ?? []).map((o) => [o.match_id, o.outcome] as [string, Outcome])),
    locked: false,
  }
}

/** How many fixtures one entry has picked, at either depth. */
export async function countEntryPicks(poolId: string, entryId: string): Promise<number> {
  const picks = await fetchEntryPicks(poolId, entryId)
  return picks.predictions.length + picks.outcomes.size
}

const EMPTY = { predictions: [] as ExistingPrediction[], outcomes: new Map<string, Outcome>() }

/**
 * One entry's picks, read when `entryId` is set and again whenever it changes.
 *
 * ⚠ RENDER NOTHING FROM IT UNTIL `state` IS 'ready'. The prediction flows seed
 * their state from `existingPredictions` when they mount, so mounting one on an
 * empty array and letting the picks arrive afterwards draws an empty sheet that
 * never fills — which reads as "they picked nothing".
 */
export function useEntryPicks(
  poolId: string,
  entryId: string | null,
): { predictions: ExistingPrediction[]; outcomes: Map<string, Outcome>; state: EntryPicksState } {
  // Keyed by the entry it belongs to, so a switch shows 'loading' at once
  // rather than the previous entry's picks under the new entry's name.
  const [result, setResult] = useState<
    { entryId: string; picks: EntryPicksResult | null; failed: boolean } | null
  >(null)

  useEffect(() => {
    if (entryId === null) return
    let cancelled = false
    fetchEntryPicks(poolId, entryId)
      .then((picks) => { if (!cancelled) setResult({ entryId, picks, failed: false }) })
      .catch((e) => {
        // ⚠ LOGGED, AND SAID: an empty sheet would read as "picked nothing".
        console.error('[entry picks] failed:', e)
        if (!cancelled) setResult({ entryId, picks: null, failed: true })
      })
    return () => { cancelled = true }
  }, [poolId, entryId])

  if (entryId === null) return { ...EMPTY, state: 'idle' }
  if (!result || result.entryId !== entryId) return { ...EMPTY, state: 'loading' }
  if (result.failed || !result.picks) return { ...EMPTY, state: 'error' }
  if (result.picks.locked) return { ...EMPTY, state: 'locked' }
  return { predictions: result.picks.predictions, outcomes: result.picks.outcomes, state: 'ready' }
}
