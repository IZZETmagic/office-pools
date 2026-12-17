import { describe, expect, it } from 'vitest'
import { dayPartForHour, hourIn } from '@/lib/greeting'

describe('dayPartForHour', () => {
  it('keeps the thresholds Home has always used', () => {
    expect(dayPartForHour(0)).toBe('Morning')
    expect(dayPartForHour(11)).toBe('Morning')
    expect(dayPartForHour(12)).toBe('Afternoon')
    expect(dayPartForHour(16)).toBe('Afternoon')
    expect(dayPartForHour(17)).toBe('Evening')
    expect(dayPartForHour(23)).toBe('Evening')
  })
})

describe('hourIn', () => {
  // 15:31 UTC on 17 Dec 2026 — the moment the live #418 was reproduced.
  const instant = new Date('2026-12-17T15:31:00Z')

  it('reads the hour in the named zone, not the runtime\'s', () => {
    expect(hourIn(instant, 'UTC')).toBe(15)
    expect(hourIn(instant, 'Atlantic/Bermuda')).toBe(11)
    expect(hourIn(instant, 'Asia/Tokyo')).toBe(0)
    expect(hourIn(instant, 'America/Los_Angeles')).toBe(7)
  })

  it('gives 0 at midnight, never 24', () => {
    expect(hourIn(new Date('2026-12-17T00:00:00Z'), 'UTC')).toBe(0)
  })

  it('falls back to the runtime clock for a missing or unknown zone', () => {
    expect(hourIn(instant, null)).toBe(instant.getHours())
    expect(hourIn(instant, undefined)).toBe(instant.getHours())
    expect(hourIn(instant, '')).toBe(instant.getHours())
    expect(hourIn(instant, 'Not/A_Zone')).toBe(instant.getHours())
  })
})

// Home's wiring (greeting, Activity list) is checked in viewerClock.test.ts.
