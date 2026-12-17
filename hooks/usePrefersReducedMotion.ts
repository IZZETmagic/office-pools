'use client'

import { useSyncExternalStore } from 'react'

/**
 * Whether the person has asked for less motion (the OS's Reduce Motion / "Remove animations").
 *
 * Most of the website needs nothing from this: one rule in `app/globals.css` (accessibility A5)
 * makes every CSS animation and transition land at its end state. It is for script-driven motion
 * the stylesheet cannot reach, such as the Showdown reveal's 3D corridor and its timed beats.
 * Live: it follows the setting if it changes while the page is open.
 */
const QUERY = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    // The server cannot know; assume motion, the client corrects it on the first render.
    () => false,
  )
}
