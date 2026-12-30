// What members are told when an admin turns Showdown chips on or off (lib/pools/chipsNotice.ts), against the
// in-memory database. Nothing is sent: the outbox is a stand-in.

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/notifications/outbox', () => ({
  enqueue: vi.fn(async (_admin: unknown, notices: unknown[]) => notices.map((_, i) => i + 1)),
}))

import { COMPOSERS } from '@/lib/notifications/composers'
import { enqueue, type NoticeInsert, type OutboxRow } from '@/lib/notifications/outbox'
import { fakeDb } from '../../crews/__tests__/fakeDb'
import { composeChipsOff, composeChipsOn, queueChipsNotice } from '../chipsNotice'

const ON_AT = '2027-01-04T10:00:00.123456+00:00'
const queued = vi.mocked(enqueue)
const sent = () => queued.mock.calls.flatMap((c) => c[1] as NoticeInsert[])

const world = (o: { from?: number | null; setAt?: string; archived?: boolean; members?: string[]; name?: string; weeks?: number } = {}) =>
  fakeDb({
    pools: [{
      pool_id: 'p1', pool_name: o.name ?? 'Monday Grief', archived_at: o.archived ? ON_AT : null,
      league_chips_from: o.from === undefined ? 21 : o.from, league_chips_set_at: o.setAt ?? ON_AT,
      season: { matchweek_count: o.weeks ?? 38 },
    }],
    pool_members: (o.members ?? ['boss', 'mia', 'leo']).map((user_id) => ({ pool_id: 'p1', user_id })),
    users: [{ user_id: 'mia', full_name: 'Mia Lowe', username: 'mia' }],
  }).client

const row = (o: Partial<OutboxRow> = {}): OutboxRow => ({
  outbox_id: 1, type_key: 'chips_on', user_id: 'mia', to_email: null, pool_id: 'p1', dedup_key: 'k',
  payload: { setAt: ON_AT }, channels: ['email', 'push'], event_at: ON_AT, deadline_at: null, expires_at: null,
  shadow: false, email_status: null, push_status: null, attempts: 1, ...o,
})
const compose = async (which: typeof composeChipsOn, client = world(), r = row()) => (await which(client, [r])).get(1)!
const message = async (...a: Parameters<typeof compose>) => {
  const c = await compose(...a)
  if ('skip' in c) throw new Error(`skipped: ${c.skip}`)
  return { push: c.push!, email: c.emails[0], emails: c.emails.length }
}

beforeEach(() => { queued.mockClear() })

describe('who is told', () => {
  it('queues every member but the admin, once each', async () => {
    const ids = await queueChipsNotice(world(), { poolId: 'p1', actorId: 'boss', on: true, setAt: ON_AT })
    expect(ids).toEqual([1, 2])
    expect(sent().map((n) => [n.type, n.userId, n.poolId])).toEqual([['chips_on', 'mia', 'p1'], ['chips_on', 'leo', 'p1']])
  })

  it('on, off and on again is three notices, and the same one twice is one', async () => {
    const at = (s: string) => `2027-01-04T10:0${s}:00+00:00`
    for (const [on, s] of [[true, '0'], [false, '1'], [true, '2'], [true, '2']] as const) {
      await queueChipsNotice(world({ members: ['boss', 'mia'] }), { poolId: 'p1', actorId: 'boss', on, setAt: at(s) })
    }
    expect(new Set(sent().map((n) => n.dedupKey)).size).toBe(3)
  })

  it('is good for 48 hours from the change, however late it is queued', async () => {
    await queueChipsNotice(world(), { poolId: 'p1', actorId: 'boss', on: true, setAt: ON_AT })
    expect(sent().map((n) => n.eventAt)).toEqual([ON_AT, ON_AT])
  })

  it('says nothing in a pool with nobody else in it', async () => {
    await queueChipsNotice(world({ members: ['boss'] }), { poolId: 'p1', actorId: 'boss', on: true, setAt: ON_AT })
    expect(sent()).toEqual([])
  })

  it('both kinds can be sent', () => {
    expect(COMPOSERS.chips_on).toBe(composeChipsOn)
    expect(COMPOSERS.chips_off).toBe(composeChipsOff)
  })
})

describe('chips on', () => {
  it('says when they start', async () => {
    const m = await message(composeChipsOn)
    expect(m.push).toEqual({
      title: 'Chips start at Matchweek 21',
      body: 'Monday Grief: three to play on your duels.',
      data: { type: 'chips_on', pool_id: 'p1' },
    })
    expect(m.emails).toBe(1)
    expect(m.email.subject).toBe('Chips start at Matchweek 21 in Monday Grief')
    expect(m.email.html).toContain('Mia Lowe')
    expect(m.email.html).toContain('/pools/p1')
    for (const chip of ['stakes', 'room', 'call']) expect(m.email.html).toContain(`/chips/${chip}-email.png`)
  })

  it('in the second half, they last until the season ends', async () => {
    const { email } = await message(composeChipsOn)
    expect(email.html).toContain('From Matchweek 21 everyone has three to play on their duels, once each before the season ends.')
  })

  it('in the first half, three new ones follow, even when there is one matchweek left in it', async () => {
    for (const from of [4, 19]) {
      const { email } = await message(composeChipsOn, world({ from }))
      expect(email.html).toContain(`From Matchweek ${from} everyone has three to play on their duels, once each, and three new ones from Matchweek 20.`)
    }
    const { email } = await message(composeChipsOn, world({ from: 17, weeks: 34 }))
    expect(email.html).toContain('three new ones from Matchweek 18.')
  })

  it('a pool name cannot write its own email', async () => {
    const { email } = await message(composeChipsOn, world({ name: '<a href="x">Free</a>' }))
    expect(email.html).not.toContain('<a href="x">')
    expect(email.html).toContain('&lt;a href=')
  })

  it.each([
    ['turned off since', { from: null }],
    ['turned off and on again since', { setAt: '2027-01-04T11:00:00+00:00' }],
    ['a member who has left', { members: ['boss'] }],
    ['a pool archived since', { archived: true }],
  ])('is not sent for %s', async (_, o) => {
    expect(await compose(composeChipsOn, world(o))).toEqual({ skip: 'no_longer_true' })
  })

  it('knows the same moment written another way', async () => {
    expect(await compose(composeChipsOn, world({ setAt: '2027-01-04T10:00:00.123456Z' }))).not.toHaveProperty('skip')
  })

  it('a pool that is gone', async () => {
    expect(await compose(composeChipsOn, world(), row({ pool_id: 'p2' }))).toEqual({ skip: 'not_found' })
  })

  it('a read that fails is tried again, never taken as "they left"', async () => {
    const broken = fakeDb({ pools: [], pool_members: [], users: [] }, {}, { fail: (t) => (t === 'pool_members' ? 'timed out' : null) })
    await expect(composeChipsOn(broken.client, [row()])).rejects.toThrow('timed out')
  })
})

describe('chips off', () => {
  const off = row({ type_key: 'chips_off' })

  it('says duels stay as they were', async () => {
    const m = await message(composeChipsOff, world({ from: null }), off)
    expect(m.push).toEqual({
      title: 'Chips are off',
      body: 'Monday Grief: duels stay as they were.',
      data: { type: 'chips_off', pool_id: 'p1' },
    })
    expect(m.email.subject).toBe('Chips are off in Monday Grief')
  })

  it('is not sent once they are back on', async () => {
    expect(await compose(composeChipsOff, world(), off)).toEqual({ skip: 'no_longer_true' })
  })
})
