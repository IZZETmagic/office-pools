'use client'

import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}
const inBrowser = () => true
const onServer = () => false

/**
 * False on the server and while React hydrates the server's HTML; true straight after, and on any
 * mount that is not a hydration (switching to a tab, a client-side navigation).
 *
 * For what only the visitor's browser can know, above all a time in their own zone: the server
 * runs on UTC, so a time it writes is the wrong one until the browser corrects it, and React
 * throws the server's page away over the difference (error #418). Hold the space until this is
 * true. For one timestamp in a sentence, `<LocalTime>` does the same job; where the server should
 * write the words too, see `useViewerClock`.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, inBrowser, onServer)
}
