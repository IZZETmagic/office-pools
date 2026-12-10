'use client'

// =============================================================
// ONE TOPIC, SEVERAL HOLDERS (website)
// =============================================================
// A port of the app's `mobile/lib/realtimeLease.ts`, for the same reason.
//
// ⚠ `supabase.channel(topic)` RETURNS THE SAME OBJECT FOR THE SAME TOPIC. The
// browser client is a singleton (@supabase/ssr caches it), and realtime-js
// 2.95's `channel()` looks the topic up in `getChannels()` and hands back the
// one it already has. So `removeChannel()` is not "my subscription ends", it
// is "this topic ends, for everybody", silently.
//
// That stayed harmless while each private topic had one holder. Item 6 of
// drafts/2026-12-09_finishing_the_open_recommendations_plan.md (chat leaves
// the change feed) puts three holders on `pool:{id}` on one pool page: the
// Banter tab, the unread counter, and the pinned card. Without this, leaving
// the Banter tab would quietly stop the unread counter.
//
// What it does: counts holders per topic and removes the channel only when the
// last one lets go. Each holder's handler goes in a removable Set behind ONE
// binding per (topic, event), because a channel binding cannot be taken off
// again.
// =============================================================

import type { RealtimeChannel } from '@supabase/supabase-js'

import { createClient } from '@/lib/supabase/client'

/** The half of a broadcast message anything here reads. */
export type BroadcastMessage = { payload?: unknown }

export type BroadcastHandler = (message: BroadcastMessage) => void

type Entry = {
  channel: RealtimeChannel
  handlers: Map<string, Set<BroadcastHandler>>
  holders: number
}

const entries = new Map<string, Entry>()

/**
 * Hold a private broadcast topic until the returned function is called. The
 * channel is removed only when the last holder releases.
 *
 * ⚠ `setAuth()` BEFORE `subscribe()`. A private channel joined without the
 * user's JWT fails its access rule and receives nothing, with no error.
 */
export function leaseBroadcast(
  topic: string,
  event: string,
  handler: BroadcastHandler,
): () => void {
  const supabase = createClient()
  let entry = entries.get(topic)

  if (!entry) {
    const channel = supabase.channel(topic, { config: { private: true } })
    const created: Entry = { channel, handlers: new Map(), holders: 0 }
    entries.set(topic, created)
    entry = created
    void Promise.resolve(supabase.realtime.setAuth()).then(() => {
      // Released before the JWT landed (a fast navigation): joining now would
      // hold a topic nobody wants, and nothing would ever leave it.
      if (entries.get(topic) === created) channel.subscribe()
    })
  }

  let handlers = entry.handlers.get(event)
  if (!handlers) {
    const created = new Set<BroadcastHandler>()
    entry.handlers.set(event, created)
    handlers = created
    // Iterated over a copy: a handler that releases its own lease mid-call
    // would otherwise change the Set under the loop.
    entry.channel.on('broadcast', { event }, (message) => {
      for (const h of [...created]) h(message as BroadcastMessage)
    })
  }

  handlers.add(handler)
  entry.holders += 1

  let released = false
  return () => {
    // React can run a cleanup twice (StrictMode in development).
    if (released) return
    released = true

    const current = entries.get(topic)
    if (!current) return
    current.handlers.get(event)?.delete(handler)
    current.holders -= 1
    if (current.holders > 0) return

    entries.delete(topic)
    void supabase.removeChannel(current.channel)
  }
}

/** Topics currently held, for tests. */
export function heldTopics(): string[] {
  return [...entries.keys()]
}
