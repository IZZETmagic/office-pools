import { beforeEach, expect, it, vi } from 'vitest'

const send = vi.hoisted(() => vi.fn())
vi.mock('../apns', () => ({ sendPushToUsers: send }))

import { newsPhonePeople, pushNews } from '../news'

/** Just enough of the client for two paged reads. */
const db = (tables: Record<string, Array<Record<string, unknown>>>) => ({
  from: (t: string) => {
    let rows = tables[t]
    const q = {
      select: () => q, order: () => q,
      eq: (col: string, v: unknown) => { rows = rows.filter((r) => r[col] === v); return q },
      range: async (a: number, b: number) => ({ data: rows.slice(a, b + 1), error: null }),
    }
    return q
  },
}) as never
const M = { title: 'Hi', body: 'There', path: '/pools' }

beforeEach(() => { send.mockReset().mockImplementation(async (ids: string[]) => ({ sent: ids.length, total: ids.length })) })

it('is whoever switched it on and has a phone, once each', async () => {
  const people = await newsPhonePeople(db({
    push_notification_preferences: [{ user_id: 'on', news: true }, { user_id: 'on-no-phone', news: true }, { user_id: 'off', news: false }],
    push_tokens: [{ user_id: 'on' }, { user_id: 'on' }, { user_id: 'off' }, { user_id: 'never-asked' }],
  }))
  expect(people).toEqual(['on'])
})

it('goes in batches, as News, with the page it opens', async () => {
  const people = Array.from({ length: 120 }, (_, i) => `u${i}`)
  expect(await pushNews(people, M)).toEqual({ sent: 120, total: 120, finished: true })
  expect(send.mock.calls.map((c) => c[0].length)).toEqual([50, 50, 20])
  expect(send.mock.calls[0].slice(1)).toEqual([{ title: 'Hi', body: 'There', data: { type: 'news', path: '/pools' } }, 'sportpool_news_push'])
  await pushNews(['u1'], { ...M, path: null })
  expect(send.mock.lastCall![1].data).toEqual({ type: 'news' })
})

it('stops at a failure, and says how far it got', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  send.mockResolvedValueOnce({ sent: 49, total: 50 }).mockRejectedValueOnce(new Error('offline'))
  expect(await pushNews(Array.from({ length: 120 }, (_, i) => `u${i}`), M)).toEqual({ sent: 49, total: 50, finished: false })
  expect(send).toHaveBeenCalledTimes(2)
})
