// POST /api/notifications/deadline-changed — second full review R1-03 (fix 4).
// Pinned: it announces the pool's STORED deadline, once per value; the body's date must agree
// with it; league, archived and past-deadline pools are refused; a repeat sends nothing; a
// changed deadline sends again; a non-admin is refused. Nothing real is sent — the senders are mocks.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  caller: 'boss',
  db: null as null | { client: never; tables: Record<string, Array<Record<string, unknown>>> },
}))

vi.mock('@/lib/auth', () => ({
  requireAuth: async () => ({ data: { supabase: h.db!.client, userData: { user_id: h.caller } }, error: null }),
}))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => h.db!.client }))
vi.mock('@/lib/email/send', () => ({ sendBatchEmails: vi.fn(async () => ({ success: true })) }))
vi.mock('@/lib/push/apns', () => ({ sendPushToUsers: vi.fn(async () => ({ sent: 1 })) }))
vi.mock('@/lib/email/templates', () => ({
  deadlineChangedTemplate: vi.fn((a: { newDeadline: string }) => ({ subject: 'Deadline Changed', html: a.newDeadline })),
}))

import { POST } from '../route'
import { sendBatchEmails } from '@/lib/email/send'
import { sendPushToUsers } from '@/lib/push/apns'
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'

const FUTURE = '2030-06-11T16:00:00+00:00'
const LATER = '2030-06-12T16:00:00+00:00'

const call = async (newDeadline: string = FUTURE) => {
  const res = await POST({ json: async () => ({ pool_id: 'p1', new_deadline: newDeadline }) } as unknown as NextRequest)
  return { status: res.status, body: await res.json() }
}
const pool = () => h.db!.tables.pools[0]

beforeEach(() => {
  h.caller = 'boss'
  h.db = fakeDb({
    pool_members: [
      { pool_id: 'p1', user_id: 'boss', role: 'admin' },
      { pool_id: 'p1', user_id: 'm1', role: 'player', users: { email: 'm1@example.com', username: 'm1', full_name: 'Member One' } },
    ],
    pools: [{
      pool_id: 'p1', pool_name: 'Office Cup', league_season_id: null, archived_at: null,
      prediction_deadline: FUTURE, prediction_deadline_announced: null,
    }],
  }) as never
  vi.mocked(sendBatchEmails).mockClear()
  vi.mocked(sendPushToUsers).mockClear()
})

describe('the deadline is announced once per value', () => {
  it('the first call tells every other member, and records the deadline', async () => {
    expect(await call()).toEqual({ status: 200, body: { sent: true, count: 1 } })
    expect(sendBatchEmails).toHaveBeenCalledTimes(1)
    expect(sendPushToUsers).toHaveBeenCalledTimes(1)
    expect(pool().prediction_deadline_announced).toBe(FUTURE)
  })

  it('a repeat sends nothing', async () => {
    await call()
    vi.mocked(sendBatchEmails).mockClear()
    const again = await call()
    expect(again.status).toBe(409)
    expect(sendBatchEmails).not.toHaveBeenCalled()
  })

  it('a deadline moved again is announced again', async () => {
    await call()
    pool().prediction_deadline = LATER
    vi.mocked(sendBatchEmails).mockClear()
    expect((await call(LATER)).status).toBe(200)
    expect(sendBatchEmails).toHaveBeenCalledTimes(1)
    expect(pool().prediction_deadline_announced).toBe(LATER)
  })

  it('announces the STORED deadline, not the date in the request', async () => {
    await call('2030-06-11T16:00:30Z') // within a minute of the stored value
    const html = (vi.mocked(sendBatchEmails).mock.calls[0][0] as Array<{ html: string }>)[0].html
    expect(html).toBe(new Date(FUTURE).toLocaleString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    }))
  })
})

describe('nothing is sent when', () => {
  it('the date sent is not the pool’s deadline', async () => {
    expect((await call('2031-01-01T00:00:00Z')).status).toBe(409)
    expect(sendBatchEmails).not.toHaveBeenCalled()
    expect(pool().prediction_deadline_announced).toBeNull()
  })

  it('the deadline has passed', async () => {
    pool().prediction_deadline = '2020-01-01T00:00:00+00:00'
    expect((await call('2020-01-01T00:00:00Z')).status).toBe(409)
    expect(sendBatchEmails).not.toHaveBeenCalled()
  })

  it('it is a league pool', async () => {
    pool().league_season_id = 'season-1'
    expect((await call()).status).toBe(409)
    expect(sendBatchEmails).not.toHaveBeenCalled()
  })

  it('the pool is archived', async () => {
    pool().archived_at = '2026-08-01T00:00:00+00:00'
    expect((await call()).status).toBe(409)
    expect(sendBatchEmails).not.toHaveBeenCalled()
  })

  it('the caller is not the pool admin', async () => {
    h.caller = 'm1'
    expect((await call()).status).toBe(403)
    expect(sendBatchEmails).not.toHaveBeenCalled()
  })
})
