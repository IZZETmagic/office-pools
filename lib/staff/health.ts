// System health in words. Shared by the server read and the page.

export type JobState = 'working' | 'late' | 'failed' | 'none'
/** What `staff_health()` (232) answers. */
export type HealthRaw = {
  sync: { on: boolean; changed: string | null; last: string | null; problems: number; left: number | null }
  unscored: number
  stuck: number
  sent: Partial<Record<'push' | 'email', { sent: number; failed: number }>>
  undelivered: Array<{ channel: string; why: string | null; people: number; times: number; last: string }>
  jobs: Array<{ job: string; schedule: string; on: boolean; site: boolean; at: string | null; ok: boolean | null }>
  competitions: Array<{ name: string; matches: number; live: number; next: string | null; matchweek: number | null }>
  slow: Array<{ call: string; times: number; usual: number; slow: number }>
  errors: Array<{ id: number; place: string; what: string; times: number; last: string; handled: string | null; by: string | null }>
  open_errors: number
  size: { database: number; pictures: number }
}
type EmailChanges = Array<{ user_id: string; username: string; taken: boolean }>
export type HealthData = {
  checked: string
  /** The headline: what needs looking at. Empty is all well. */
  look: string[]
  match: { state: 'working' | 'late' | 'paused'; at: string | null; since: string | null; problems: number; left: number | null }
  unscored: number
  stuck: number
  push: { sent: number; failed: number }
  email: { sent: number; failed: number }
  undelivered: Array<{ key: string; what: string; as: 'Email' | 'Notification'; people: number; times: number; last: string; handled: boolean }>
  jobs: Array<{ key: string; name: string; every: string; state: JobState; at: string | null }>
  competitions: HealthRaw['competitions']
  slow: HealthRaw['slow']
  errors: Array<HealthRaw['errors'][number] & { where: string }>
  /** Accounts whose profile hasn't followed their sign-in email. `taken`: another account has the new one. */
  emails: { waiting: number; taken: Array<{ id: string; name: string }> }
  size: HealthRaw['size']
}

// In the order they're shown. One that isn't here and is switched on is shown by its own name.
const JOBS: Record<string, string> = {
  'api-football-sync': 'Match scores',
  'notification-outbox': 'Notifications and emails',
  'league-outbox': 'Matchweek notices',
  'league-notices': 'Reminders',
  'league-trophies': 'Trophies',
  'league-duel-draw-stamp': 'Showdown draws',
  'push-receipts': 'Delivery receipts',
  'crew-notices': 'Crew notices',
  'league-reconcile': 'Fixture changes',
  'league-standings': 'League tables',
  'banter-media-sweep': 'Deleted Banter photos',
  'notification-deliveries-maintain': 'Tidy up: deliveries',
  'notification-outbox-prune': 'Tidy up: sent notices',
  'prune-api-perf-log': 'Tidy up: speeds',
  'prune-cron-run-log': 'Tidy up: job runs',
  'prune-sync-runs': 'Tidy up: match data runs',
}
const ORDER = Object.keys(JOBS)
const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
const HOUR = 60
const DAY = 24 * HOUR

/** How often a schedule runs. Null for one written in a way we don't use. */
export function howOften(schedule: string): { minutes: number; words: string } | null {
  const [m, h, dom, mon, dow, more] = schedule.trim().split(/\s+/)
  if (more !== undefined || dom !== '*' || mon !== '*') return null
  const step = /^\*(?:\/(\d+))?$/.exec(m)
  if (step && h === '*' && dow === '*') {
    const n = Number(step[1] ?? 1)
    return { minutes: n, words: n === 1 ? 'Every minute' : `Every ${n} minutes` }
  }
  if (!/^\d+$/.test(m)) return null
  if (h === '*' && dow === '*') return { minutes: HOUR, words: 'Every hour' }
  if (!/^\d+$/.test(h)) return null
  const at = `${h.padStart(2, '0')}:${m.padStart(2, '0')} UTC`
  if (dow === '*') return { minutes: DAY, words: `Daily, ${at}` }
  return /^[0-6]$/.test(dow) ? { minutes: 7 * DAY, words: `${DAYS[Number(dow)]}, ${at}` } : null
}

export function jobState(j: { schedule: string; at: string | null; ok: boolean | null }, now: number): JobState {
  if (!j.at) return 'none'
  const often = howOften(j.schedule)
  // One missed run is nothing. A quick job gets three minutes' grace, a slow one an hour
  if (often && now - Date.parse(j.at) > (often.minutes + Math.min(Math.max(often.minutes, 3), HOUR)) * 60_000) return 'late'
  return j.ok === false ? 'failed' : 'working'
}

export function whyNotDelivered(why: string | null): { what: string; handled: boolean } {
  const w = why ?? ''
  // We take these phones off as soon as we're told
  if (/DeviceNotRegistered|Unregistered/.test(w)) return { what: 'The app was removed from a phone', handled: true }
  if (/DeviceTokenNotForTopic/.test(w)) return { what: 'A phone is registered to another version of the app', handled: false }
  if (/BadDeviceToken/.test(w)) return { what: 'A phone’s notification address doesn’t work', handled: false }
  if (/Invalid `to`|example\.com/.test(w)) return { what: 'The email address isn’t real', handled: false }
  return { what: w || 'No reason given', handled: false }
}

const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`

export function readable(raw: HealthRaw, now: number, clean: (words: string) => string = (w) => w, changes: EmailChanges = []): HealthData {
  const { sync } = raw
  const taken = changes.filter((c) => c.taken).map((c) => ({ id: c.user_id, name: c.username }))
  const state = !sync.on ? 'paused' : !sync.last || now - Date.parse(sync.last) > 5 * 60_000 ? 'late' : 'working'
  const jobs = raw.jobs
    .filter((j) => j.on)
    .map((j) => ({ key: j.job, name: JOBS[j.job] ?? j.job, every: howOften(j.schedule)?.words ?? j.schedule, state: jobState(j, now), at: j.at }))
    .sort((a, b) => (ORDER.indexOf(a.key) + 1 || 99) - (ORDER.indexOf(b.key) + 1 || 99))
  // One that has stopped being asked would otherwise just leave the list
  for (const key of ORDER.slice(0, 11)) {
    if (!jobs.some((j) => j.key === key)) jobs.push({ key, name: JOBS[key], every: 'Switched off', state: 'late', at: null })
  }
  const isBad = (j: { state: JobState }) => j.state === 'late' || j.state === 'failed'
  // What needs looking at first
  jobs.sort((a, b) => Number(isBad(b)) - Number(isBad(a)))
  // While match data has stopped, its job is the same news
  const bad = jobs.filter((j) => isBad(j) && (state === 'working' || j.key !== 'api-football-sync')).length
  return {
    checked: new Date(now).toISOString(),
    look: [
      state === 'paused' ? 'Match updates paused' : state === 'late' ? 'Match data stopped' : null,
      raw.unscored ? `${n(raw.unscored, 'match', 'matches')} not scored` : null,
      raw.stuck ? `${n(raw.stuck, 'notification')} waiting` : null,
      bad ? `${n(bad, 'job')} to check` : null,
      raw.open_errors ? n(raw.open_errors, 'error') : null,
      taken.length ? `${n(taken.length, 'email change')} to check` : null,
    ].filter((x) => x !== null),
    match: { state, at: sync.last, since: state === 'paused' ? sync.changed : null, problems: sync.problems, left: sync.left },
    unscored: raw.unscored,
    stuck: raw.stuck,
    push: raw.sent.push ?? { sent: 0, failed: 0 },
    email: raw.sent.email ?? { sent: 0, failed: 0 },
    undelivered: raw.undelivered.map((u, i) => ({ key: `${i}${u.channel}`, ...whyNotDelivered(u.why && clean(u.why)), as: u.channel === 'email' ? 'Email' : 'Notification', people: u.people, times: u.times, last: u.last })),
    jobs,
    competitions: raw.competitions,
    slow: raw.slow,
    errors: raw.errors.map((e) => ({ ...e, where: JOBS[e.place] ?? e.place })),
    emails: { waiting: changes.length - taken.length, taken },
    size: raw.size,
  }
}

export const sizeWords = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`)
export const secondsWords = (ms: number) => `${(ms / 1000).toFixed(1)} s`
