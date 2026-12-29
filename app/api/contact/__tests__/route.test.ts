// POST /api/contact. Pinned: pressing Reply on a contact message writes to the person who sent it.
// The email comes from notifications@, so without a reply address the answer goes to ourselves.
//
// Resend's own client runs here and only the network is faked, on purpose: it reads `replyTo` and
// silently drops any other spelling, so a test on the payload we hand it would pass while nothing
// reached the email.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({ client: null as unknown }))

vi.mock('@/lib/email/resend', () => ({ getResendClient: () => h.client }))
vi.mock('@/lib/notifications/deliveries', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/notifications/deliveries')>()),
  recordDeliveries: vi.fn(async () => undefined),
}))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => ({}) }))

import { Resend } from 'resend'
import { POST } from '../route'

const FORM = { name: 'Mia', email: 'mia@example.com', category: 'email', poolCode: '', subject: 'Hello', message: 'A question' }
const fetchMock = vi.fn()

const post = (body: Record<string, unknown>) =>
  POST({ json: async () => body } as unknown as NextRequest, { params: Promise.resolve({}) })
const sentToResend = () => fetchMock.mock.calls.map((c) => JSON.parse(c[1].body))

beforeEach(() => {
  h.client = new Resend('re_test')
  fetchMock.mockReset().mockImplementation(async () => new Response(JSON.stringify({ id: 'em_1' }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('POST /api/contact', () => {
  it('goes to support, and Reply goes to the person who wrote', async () => {
    const res = await post(FORM)
    expect(res.status).toBe(200)
    expect(sentToResend()).toHaveLength(1)
    expect(sentToResend()[0]).toMatchObject({ to: ['support@sportpool.io'], reply_to: ['mia@example.com'] })
  })

  it('an address that is not valid is refused, never used as the reply address', async () => {
    const res = await post({ ...FORM, email: 'mia@example.com, leo@example.com' })
    expect(res.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
