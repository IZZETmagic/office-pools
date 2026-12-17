'use client'

import { useSyncExternalStore } from 'react'
import { dayPartForHour, type DayPart } from '@/lib/greeting'

/** Nothing to listen to: the word is read once per mount, as Home always has. */
function subscribe(): () => void {
  return () => {}
}

/**
 * Home's time of day, by the device's own clock — without failing hydration.
 *
 * `serverDayPart` is the word the server rendered (see `lib/greeting.ts`). Hydration uses it, so
 * the browser's first render matches the server's HTML exactly; React then compares it with the
 * device's clock and re-renders the word only if the two differ.
 */
export function useDayPart(serverDayPart: DayPart): DayPart {
  return useSyncExternalStore(
    subscribe,
    () => dayPartForHour(new Date().getHours()),
    () => serverDayPart,
  )
}
