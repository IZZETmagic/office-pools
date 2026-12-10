import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The lease is mocked: what is under test is the debounce around it.
type Handler = (message: { payload?: unknown }) => void
const leases: Array<{ topic: string; event: string; handler: Handler; released: boolean }> = []
vi.mock('../realtimeLease', () => ({
  leaseBroadcast: (topic: string, event: string, handler: Handler) => {
    const lease = { topic, event, handler, released: false }
    leases.push(lease)
    return () => {
      lease.released = true
    }
  },
}))

const { leaseMemberChanges, MEMBER_CHANGE_QUIET_MS, MEMBER_CHANGE_JITTER_MS } = await import(
  '../memberChanges'
)

beforeEach(() => {
  leases.length = 0
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('leaseMemberChanges', () => {
  it("listens for member_change on the pool's own channel", () => {
    const release = leaseMemberChanges('p1', vi.fn(), () => 0)
    expect(leases).toHaveLength(1)
    expect(leases[0]).toMatchObject({ topic: 'pool:p1', event: 'member_change' })
    release()
    expect(leases[0].released).toBe(true)
  })

  it('turns a burst into one reload, after the quiet time', () => {
    const onChange = vi.fn()
    const release = leaseMemberChanges('p1', onChange, () => 0)
    leases[0].handler({ payload: { op: 'INSERT' } })
    vi.advanceTimersByTime(MEMBER_CHANGE_QUIET_MS - 100)
    leases[0].handler({ payload: { op: 'INSERT' } })
    vi.advanceTimersByTime(MEMBER_CHANGE_QUIET_MS - 1)
    expect(onChange).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onChange).toHaveBeenCalledTimes(1)
    release()
  })

  it('adds up to the jitter, so a pool does not reload in one second', () => {
    const onChange = vi.fn()
    const release = leaseMemberChanges('p1', onChange, () => 1)
    leases[0].handler({})
    vi.advanceTimersByTime(MEMBER_CHANGE_QUIET_MS + MEMBER_CHANGE_JITTER_MS - 1)
    expect(onChange).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onChange).toHaveBeenCalledTimes(1)
    release()
  })

  it("hands over when the burst's first message arrived", () => {
    vi.setSystemTime(new Date('2026-12-10T03:00:00Z'))
    const onChange = vi.fn()
    const release = leaseMemberChanges('p1', onChange, () => 0)
    const first = Date.now()
    leases[0].handler({})
    vi.advanceTimersByTime(200)
    leases[0].handler({})
    vi.advanceTimersByTime(MEMBER_CHANGE_QUIET_MS)
    expect(onChange).toHaveBeenCalledWith(first)
    release()
  })

  it('drops a reload still pending when released', () => {
    const onChange = vi.fn()
    const release = leaseMemberChanges('p1', onChange, () => 0)
    leases[0].handler({})
    release()
    vi.advanceTimersByTime(5000)
    expect(onChange).not.toHaveBeenCalled()
  })
})
