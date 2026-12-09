'use client'

// =============================================================
// One matchweek's picks, for a Showdown screen that draws one matchweek.
// =============================================================
// The Duel tab's team sheet and the Room used to read every pick in the pool for
// the whole season, from `/bulk`, loaded on every Showdown pool open. They draw
// ten fixtures. This reads those ten: GET /api/pools/:id/matchweek-picks, which
// applies the same reveal gate server-side (your own picks always; everyone
// else's only once the week has locked).
//
// ⚠ A LOCKED WEEK IS KEPT, AN OPEN ONE IS NOT. A locked week's picks cannot
// change (the database refuses an edit after lock), so walking back and forth
// through the Room never refetches it. An open week holds only your own picks,
// which you may still be changing, so it is read again each time it is shown.
// =============================================================

import { useEffect, useRef, useState } from 'react'
import type { MatchweekPicks } from '@/lib/league/matchweekPicks'

export type MatchweekPicksState = 'idle' | 'loading' | 'ready' | 'error'

const NONE: Pick<MatchweekPicks, 'predictions' | 'outcomes'> = { predictions: [], outcomes: [] }

export function useMatchweekPicks(
  poolId: string,
  matchweek: number | null,
): {
  predictions: MatchweekPicks['predictions']
  outcomes: MatchweekPicks['outcomes']
  state: MatchweekPicksState
} {
  const [cache, setCache] = useState<Map<number, MatchweekPicks>>(new Map())
  const [failed, setFailed] = useState<Set<number>>(new Set())
  // The effect reads the cache through a ref so that filling it does not re-run
  // the effect: only a change of week (or pool) does.
  // Synced in an effect, not during render, and declared first so it has run
  // before the fetch effect below reads it.
  const cacheRef = useRef(cache)
  useEffect(() => { cacheRef.current = cache }, [cache])

  useEffect(() => {
    if (matchweek === null) return
    if (cacheRef.current.get(matchweek)?.locked) return
    let cancelled = false
    fetch(`/api/pools/${poolId}/matchweek-picks?matchweek=${matchweek}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((json: MatchweekPicks) => {
        if (cancelled) return
        setCache((prev) => new Map(prev).set(matchweek, json))
        setFailed((prev) => {
          if (!prev.has(matchweek)) return prev
          const next = new Set(prev)
          next.delete(matchweek)
          return next
        })
      })
      // ⚠ LOGGED, AND SAID. A failed read leaves every rival as a dash, which
      // reads as "did not pick"; `state: 'error'` lets the screen say otherwise.
      .catch((e) => {
        console.error('[matchweek picks] failed:', e)
        if (!cancelled) setFailed((prev) => new Set(prev).add(matchweek))
      })
    return () => { cancelled = true }
  }, [poolId, matchweek])

  if (matchweek === null) return { ...NONE, state: 'idle' }
  const cached = cache.get(matchweek)
  if (cached) return { predictions: cached.predictions, outcomes: cached.outcomes, state: 'ready' }
  if (failed.has(matchweek)) return { ...NONE, state: 'error' }
  return { ...NONE, state: 'loading' }
}
