'use client'

// =============================================================
// A member's pins on the website (pool order step 4, 2026-12-20)
// =============================================================
// Home and the Pools page each keep the cards the server drew, and this lays the member's pin and
// unpin over them at once: the card moves, then the pin route (app/api/pools/[pool_id]/pin) makes it
// stick. If the route fails, the card goes back where it was and a toast says so.
// What a card shows of it is lib/pools/pinView.ts.
// =============================================================

import { useCallback, useMemo, useState } from 'react'
import { useToast } from '@/components/ui/Toast'
import { openPoolCount, pinView, type PinView } from './pinView'
import type { PoolOrderFacts } from './poolOrder'

type Pinnable = { pool_id: string; appCard: { order: PoolOrderFacts } }

export function usePoolPins<T extends Pinnable>(pools: T[]) {
  const { showToast } = useToast()
  // poolId → the pin as the member has just set it (null = unpinned), over what the server said.
  const [mine, setMine] = useState<Record<string, string | null>>({})

  const orderOf = useCallback(
    (pool: T): PoolOrderFacts => {
      const own = pool.pool_id in mine ? mine[pool.pool_id] : undefined
      return own === undefined ? pool.appCard.order : { ...pool.appCard.order, pinnedAt: own }
    },
    [mine],
  )

  const openCount = useMemo(() => openPoolCount(pools.map((p) => p.appCard.order)), [pools])

  const viewOf = useCallback((pool: T): PinView => pinView(orderOf(pool), openCount), [orderOf, openCount])

  const setPinned = useCallback(
    async (pool: T, pin: boolean) => {
      const id = pool.pool_id
      let before: string | null | undefined
      setMine((m) => {
        before = id in m ? m[id] : undefined
        return { ...m, [id]: pin ? new Date().toISOString() : null }
      })
      const undo = () =>
        setMine((m) => {
          const next = { ...m }
          if (before === undefined) delete next[id]
          else next[id] = before
          return next
        })
      try {
        const res = await fetch(`/api/pools/${id}/pin`, { method: pin ? 'PUT' : 'DELETE' })
        if (!res.ok) throw new Error(String(res.status))
        if (pin) {
          // The stored time, so a second pin keeps its place among the member's pins.
          const body = (await res.json().catch(() => null)) as { pinnedAt?: string | null } | null
          if (body?.pinnedAt) setMine((m) => ({ ...m, [id]: body.pinnedAt as string }))
        }
      } catch {
        undo()
        showToast(pin ? 'Couldn’t pin that pool' : 'Couldn’t unpin that pool', 'error')
      }
    },
    [showToast],
  )

  return { orderOf, viewOf, setPinned }
}
