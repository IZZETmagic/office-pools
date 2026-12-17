/**
 * The viewer's clock — "what time is it, for this person?" — the one answer Home renders
 * every clock-dependent word from: the greeting, the Activity list's day headings, its "5m ago".
 *
 * Why Home cannot just call `new Date()` while rendering: the page is server-rendered on a
 * UTC clock and then hydrated in the browser on the device's clock. Any word that depends on
 * the zone ("Morning", "Sep 12", "Today") or on the moment ("5m ago") can come out different
 * on the two sides; React then meets a different text node, throws error #418 and throws the
 * whole server-rendered page away to rebuild it in the browser.
 *
 * So the server renders from a clock it states out loud — the moment it rendered and the
 * visitor's time zone, from the `x-vercel-ip-timezone` header Vercel attaches to every request
 * — and hands that same clock down. The browser hydrates from it (`hooks/useViewerClock.ts`),
 * so the two sides agree word for word, then switches to the device's own clock and zone: a
 * VPN or a laptop abroad corrects itself after hydration instead of failing it.
 */

export type ViewerClock = {
  /** The moment, in ms since the epoch. */
  now: number
  /**
   * An IANA zone name such as `America/Chicago`, or null for "this runtime's own zone". The
   * server always names one: null on the server would mean UTC there and the device's zone
   * in the browser, which is the mismatch all over again.
   */
  timeZone: string | null
}

/** Whether this runtime knows the zone. The header is outside input; a bad one must not throw. */
export function isKnownTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (!timeZone) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

/**
 * The clock the server renders Home from: now, in the visitor's zone (the header Vercel sends),
 * or in the server's own zone, by name, when the header is missing or unknown — local dev has
 * no header, and the browser then corrects to the device's zone after hydration.
 */
export function serverViewerClock(headerTimeZone: string | null | undefined, now = Date.now()): ViewerClock {
  return {
    now,
    timeZone: isKnownTimeZone(headerTimeZone)
      ? headerTimeZone
      : Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}

type CalendarDay = { year: number; month: number; day: number }

/** The calendar day an instant falls on in `timeZone` (null: this runtime's zone). */
function calendarDay(time: number, timeZone: string | null): CalendarDay | null {
  if (!Number.isFinite(time)) return null
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone ?? undefined,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(time)
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value)
  return { year: part('year'), month: part('month'), day: part('day') }
}

const sameDay = (a: CalendarDay | null, b: CalendarDay | null) =>
  !!a && !!b && a.year === b.year && a.month === b.month && a.day === b.day

/** "Sep 12" — the date an instant falls on in the viewer's zone. */
function shortDate(time: number, timeZone: string | null): string {
  return new Date(time).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: timeZone ?? undefined,
  })
}

/**
 * The Activity list's day heading: "Today", "Yesterday", or "Sep 12" — calendar days in the
 * viewer's zone. Yesterday is the calendar day before today, not "24 hours ago", so a 23- or
 * 25-hour day at a clock change still reads right.
 */
export function formatDayHeader(dateStr: string, clock: ViewerClock): string {
  const time = new Date(dateStr).getTime()
  const day = calendarDay(time, clock.timeZone)
  const today = calendarDay(clock.now, clock.timeZone)
  if (sameDay(day, today)) return 'Today'
  if (today) {
    const before = new Date(Date.UTC(today.year, today.month - 1, today.day - 1))
    const yesterday = { year: before.getUTCFullYear(), month: before.getUTCMonth() + 1, day: before.getUTCDate() }
    if (sameDay(day, yesterday)) return 'Yesterday'
  }
  return shortDate(time, clock.timeZone)
}

/** "just now", "5m ago", "3h ago", "12d ago", then the date ("Sep 12") past thirty days. */
export function timeAgo(dateStr: string, clock: ViewerClock): string {
  const time = new Date(dateStr).getTime()
  const diffMs = clock.now - time
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return 'just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 30) return `${diffDays}d ago`
  return shortDate(time, clock.timeZone)
}
