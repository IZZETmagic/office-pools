import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { howOften, jobState, readable, sizeWords, whyNotDelivered, type HealthRaw } from '../health'

const NOW = Date.parse('2026-12-29T12:00:00Z')
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString()
const NAMES = ['api-football-sync', 'notification-outbox', 'league-outbox', 'league-notices', 'league-trophies', 'league-duel-draw-stamp', 'push-receipts', 'crew-notices', 'league-reconcile', 'league-standings', 'banter-media-sweep']
const raw = (more: Partial<HealthRaw> = {}): HealthRaw => ({
  sync: { on: true, changed: ago(9999), last: ago(1), problems: 0, left: 7000 },
  unscored: 0, stuck: 0, sent: {}, undelivered: [], competitions: [], slow: [], errors: [], open_errors: 0, size: { database: 1, pictures: 1 },
  jobs: NAMES.map((job) => ({ job, schedule: '* * * * *', on: true, site: true, at: ago(1), ok: true })), ...more,
})

describe('how often a job runs', () => {
  it.each([
    ['* * * * *', 1, 'Every minute'], ['*/15 * * * *', 15, 'Every 15 minutes'], ['7 * * * *', 60, 'Every hour'],
    ['0 3 * * *', 1440, 'Daily, 03:00 UTC'], ['0 6 * * 1', 10080, 'Mondays, 06:00 UTC'],
  ])('%s', (s, minutes, words) => expect(howOften(s)).toEqual({ minutes, words }))
  it.each(['30 seconds', '0 0 1 * *', '0,30 * * * *'])('doesn’t guess at %s', (s) => expect(howOften(s)).toBeNull())
})

describe('a job is late', () => {
  it.each<[string, number, string]>([
    ['* * * * *', 3, 'working'], ['* * * * *', 5, 'late'], ['*/15 * * * *', 29, 'working'], ['*/15 * * * *', 31, 'late'],
    ['0 3 * * *', 1490, 'working'], ['0 3 * * *', 1510, 'late'],
  ])('%s, %i minutes ago: %s', (schedule, m, is) => expect(jobState({ schedule, at: ago(m), ok: true }, NOW)).toBe(is))
  it('or failed, or has never run', () => {
    expect(jobState({ schedule: '* * * * *', at: ago(1), ok: false }, NOW)).toBe('failed')
    expect(jobState({ schedule: '* * * * *', at: null, ok: null }, NOW)).toBe('none')
  })
})

describe('what needs looking at', () => {
  it('nothing, when all is well', () => expect(readable(raw(), NOW).look).toEqual([]))
  it('match data that stopped is said once, not again as a job', () => {
    const jobs = raw().jobs.map((j) => (j.job === 'api-football-sync' ? { ...j, at: ago(60) } : j))
    expect(readable(raw({ jobs, sync: { ...raw().sync, last: ago(60) } }), NOW).look).toEqual(['Match data stopped'])
  })
  it('paused is paused, not broken', () => {
    const h = readable(raw({ sync: { ...raw().sync, on: false, changed: ago(30), last: ago(30) } }), NOW)
    expect([h.match.state, h.match.since, h.look]).toEqual(['paused', ago(30), ['Match updates paused']])
  })
  it('a job that was switched off, or has gone from the schedule', () => {
    const h = readable(raw({ jobs: raw().jobs.filter((j) => j.job !== 'push-receipts').map((j) => (j.job === 'league-outbox' ? { ...j, on: false } : j)) }), NOW)
    expect(h.look).toEqual(['2 jobs to check'])
    expect(h.jobs.filter((j) => j.every === 'Switched off').map((j) => j.name)).toEqual(['Matchweek notices', 'Delivery receipts'])
  })
  it('an email change only when it can’t finish by itself', () => {
    const h = readable(raw(), NOW, undefined, [{ user_id: 'a', username: 'ana', taken: false }, { user_id: 'b', username: 'ben', taken: true }])
    expect(h.emails).toEqual({ waiting: 1, taken: [{ id: 'b', name: 'ben' }] })
    expect(h.look).toEqual(['1 email change to check'])
  })
  it('counts the rest', () => {
    expect(readable(raw({ unscored: 1, stuck: 2, open_errors: 3 }), NOW).look).toEqual(['1 match not scored', '2 notifications waiting', '3 errors'])
  })
})

it('says why a message didn’t arrive in plain words', () => {
  expect(whyNotDelivered('DeviceNotRegistered').handled).toBe(true)
  expect(whyNotDelivered('400 BadDeviceToken').handled).toBe(false)
  expect(whyNotDelivered('Something new').what).toBe('Something new')
  expect(whyNotDelivered(null).what).toBe('No reason given')
  expect([sizeWords(1_114_131_603), sizeWords(2_091_796), sizeWords(240_000_000)]).toEqual(['1.1 GB', '2.1 MB', '240 MB'])
})

// A job that doesn't say it finished would be "No run yet" for ever
it('every job the website runs on a schedule says when it finishes', () => {
  const root = path.resolve(__dirname, '../../..')
  const RETIRED = ['analytics-sweep', 'auto-submit', 'push-deadline-warnings', 'push-match-starting', 'push-matchday-recap', 'push-predict-reminders', 'push-weekly-recap', 'reconcile-schedule', 'shadow-materialize']
  const routes = readdirSync(path.join(root, 'app/api/cron')).filter((d) => !d.includes('.') && !RETIRED.includes(d)).map((d) => `app/api/cron/${d}/route.ts`)
  const names = [...routes, 'app/api/banter/media/sweep/route.ts'].map((f) => /cronJob\('([a-z-]+)', handle\)/.exec(readFileSync(path.join(root, f), 'utf8'))?.[1])
  expect(names).toHaveLength(9)
  for (const n of names) expect(NAMES).toContain(n)
})
