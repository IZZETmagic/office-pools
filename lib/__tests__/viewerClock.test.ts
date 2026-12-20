import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatDayHeader, isKnownTimeZone, serverViewerClock, timeAgo } from '@/lib/viewerClock'

const root = path.resolve(__dirname, '../..')
const read = (file: string) => readFileSync(path.join(root, file), 'utf8')

// 15:31 UTC on 17 Dec 2026 — when the live #418 was reproduced; 11:31 in Bermuda.
const NOW = Date.parse('2026-12-17T15:31:00Z')
const utc = { now: NOW, timeZone: 'UTC' }
const bermuda = { now: NOW, timeZone: 'Atlantic/Bermuda' }

describe('serverViewerClock', () => {
  it('uses the visitor\'s zone from the header', () => {
    expect(serverViewerClock('America/Chicago', NOW)).toEqual({ now: NOW, timeZone: 'America/Chicago' })
  })

  it('names the server\'s own zone when the header is missing or unknown — never null', () => {
    const own = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect(serverViewerClock(null, NOW).timeZone).toBe(own)
    expect(serverViewerClock(undefined, NOW).timeZone).toBe(own)
    expect(serverViewerClock('', NOW).timeZone).toBe(own)
    expect(serverViewerClock('Not/A_Zone', NOW).timeZone).toBe(own)
  })

  it('isKnownTimeZone rejects junk without throwing', () => {
    expect(isKnownTimeZone('Atlantic/Bermuda')).toBe(true)
    expect(isKnownTimeZone('Not/A_Zone')).toBe(false)
    expect(isKnownTimeZone(null)).toBe(false)
  })
})

describe('formatDayHeader', () => {
  it('reads calendar days in the viewer\'s zone — the live Sep 11 / Sep 12 mismatch', () => {
    // 02:00 UTC on 12 Sep is 22:00 on 11 Sep in Bermuda.
    expect(formatDayHeader('2026-09-12T02:00:00Z', utc)).toBe('Sep 12')
    expect(formatDayHeader('2026-09-12T02:00:00Z', bermuda)).toBe('Sep 11')
  })

  it('says Today and Yesterday by the viewer\'s calendar, not the server\'s', () => {
    // 02:00 UTC on 17 Dec is 22:00 on 16 Dec in Bermuda.
    expect(formatDayHeader('2026-12-17T02:00:00Z', utc)).toBe('Today')
    expect(formatDayHeader('2026-12-17T02:00:00Z', bermuda)).toBe('Yesterday')
    expect(formatDayHeader('2026-12-16T12:00:00Z', utc)).toBe('Yesterday')
    expect(formatDayHeader('2026-12-15T23:00:00Z', utc)).toBe('Dec 15')
  })

  it('Yesterday is the calendar day before, across a 23-hour clock-change day', () => {
    // New York springs forward on 8 Mar 2026; 9 Mar 08:30 local, an item at 00:30 on 8 Mar local.
    const ny = { now: Date.parse('2026-03-09T12:30:00Z'), timeZone: 'America/New_York' }
    expect(formatDayHeader('2026-03-08T05:30:00Z', ny)).toBe('Yesterday')
  })

  it('crosses month and year ends', () => {
    const newYear = { now: Date.parse('2027-01-01T10:00:00Z'), timeZone: 'UTC' }
    expect(formatDayHeader('2026-12-31T18:00:00Z', newYear)).toBe('Yesterday')
  })

  it('an unreadable date does not throw', () => {
    expect(() => formatDayHeader('not a date', utc)).not.toThrow()
  })
})

describe('timeAgo', () => {
  it('counts from the clock\'s moment, not the runtime\'s', () => {
    expect(timeAgo('2026-12-17T15:30:40Z', utc)).toBe('just now')
    expect(timeAgo('2026-12-17T15:26:00Z', utc)).toBe('5m ago')
    expect(timeAgo('2026-12-17T12:31:00Z', utc)).toBe('3h ago')
    expect(timeAgo('2026-12-05T15:31:00Z', utc)).toBe('12d ago')
  })

  it('past thirty days, gives the date in the viewer\'s zone', () => {
    expect(timeAgo('2026-09-12T02:00:00Z', utc)).toBe('Sep 12')
    expect(timeAgo('2026-09-12T02:00:00Z', bermuda)).toBe('Sep 11')
  })
})

describe('Home renders every clock-dependent word from the viewer clock', () => {
  it('Home never reads the clock in a render', () => {
    const client = read('app/dashboard/DashboardClient.tsx')
    const code = client.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(code).not.toMatch(/new Date\(\)/)
    expect(code).not.toMatch(/Date\.now\(\)/)
    expect(code).toMatch(/useViewerClock\(viewerClock\)/)
    expect(code).toMatch(/Good \{dayPart\}/)
    expect(code).toMatch(/dayPartForHour\(hourIn\(new Date\(clock\.now\), clock\.timeZone\)\)/)
    // Home has no Recent Activity list any more, on any width (2026-12-19: Ryan chose option C,
    // then "they should always go hand in hand") — the Activity page holds it all, as in the app.
    // Its day headings and "5m ago" were this clock's other readers; if a list comes back, it
    // must read `clock` too.
    expect(code).not.toMatch(/Recent Activity<\/h3>/)
  })

  it('the server hands Home its clock, in the visitor\'s zone', () => {
    const page = read('app/dashboard/page.tsx')
    expect(page).toMatch(/serverViewerClock\(\(await headers\(\)\)\.get\('x-vercel-ip-timezone'\)\)/)
    expect(page).toMatch(/viewerClock=\{viewerClock\}/)
  })
})
