/**
 * Home's "Good Morning / Afternoon / Evening" — the time of day in the VIEWER's time zone.
 *
 * Never `new Date().getHours()` in a render: Home is server-rendered on a UTC clock, and for most
 * of the day the server's word and the browser's word differ (11:30 in Bermuda is 15:30 UTC:
 * "Morning" against "Afternoon"), which failed hydration with React #418 until 17 Dec 2026.
 * Home works the word out from its viewer clock (`lib/viewerClock.ts`): the server's moment and
 * the visitor's zone while hydrating, the device's own clock after.
 */

export type DayPart = 'Morning' | 'Afternoon' | 'Evening'

/** The word for an hour of the day, 0–23. The thresholds are the ones Home has always used. */
export function dayPartForHour(hour: number): DayPart {
  if (hour < 12) return 'Morning'
  if (hour < 17) return 'Afternoon'
  return 'Evening'
}

/**
 * The hour, 0–23, of `now` in `timeZone` (an IANA name such as `America/Chicago`). Falls back to
 * the runtime's own zone when the name is missing or one the runtime does not know; a header is
 * outside input, and a bad one must not take the page down.
 */
export function hourIn(now: Date, timeZone?: string | null): number {
  if (!timeZone) return now.getHours()
  try {
    const hour = new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone })
      .formatToParts(now)
      .find((part) => part.type === 'hour')?.value
    const parsed = Number(hour)
    return Number.isInteger(parsed) ? parsed % 24 : now.getHours()
  } catch {
    return now.getHours()
  }
}
