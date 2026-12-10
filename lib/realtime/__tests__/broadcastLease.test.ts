import { beforeEach, describe, expect, it, vi } from 'vitest'

// The website's port of the app's lease (mobile/lib/__tests__/realtimeLease.test.ts
// tests the original). Mocked at the client boundary, reproducing the one
// behaviour that makes the module necessary: `channel(topic)` returns the SAME
// object for a topic, and removing it ends the topic for every holder.
// Verified against realtime-js 2.95.3, the version the website ships.
const channels = new Map<string, MockChannel>()

type Binding = { event: string; handler: (message: { payload?: unknown }) => void }

class MockChannel {
  bindings: Binding[] = []
  subscribed = false
  removed = false
  constructor(readonly topic: string) {}
  on(_type: string, filter: { event: string }, handler: Binding['handler']) {
    this.bindings.push({ event: filter.event, handler })
    return this
  }
  subscribe() {
    this.subscribed = true
    return this
  }
  emit(event: string, payload: unknown) {
    for (const b of this.bindings) if (b.event === event) b.handler({ payload })
  }
}

const client = {
  channel: (topic: string) => {
    const existing = channels.get(topic)
    if (existing) return existing
    const created = new MockChannel(topic)
    channels.set(topic, created)
    return created
  },
  removeChannel: (channel: MockChannel) => {
    channel.removed = true
    channels.delete(channel.topic)
    return Promise.resolve('ok')
  },
  realtime: { setAuth: () => Promise.resolve() },
}

vi.mock('@/lib/supabase/client', () => ({ createClient: () => client }))

const { leaseBroadcast, heldTopics } = await import('../broadcastLease')

const TOPIC = 'pool:p1'
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  channels.clear()
})

describe('leaseBroadcast (website)', () => {
  it('subscribes once for a topic however many holders it has', async () => {
    const a = leaseBroadcast(TOPIC, 'message_insert', vi.fn())
    const b = leaseBroadcast(TOPIC, 'pin_change', vi.fn())
    await flush()
    expect(channels.size).toBe(1)
    expect(channels.get(TOPIC)!.subscribed).toBe(true)
    a()
    b()
    expect(heldTopics()).toEqual([])
  })

  // ⚠ THE ONE THAT MATTERS: leaving the Banter tab must not stop the unread counter.
  it('keeps the topic alive while another holder remains', async () => {
    const banterTab = vi.fn()
    const unread = vi.fn()
    const releaseTab = leaseBroadcast(TOPIC, 'message_insert', banterTab)
    const releaseUnread = leaseBroadcast(TOPIC, 'message_insert', unread)
    await flush()

    releaseTab()
    expect(channels.get(TOPIC)?.removed).toBeFalsy()
    channels.get(TOPIC)!.emit('message_insert', { record: { pool_id: 'p1' } })
    expect(unread).toHaveBeenCalledTimes(1)
    expect(banterTab).not.toHaveBeenCalled()

    releaseUnread()
    expect(channels.get(TOPIC)).toBeUndefined()
  })

  it('binds each event once and fans it out', async () => {
    const first = vi.fn()
    const second = vi.fn()
    const r1 = leaseBroadcast(TOPIC, 'message_insert', first)
    const r2 = leaseBroadcast(TOPIC, 'message_insert', second)
    await flush()
    expect(channels.get(TOPIC)!.bindings.filter((b) => b.event === 'message_insert')).toHaveLength(1)
    channels.get(TOPIC)!.emit('message_insert', {})
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
    r1()
    r2()
  })

  it('survives a release being called twice', async () => {
    const other = vi.fn()
    const release = leaseBroadcast(TOPIC, 'message_insert', vi.fn())
    const keep = leaseBroadcast(TOPIC, 'message_insert', other)
    await flush()
    release()
    release()
    channels.get(TOPIC)!.emit('message_insert', {})
    expect(other).toHaveBeenCalledTimes(1)
    keep()
  })

  it('does not subscribe a topic released before the JWT resolved', async () => {
    const release = leaseBroadcast(TOPIC, 'message_insert', vi.fn())
    const channel = channels.get(TOPIC)!
    release()
    await flush()
    expect(channel.subscribed).toBe(false)
    expect(heldTopics()).toEqual([])
  })
})
