'use client'

// The Activity dot on the website — one small store shared by the header, the phone menu and the
// tab bar (Decision 19). The rule is lib/activity/dotRule.ts; the read is /api/me/activity-dot.
//
// How often it asks:
//   * at most once a minute per open tab (DOT_FRESH_MS), remembered across page changes — the
//     store lives for the tab, not the page, so moving between pages doesn't re-ask;
//   * never while the tab is in the background; coming back to it asks again if it's gone stale;
//   * two callers mounting together share one request.
//
// ⚠ ON THE ACTIVITY PAGE, THE PAGE OWNS IT. The page publishes the rule over its own live list
// (publishActivityDot), so answering a card there turns the dot off at once — the same "a card
// leaves the moment it is done" rule as the cards — and a server answer that started earlier can't
// turn it back on. When the page unmounts, its last answer stays as the fresh one.

import { useEffect, useSyncExternalStore } from 'react'

export const DOT_FRESH_MS = 60_000

type State = { dot: boolean; at: number }

let state: State = { dot: false, at: 0 }
let pageOwned = false
let inflight: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(next: State) {
  const changed = next.dot !== state.dot
  state = next
  if (changed) for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

const getSnapshot = () => state.dot
const getServerSnapshot = () => false

function hidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

/** Ask the server, unless the answer is fresh, a request is already out, or the page owns it. */
export function refreshActivityDot(now: number = Date.now()): Promise<void> {
  if (pageOwned || inflight || hidden()) return inflight ?? Promise.resolve()
  if (now - state.at < DOT_FRESH_MS) return Promise.resolve()
  const startedAt = now
  inflight = (async () => {
    let dot = false
    try {
      const res = await fetch('/api/me/activity-dot', { cache: 'no-store' })
      if (res.ok) dot = Boolean(((await res.json()) as { dot?: boolean }).dot)
    } catch {
      /* no dot on a failure — Activity itself still shows everything */
    }
    // The Activity page published while this was out: its answer is newer, keep it.
    if (pageOwned || state.at > startedAt) return
    set({ dot, at: Date.now() })
  })().finally(() => {
    inflight = null
  })
  return inflight
}

/** The Activity page's own answer, over its live list. */
export function publishActivityDot(dot: boolean): void {
  pageOwned = true
  set({ dot, at: Date.now() })
}

/** The Activity page is leaving: its last answer stays as the fresh one. */
export function releaseActivityDot(): void {
  pageOwned = false
  state = { ...state, at: Date.now() }
}

/** Whether the Activity link carries a dot. */
export function useActivityDot(): boolean {
  const dot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  useEffect(() => {
    void refreshActivityDot()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshActivityDot()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
  return dot
}

/** Tests only: back to a fresh tab. */
export function __resetActivityDotForTests(): void {
  state = { dot: false, at: 0 }
  pageOwned = false
  inflight = null
  listeners.clear()
}
