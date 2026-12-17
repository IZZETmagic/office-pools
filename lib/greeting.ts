/**
 * Home's "Good Morning / Afternoon / Evening" — the time of day in the VIEWER's time zone.
 *
 * Why this is not just `new Date().getHours()` in the render: Home is server-rendered, and the
 * server's clock is UTC. For most of the day the server's word and the browser's word differ
 * (11:30 in Bermuda is 15:30 UTC: "Morning" against "Afternoon"), React meets a different text
 * node on hydration, throws error #418 and throws the whole server-rendered page away to rebuild
 * it in the browser.
 *
 * So the server works the word out in the visitor's zone, from the time zone Vercel attaches to
 * every request (`x-vercel-ip-timezone`, from the IP address), and the browser starts from that
 * same word (`hooks/useDayPart.ts`). The two agree, and nothing is thrown away. Where the IP's
 * zone and the device's clock disagree (a VPN, a laptop abroad), the browser corrects the word
 * after hydration instead of failing it.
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
