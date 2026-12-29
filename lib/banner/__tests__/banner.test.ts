import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeDb } from '@/lib/crews/__tests__/fakeDb'
import { currentBanner, markBanner } from '../current'
import { sitePage } from '../page'

const NOW = new Date('2026-12-28T12:00:00.000Z')
const banner = (more = {}) => ({
  id: 'b1', title: 'Picks close early', body: 'Matchweek 19 closes Wednesday.', link_label: 'My pools', link_path: '/pools', tone: 'news',
  shows_from: '2026-12-28T09:00:00.000Z', shows_until: '2026-12-30T19:30:00.000Z', ended_at: null, ...more,
})
const see = (banners: object[], views: object[] = [], now = NOW) =>
  currentBanner(fakeDb({ site_banners: banners as never, site_banner_views: views as never }).client, 'mia', now)

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))

describe('the banner on Home', () => {
  it('shows between its two times', async () => {
    expect(await see([banner()])).toEqual({
      id: 'b1', title: 'Picks close early', body: 'Matchweek 19 closes Wednesday.', link: { label: 'My pools', path: '/pools' }, tone: 'news', until: '2026-12-30T19:30:00.000Z', seen: false,
    })
  })
  it('none before “from”, none at or after “until”, none once taken down', async () => {
    expect(await see([banner({ shows_from: '2026-12-28T12:00:01.000Z' })])).toBeNull()
    expect(await see([banner()], [], new Date('2026-12-30T19:30:00.000Z'))).toBeNull()
    expect(await see([banner({ ended_at: '2026-12-28T10:00:00.000Z' })])).toBeNull()
  })
  it('closed stays closed, for that member only — a Problem too', async () => {
    const closed = { banner_id: 'b1', user_id: 'mia', closed_at: '2026-12-28T11:00:00.000Z' }
    expect(await see([banner({ tone: 'problem' })], [closed])).toBeNull()
    expect(await see([banner()], [{ ...closed, user_id: 'leo' }])).not.toBeNull()
    expect((await see([banner()], [{ ...closed, closed_at: null }]))?.seen).toBe(true)
  })
  it('a database that can’t answer is no banner, never a broken Home', async () => {
    expect(await currentBanner(fakeDb({}, {}, { fail: () => 'relation "site_banners" does not exist' }).client, 'mia', NOW)).toBeNull()
  })
})

describe('seen and closed', () => {
  const world = () => fakeDb({ site_banner_views: [] }, {}, { unique: { site_banner_views: 'user_id' } })
  it('seen once; closing keeps when it was first seen; nothing opens it again', async () => {
    const db = world()
    await markBanner(db.client, 'mia', 'b1', false)
    const first = db.tables.site_banner_views[0].seen_at
    await markBanner(db.client, 'mia', 'b1', true)
    const closedAt = db.tables.site_banner_views[0].closed_at
    await markBanner(db.client, 'mia', 'b1', false)
    await markBanner(db.client, 'mia', 'b1', true)
    expect(db.tables.site_banner_views).toEqual([expect.objectContaining({ seen_at: first, closed_at: closedAt })])
    expect(closedAt).toBeTruthy()
  })
  it('closed before “seen” got through still counts as both', async () => {
    const db = world()
    await markBanner(db.client, 'mia', 'b1', true)
    expect(db.tables.site_banner_views[0]).toMatchObject({ seen_at: expect.any(String), closed_at: expect.any(String) })
  })
})

describe('the button only opens a SportPool page', () => {
  it.each([
    ['/pools', '/pools'], [' /pools?tab=discover ', '/pools?tab=discover'], ['sportpool.io/pools', '/pools'], ['https://sportpool.io/join/ABC123#x', '/join/ABC123#x'],
    ['www.sportpool.io', '/'], ['https://www.sportpool.io/faq', '/faq'], ['/a/../pools', '/pools'],
  ])('%s', (typed, path) => expect(sitePage(typed)).toBe(path))
  it.each([
    '', 'pools', 'https://evil.com/pools', 'http://sportpool.io/pools', '//evil.com', '/\\evil.com', '/.//evil.com', 'sportpool.io.evil.com', 'sportpool.io@evil.com', 'https://sportpool.io@evil.com',
    'https://me:x@sportpool.io/', 'https://sportpool.io:8080/', 'javascript:alert(1)', '/a b', '/staff', '/admin/super', '/api/me/banner', '/STAFF/x', `/${'x'.repeat(300)}`,
  ])('refuses %s', (typed) => expect(sitePage(typed)).toBeNull())
})
