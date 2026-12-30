'use client'

// A pool's Showdown chips on the page: what the server sent, kept up to date, and the one way to play one.
// The database decides whether a chip may be played (238). This asks, and hands back what it said.

import { useCallback, useEffect, useRef, useState } from 'react'

import type { ChipKey, PoolChips } from '@/lib/league/duelChips'

export type ChipPlay = { duelId: string; entryId: string; chip: ChipKey; fixtureNumber: number | null }
export type ChipAnswer = { ok: true } | { ok: false; reason?: string }

export type DuelChips = {
  chips: PoolChips
  refresh: () => Promise<void>
  play: (p: ChipPlay) => Promise<ChipAnswer>
}

export function useDuelChips(poolId: string, fromServer: PoolChips): DuelChips {
  const [held, setHeld] = useState({ server: fromServer, chips: fromServer })
  // A page refresh brings a newer list than the one held here.
  if (held.server !== fromServer) setHeld({ server: fromServer, chips: fromServer })

  // A slow read must not land on top of a newer answer.
  const latest = useRef(0)
  const on = fromServer.startsAt !== null
  const url = `/api/pools/${poolId}/duel-chips`

  const refresh = useCallback(async () => {
    if (!on) return
    const mine = ++latest.current
    try {
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) return
      const chips = await res.json() as PoolChips
      if (mine === latest.current) setHeld((h) => ({ ...h, chips }))
    } catch {
      // What is on screen stays. The next message, or opening a chip, reads it again.
    }
  }, [on, url])

  const play = useCallback(async (p: ChipPlay): Promise<ChipAnswer> => {
    try {
      const res = await fetch(url, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p),
      })
      const answer = await res.json() as { ok?: boolean; reason?: string; chips?: PoolChips | null }
      if (answer.chips) {
        latest.current++
        const { chips } = answer
        setHeld((h) => ({ ...h, chips }))
      } else {
        void refresh()
      }
      return answer.ok ? { ok: true } : { ok: false, reason: answer.reason }
    } catch {
      // ⚠ It may have been played and only the answer lost. Reading the list again says which, and pressing
      // the button again is safe: the same chip on the same duel is one chip.
      void refresh()
      return { ok: false }
    }
  }, [url, refresh])

  return { chips: held.chips, refresh, play }
}

/** The longest a browser timer can wait. A longer one fires at once. */
const LONGEST_TIMER = 2 ** 31 - 1

/** The time, brought up to date the moment `at` passes, so an open page notices picks lock. */
export function useNowAt(at: string | null): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!at) return
    const left = Date.parse(at) - now
    if (left <= 0) return
    const tick = () => setNow(Date.now())
    const timer = setTimeout(tick, Math.min(left, LONGEST_TIMER))
    // A sleeping laptop stops its timers.
    document.addEventListener('visibilitychange', tick)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', tick) }
  }, [at, now])
  return now
}
