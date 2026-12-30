import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ create: vi.fn(), send: vi.fn(), get: vi.fn(), everyone: ['mia@example.com', 'leo@example.com'], topic: 't-news' as string | undefined, phones: ['mia'], push: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: vi.fn(() => ({})) }))
vi.mock('@/lib/email/resend', () => ({ getResendClient: () => ({ broadcasts: { create: h.create, send: h.send, get: h.get } }) }))
vi.mock('@/lib/email/segments', () => ({ querySegment: async () => h.everyone.map((email) => ({ email, user_id: email })) }))
vi.mock('@/lib/email/topics', () => ({ TOPICS: new Proxy({}, { get: (_t, k) => (k === 'NEWS' ? h.topic : undefined) }) }))
vi.mock('@/lib/supabase/paginate', () => ({ fetchAllRows: async () => [{ user_id: 'leo@example.com' }] }))

vi.mock('@/lib/push/news', () => ({ newsPhonePeople: async () => h.phones, pushNews: h.push }))

import { fakeDb } from '@/lib/crews/__tests__/fakeDb'
import { broadcastEmail } from '@/lib/email/broadcastEmail'
import { changeBanner, sendBroadcast, takeDown } from '../actions/broadcast'
import { readBroadcast, readSent } from '../read/broadcast'

const ID = '00000000-0000-4000-8000-000000000001'
const staff = { account_id: 'staff-1', name: 'Alex Reed', email: 'alex@sportpool.io', role: 'super_admin' as const, active: true }
const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString()
const BOTH = { id: ID, banner: true, email: true, title: 'Trophies are here', body: 'Every pool has trophies.', label: 'See yours', page: 'sportpool.io/pools', tone: 'news', until: hours(48), confirm: 'SEND' }
const EMAIL = { ...BOTH, banner: false }
const BANNER = { ...BOTH, email: false }
const PUSH = { ...BOTH, banner: false, email: false, push: true, label: '' }

function world(seed = {}, rules: Parameters<typeof fakeDb>[2] = {}, putFails?: { message: string; code?: string }) {
  const db = fakeDb({ staff_log: [], site_banners: [], site_emails: [], site_pushes: [], ...seed }, {}, { unique: { site_emails: 'id', site_pushes: 'id' }, ...rules })
  const put = vi.fn()
  const admin = Object.assign(Object.create(db.client as object), {
    rpc: async (fn: string, args: Record<string, unknown>) => (fn === 'staff_put_banner' ? (put(args), { data: null, error: putFails ?? null }) : (db.client as never as { rpc: (...a: unknown[]) => unknown }).rpc(fn, args)),
  }) as never
  return { ...db, by: { admin, staff }, admin, put, log: () => db.tables.staff_log.map((l) => l.summary) }
}

beforeEach(() => {
  vi.stubEnv('VERCEL_ENV', 'production')
  vi.stubEnv('RESEND_AUDIENCE_ID', 'seg-general')
  h.topic = 't-news'
  h.create.mockReset().mockResolvedValue({ data: { id: 'bc-1' }, error: null })
  h.send.mockReset().mockResolvedValue({ error: null })
  h.get.mockReset()
  h.phones = ['mia']
  h.push.mockReset().mockResolvedValue({ sent: 2, total: 2, finished: true })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('sending', () => {
  it('both ways: the General list with the News topic, then the banner, under one id and one time', async () => {
    const w = world()
    expect(await sendBroadcast(w.by, BOTH)).toEqual({ done: 'Email sent and banner ready' })
    expect(h.create).toHaveBeenCalledWith(expect.objectContaining({ segmentId: 'seg-general', topicId: 't-news', subject: 'Trophies are here' }))
    expect(h.send.mock.calls).toEqual([['bc-1']])
    // One of the two has News switched off
    expect(w.tables.site_emails).toEqual([expect.objectContaining({ id: ID, recipient_count: 1, broadcast_id: 'bc-1', sent_at: expect.any(String), created_by: 'staff-1' })])
    expect(w.put.mock.calls).toEqual([[expect.objectContaining({ p_id: ID, p_at: w.tables.site_emails[0].created_at, p_link_path: '/pools', p_from: null })]])
    expect(w.log()).toEqual(['Sent a broadcast by email and banner: “Trophies are here”'])
  })
  it('only what was ticked', async () => {
    const w = world()
    await sendBroadcast(w.by, BANNER)
    expect(h.create).not.toHaveBeenCalled()
    await sendBroadcast(w.by, EMAIL)
    expect(w.put).toHaveBeenCalledTimes(1)
    expect(h.send).toHaveBeenCalledTimes(1)
  })
  it.each([
    ['nothing ticked', { ...BOTH, email: false, banner: false }], ['a smaller audience', { ...BOTH, to: 'pool_admins' }], ['no confirmation', { ...BOTH, confirm: 'send' }],
    ['another site', { ...BOTH, page: 'https://evil.com' }], ['a button with no page', { ...BOTH, page: '' }], ['a page with no button', { ...BOTH, label: '' }],
    ['a long title', { ...BOTH, title: 'x'.repeat(61) }], ['a long message', { ...BOTH, body: 'x'.repeat(141) }], ['a merge tag', { ...BOTH, title: 'Hi {{{contact.email}}}' }],
    ['until in the past', { ...BOTH, until: hours(-1) }], ['until before from', { ...BOTH, from: hours(72) }], ['no id', { ...BOTH, id: 'x' }], ['a strange look', { ...BOTH, tone: 'loud' }],
  ])('refuses %s, before anything happens', async (_n, asked) => {
    const w = world()
    await expect(sendBroadcast(w.by, asked)).rejects.toMatchObject({ status: 400 })
    expect([w.log(), w.tables.site_emails, w.put.mock.calls, h.create.mock.calls]).toEqual([[], [], [], []])
  })
  it('no email from anywhere but the live website, or without the News topic', async () => {
    const w = world()
    vi.stubEnv('VERCEL_ENV', 'preview')
    await expect(sendBroadcast(w.by, EMAIL)).rejects.toThrow('live website')
    vi.stubEnv('VERCEL_ENV', 'production')
    h.topic = undefined
    await expect(sendBroadcast(w.by, EMAIL)).rejects.toThrow('RESEND_TOPIC_NEWS')
    expect(h.create).not.toHaveBeenCalled()
  })
  it('the log can’t be written: nothing is sent', async () => {
    const w = world({}, { fail: (t, op) => (t === 'staff_log' && op === 'insert' ? 'log is down' : null) })
    await expect(sendBroadcast(w.by, BOTH)).rejects.toThrow('log is down')
    expect([w.tables.site_emails, w.put.mock.calls, h.create.mock.calls]).toEqual([[], [], []])
  })
})

describe('an important notice', () => {
  it('reaches people who turned News off, with no topic for Resend to skip them by', async () => {
    const w = world()
    h.topic = undefined // it doesn't need one
    await sendBroadcast(w.by, { ...EMAIL, important: true })
    expect(h.create).toHaveBeenCalledTimes(1)
    expect(h.create.mock.calls[0][0]).not.toHaveProperty('topicId')
    expect(h.create.mock.calls[0][0]).toMatchObject({ segmentId: 'seg-general', html: expect.stringContaining('RESEND_UNSUBSCRIBE_URL') })
    expect(w.tables.site_emails[0].recipient_count).toBe(2)
    expect(w.log()).toEqual(['Sent an important notice by email: “Trophies are here”'])
  })
  it('needs SEND typed, an email, and only counts when it is plainly asked for', async () => {
    const w = world()
    await expect(sendBroadcast(w.by, { ...EMAIL, important: true, confirm: '' })).rejects.toThrow('Type SEND')
    await expect(sendBroadcast(w.by, { ...BANNER, important: true })).rejects.toThrow('goes by email')
    await expect(sendBroadcast(w.by, { ...PUSH, important: true })).rejects.toThrow('goes by email')
    expect(h.create).not.toHaveBeenCalled()
    await sendBroadcast(w.by, { ...EMAIL, important: 'yes' })
    expect(h.create.mock.calls[0][0]).toMatchObject({ topicId: 't-news' })
  })
  it('never twice', async () => {
    const w = world()
    await sendBroadcast(w.by, { ...EMAIL, important: true })
    await expect(sendBroadcast(w.by, { ...EMAIL, important: true })).rejects.toMatchObject({ status: 409 })
    expect(h.send).toHaveBeenCalledTimes(1)
  })
})

describe('never twice', () => {
  it('the same message again is refused, together or one after the other', async () => {
    const w = world()
    const two = await Promise.allSettled([sendBroadcast(w.by, EMAIL), sendBroadcast(w.by, EMAIL)])
    expect(two.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    await expect(sendBroadcast(w.by, EMAIL)).rejects.toMatchObject({ status: 409 })
    expect(h.send).toHaveBeenCalledTimes(1)
  })
  it('certainly didn’t go: says so, no banner, and the same message can be sent again', async () => {
    const w = world()
    h.create.mockResolvedValueOnce({ data: null, error: { message: 'no' } })
    await expect(sendBroadcast(w.by, BOTH)).rejects.toThrow('Nothing was sent')
    h.send.mockResolvedValueOnce({ error: { statusCode: 422 } })
    await expect(sendBroadcast(w.by, BOTH)).rejects.toThrow('Nothing was sent')
    expect(w.put).not.toHaveBeenCalled()
    expect(await sendBroadcast(w.by, BOTH)).toEqual({ done: 'Email sent and banner ready' })
  })
  it('no answer, but Resend has it queued: it went', async () => {
    const w = world()
    h.send.mockResolvedValueOnce({ error: { statusCode: null } })
    h.get.mockResolvedValueOnce({ data: { status: 'queued' } })
    expect(await sendBroadcast(w.by, EMAIL)).toEqual({ done: 'Email sent' })
  })
  it('nobody can tell: says so, and won’t send it again', async () => {
    const w = world()
    h.send.mockResolvedValueOnce({ error: { statusCode: null } })
    h.get.mockRejectedValueOnce(new Error('offline'))
    await expect(sendBroadcast(w.by, EMAIL)).rejects.toThrow('Check Resend')
    expect(w.tables.site_emails).toEqual([expect.objectContaining({ broadcast_id: 'bc-1', sent_at: null })])
    await expect(sendBroadcast(w.by, EMAIL)).rejects.toMatchObject({ status: 409 })
    expect(h.send).toHaveBeenCalledTimes(1)
  })
  it('the email went and the banner didn’t: says both', async () => {
    expect(await sendBroadcast(world({}, {}, { message: 'no' }).by, BOTH)).toEqual({ done: 'Email sent', but: 'The banner didn’t go up.' })
  })
})

const row = (id: string, more = {}) => ({ id, title: id, body: 'B', link_label: null, link_path: null, tone: 'news', shows_from: hours(-5), shows_until: hours(5), created_at: hours(-5), ended_at: null, ...more })

describe('a phone notification', () => {
  it('alone: to whoever switched it on, opening a page without a button’s words', async () => {
    const w = world()
    expect(await sendBroadcast(w.by, PUSH)).toEqual({ done: 'Notification sent' })
    expect(h.push.mock.calls).toEqual([[['mia'], expect.objectContaining({ title: 'Trophies are here', body: 'Every pool has trophies.', path: '/pools' })]])
    expect(w.tables.site_pushes).toEqual([expect.objectContaining({ id: ID, link_path: '/pools', recipient_count: 1, phone_count: 2, sent_at: expect.any(String) })])
    expect([h.create.mock.calls, w.put.mock.calls]).toEqual([[], []])
    expect(w.log()).toEqual(['Sent a broadcast by notification: “Trophies are here”'])
  })
  it('ignores a button’s words left over from a banner', async () => {
    const w = world()
    await sendBroadcast(w.by, { ...PUSH, label: 'See yours', page: '' })
    expect(w.tables.site_pushes[0].link_path).toBeNull()
  })
  it('all three, under one id and one time', async () => {
    const w = world()
    expect(await sendBroadcast(w.by, { ...BOTH, push: true })).toEqual({ done: 'Email and notification sent and banner ready' })
    expect(w.tables.site_pushes[0].created_at).toBe(w.tables.site_emails[0].created_at)
    expect(w.put).toHaveBeenCalledWith(expect.objectContaining({ p_id: ID, p_at: w.tables.site_emails[0].created_at }))
    expect(w.log()).toEqual(['Sent a broadcast by email, notification and banner: “Trophies are here”'])
  })
  it.each([['no confirmation', { ...PUSH, confirm: '' }], ['another site', { ...PUSH, page: 'https://evil.com' }]])('refuses %s', async (_n, asked) => {
    await expect(sendBroadcast(world().by, asked)).rejects.toMatchObject({ status: 400 })
    expect(h.push).not.toHaveBeenCalled()
  })
  it('not from anywhere but the live website, or with nobody to send to', async () => {
    const w = world()
    vi.stubEnv('VERCEL_ENV', 'preview')
    await expect(sendBroadcast(w.by, PUSH)).rejects.toThrow('live website')
    vi.stubEnv('VERCEL_ENV', 'production')
    h.phones = []
    await expect(sendBroadcast(w.by, { ...BOTH, push: true })).rejects.toThrow('Nobody has switched on')
    expect([h.push.mock.calls, h.create.mock.calls, w.log()]).toEqual([[], [], []])
  })
  it('never twice, pressed together or later', async () => {
    const w = world()
    const two = await Promise.allSettled([sendBroadcast(w.by, PUSH), sendBroadcast(w.by, PUSH)])
    expect(two.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    await expect(sendBroadcast(w.by, PUSH)).rejects.toMatchObject({ status: 409 })
    expect(h.push).toHaveBeenCalledTimes(1)
  })
  it('no phone was tried: nothing went, no banner, and it can be sent again', async () => {
    const w = world()
    h.push.mockResolvedValueOnce({ sent: 0, total: 0, finished: false })
    await expect(sendBroadcast(w.by, { ...PUSH, banner: true, label: 'Go' })).rejects.toThrow('Nothing was sent')
    expect([w.tables.site_pushes, w.put.mock.calls]).toEqual([[], []])
    expect(await sendBroadcast(w.by, PUSH)).toEqual({ done: 'Notification sent' })
  })
  it('stopped part-way: says so, and can’t go again', async () => {
    const w = world()
    h.push.mockResolvedValueOnce({ sent: 50, total: 52, finished: false })
    expect(await sendBroadcast(w.by, PUSH)).toEqual({ done: 'Notification sent', but: 'The notification stopped part-way.' })
    expect(w.tables.site_pushes).toEqual([expect.objectContaining({ phone_count: 50, sent_at: null })])
    await expect(sendBroadcast(w.by, PUSH)).rejects.toMatchObject({ status: 409 })
  })
  it('the email went and the notification didn’t: says both, and the banner still goes up', async () => {
    const w = world()
    h.push.mockResolvedValueOnce({ sent: 0, total: 0, finished: true })
    expect(await sendBroadcast(w.by, { ...BOTH, push: true })).toEqual({ done: 'Email sent and banner ready', but: 'The notification didn’t go.' })
    expect(w.put).toHaveBeenCalledTimes(1)
  })
})

describe('changing and taking down', () => {
  it('changes one that’s up', async () => {
    const w = world({ site_banners: [row(ID)] })
    await changeBanner(w.by, ID, { ...BANNER, title: 'New words' })
    expect(w.tables.site_banners[0]).toMatchObject({ title: 'New words', link_path: '/pools', ended_at: null })
  })
  it('takes one down, with a reason', async () => {
    const w = world({ site_banners: [row(ID)] })
    await expect(takeDown(w.by, ID, {})).rejects.toThrow('Say why.')
    await takeDown(w.by, ID, { why: 'Fixed' })
    expect(w.tables.site_banners[0]).toMatchObject({ ended_at: expect.any(String), ended_by: 'staff-1' })
    expect(w.tables.staff_log[0]).toMatchObject({ kind: 'take_down_banner', why: 'Fixed' })
    await expect(takeDown(w.by, ID, { why: 'Again' })).rejects.toMatchObject({ status: 409 })
    await expect(changeBanner(w.by, ID, BANNER)).rejects.toMatchObject({ status: 409 })
  })
})

describe('reading', () => {
  it('what’s showing, what’s booked, and how many an email reaches', async () => {
    const w = world({
      site_banners: [row('later', { shows_from: hours(50), shows_until: hours(60) }), row('now'), row('over', { shows_until: hours(-1) }), row('down', { ended_at: hours(-1) })],
      users: [{ email: 'a' }, { email: 'b' }, { email: null }], notification_preferences: [{ category: 'NEWS', channel: 'email', enabled: false }],
    })
    const got = await readBroadcast(w.admin)
    expect([got.showing?.id, got.next.map((b) => b.id), got.everyone, got.members, got.phones]).toEqual(['now', ['later'], 1, 2, 1])
  })
  it('one row for a message sent both ways; none for a banner nobody could have seen', async () => {
    vi.stubEnv('RESEND_API_KEY', 'made-up')
    const asked = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data: [{ broadcast_id: 'bc-1', delivered: 90, unique_opened: 40 }] }))
    const at = hours(-5)
    const db = fakeDb({
      site_banners: [row('both', { created_at: at }), row('booked', { shows_from: hours(5), created_at: hours(-1) }), row('called-off', { shows_from: hours(5), ended_at: hours(-1), created_at: hours(-2) })],
      site_emails: [{ id: 'both', title: 'both', created_at: at, recipient_count: 100, broadcast_id: 'bc-1', sent_at: at }, { id: 'lost', title: 'lost', created_at: hours(-9), recipient_count: 100, broadcast_id: 'bc-2', sent_at: null }],
      site_pushes: [{ id: 'both', title: 'both', created_at: at, recipient_count: 8, phone_count: 9, sent_at: at }, { id: 'half', title: 'half', created_at: hours(-10), recipient_count: 80, phone_count: null, sent_at: null }],
    }, { staff_banner_reach: [{ banner_id: 'both', seen: 12, closed: 3 }] })
    const page = await readSent(db.client, null)
    expect(page.rows).toEqual([
      { id: 'both', at, when: at, title: 'both', banner: { showing: true, seen: 12, closed: 3 }, email: { sent: true, to: 100, delivered: 90, opened: 40 }, push: { sent: true, to: 8, phones: 9 } },
      expect.objectContaining({ id: 'lost', banner: null, email: { sent: false, to: 100, delivered: null, opened: null }, push: null }),
      expect.objectContaining({ id: 'half', banner: null, email: null, push: { sent: false, to: 80, phones: null } }),
    ])
    asked.mockRejectedValue(new Error('offline'))
    expect((await readSent(db.client, null)).rows[0].email).toMatchObject({ delivered: null, opened: null })
    asked.mockRestore()
  })
})

it('what staff type is text in the email, never HTML', () => {
  const html = broadcastEmail({ title: 'A < B & C', body: '<img src=x onerror=alert(1)> "hi"', link: { label: '<b>Go</b>', path: '/pools?a=1&b=2' } })
  expect(html).not.toMatch(/<img src=x|<b>Go/)
  expect(html).toContain('A &lt; B &amp; C')
  expect(html).toContain('href="https://sportpool.io/pools?a=1&amp;b=2"')
  expect(html).toContain('{{{contact.first_name|there}}}')
  expect(html).toContain('{{{RESEND_UNSUBSCRIBE_URL}}}')
})
