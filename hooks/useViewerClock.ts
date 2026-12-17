'use client'

import { useSyncExternalStore } from 'react'
import type { ViewerClock } from '@/lib/viewerClock'

/** Nothing to listen to: Home reads the clock when it renders, as it always has; it does not tick. */
function subscribe(): () => void {
  return () => {}
}

/**
 * The device's clock, to the whole second. The store's snapshot must be a value React can
 * compare between two readings in the same render; milliseconds would differ every time.
 */
function readDeviceNow(): number {
  return Math.floor(Date.now() / 1000) * 1000
}

/** On the server, and while React hydrates the server's HTML, there is no device clock yet. */
function readServerNow(): null {
  return null
}

/**
 * The clock Home renders its clock-dependent words from (see `lib/viewerClock.ts`).
 *
 * While React hydrates the server's HTML this is the server's clock — the same moment and the
 * same zone the server rendered with — so every word matches. Straight after hydration, and on
 * every render after that (or on a mount that is not a hydration, such as a client-side
 * navigation back to Home), it is the device's own clock and zone.
 */
export function useViewerClock(serverClock: ViewerClock): ViewerClock {
  const deviceNow = useSyncExternalStore<number | null>(subscribe, readDeviceNow, readServerNow)
  return deviceNow === null ? serverClock : { now: deviceNow, timeZone: null }
}
