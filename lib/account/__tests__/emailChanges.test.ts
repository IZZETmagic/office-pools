// followEmailChanges (236) against a pretend Resend and a pretend database that remember what was done to
// them, in order. What matters: nobody is ever sent something they turned off.
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Contact = { unsubscribed: boolean; off: Set<string>; listed: boolean }
const world = vi.hoisted(() => ({ list: new Map<string, unknown>(), log: [] as string[], broken: new Set<string>(), ignoresTopics: false }))
const list = world.list as Map<string, Contact>
const ALL = ['pool', 'predictions', 'results', 'leaderboard', 'admin', 'community', 'news']

vi.mock('@/lib/email/topics', () => {
  const TOPICS = { POOL_ACTIVITY: 'pool', PREDICTIONS: 'predictions', MATCH_RESULTS: 'results', LEADERBOARD: 'leaderboard', ADMIN: 'admin', COMMUNITY: 'community', NEWS: 'news' }
  return { TOPICS, TOPIC_KEYS: Object.keys(TOPICS) }
})
const reported = vi.hoisted(() => vi.fn())
vi.mock('@/lib/errors/report', () => ({ reportServerError: reported }))
vi.mock('@/lib/email/resend', () => {
  type Change = { id: string; subscription: string }
  const list = world.list as Map<string, Contact>
  const missing = { data: null, error: { name: 'not_found', message: 'Contact not found' } }
  const on = <T extends { email: string }>(name: string, needs: boolean, act: (p: T, c: Contact) => unknown) => async (p: T) => {
    if (world.broken.has(name)) return { data: null, error: { name: 'rate_limit_exceeded', message: 'Too many requests' } }
    const c = list.get(p.email)
    if (needs && !c) return missing
    if (!name.startsWith('read')) world.log.push(`${name} ${p.email}`)
    return { data: act(p, c as Contact) ?? { id: '1' }, error: null }
  }
  const outs = (topics: Change[]) => (world.ignoresTopics ? [] : topics.filter((t) => t.subscription === 'opt_out').map((t) => t.id))
  const create = on<{ email: string; unsubscribed: boolean }>('create', false, (p) => void list.set(p.email, { unsubscribed: p.unsubscribed, off: new Set(), listed: false }))
  return {
    getResendClient: () => ({
      contacts: {
        get: on('read', true, (_p, c) => ({ unsubscribed: c.unsubscribed })),
        create: async (p: { email: string; unsubscribed: boolean; topics?: unknown; segments?: unknown }) =>
          // As the live one did on 30 Dec 2026
          p.segments || p.topics ? { data: null, error: { name: 'validation_error', message: 'The `id` must be a valid UUID.' } } : create(p),
        update: on<{ email: string; unsubscribed: boolean }>('update', true, (p, c) => void (c.unsubscribed = p.unsubscribed)),
        remove: on('remove', true, (p) => { list.delete(p.email); return { deleted: true } }),
        topics: {
          list: on('read topics', true, (_p, c) => ({ data: ALL.map((id) => ({ id, subscription: c.off.has(id) ? 'opt_out' : 'opt_in' })) })),
          update: on<{ email: string; topics: Change[] }>('topics', true, (p, c) => outs(p.topics).forEach((id) => c.off.add(id))),
        },
        segments: { add: on('segment', true, (_p, c) => void (c.listed = true)) },
      },
    }),
  }
})

import { followEmailChanges } from '../emailChanges'

type Person = { user_id: string; email: string; login: string; off?: string[] }
/** The database, doing what 236 does. */
function database(people: Person[], more: { old?: string[]; breaks?: string } = {}) {
  const old = new Set(more.old)
  const saved: Array<{ category: string; enabled: boolean }> = []
  const result = (data: unknown, error: { message: string } | null = null) => {
    const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data, error }).then(ok) }
    return q
  }
  const admin = {
    rpc: async (fn: string, a: { p_user: string; p_old: string; p_new: string }) => {
      if (more.breaks === fn) return { data: null, error: { message: 'timeout' } }
      if (fn === 'member_email_changes') {
        return { data: people.filter((p) => p.email !== p.login).map((p) => ({ user_id: p.user_id, username: p.user_id, full_name: 'Ana Maria Reed', old_email: p.email, new_email: p.login, taken: people.some((o) => o !== p && o.email === p.login) })), error: null }
      }
      const p = people.find((x) => x.user_id === a.p_user && x.email === a.p_old && x.login === a.p_new)
      if (!p) return { data: false, error: null }
      p.email = a.p_new
      old.add(a.p_old)
      world.log.push(`profile ${a.p_new}`)
      return { data: true, error: null }
    },
    from: (table: string) => {
      if (table === 'old_member_emails') {
        return { ...result([...old].map((email) => ({ email }))), select: () => result([...old].map((email) => ({ email }))), delete: () => ({ eq: async (_c: string, e: string) => { old.delete(e); return { error: null } } }) }
      }
      if (table === 'users') {
        return { select: () => ({ eq: (_c: string, e: string) => ({ maybeSingle: async () => ({ data: people.find((p) => p.email === e) ?? null, error: null }) }) }) }
      }
      return {
        select: () => ({ eq: (_c: string, id: string) => result((people.find((p) => p.user_id === id)?.off ?? []).map((category) => ({ category, channel: 'email', enabled: false }))) }),
        upsert: async (rows: typeof saved) => { saved.push(...rows); return { error: null } },
      }
    },
  }
  return { admin: admin as never, people, old, saved }
}
const contact = (more: Partial<Contact> = {}): Contact => ({ unsubscribed: false, off: new Set(), listed: true, ...more })
const ana = (more: Partial<Person> = {}): Person => ({ user_id: 'ana', email: 'old@x.io', login: 'new@x.io', ...more })

/** Runs with no waiting between calls. */
async function run(admin: never, budget?: number) {
  vi.useFakeTimers()
  const going = followEmailChanges(admin, budget)
  await vi.runAllTimersAsync()
  vi.useRealTimers()
  return going
}

beforeEach(() => {
  list.clear()
  world.log.length = 0
  world.broken.clear()
  world.ignoresTopics = false
  reported.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  process.env.RESEND_AUDIENCE_ID = 'general'
})

describe('a changed email', () => {
  it('is listed first, then the profile moves, then the old one comes off', async () => {
    list.set('old@x.io', contact())
    const db = database([ana()])
    expect(await run(db.admin)).toEqual({ moved: 1 })
    expect(world.log).toEqual(['create new@x.io', 'segment new@x.io', 'profile new@x.io', 'remove old@x.io'])
    expect([...list.keys()]).toEqual(['new@x.io'])
    expect([list.get('new@x.io')!.listed, db.old.size, reported.mock.calls.length]).toEqual([true, 0, 0])
  })
  it('does nothing the next time', async () => {
    const db = database([ana({ email: 'new@x.io' })])
    expect(await run(db.admin)).toEqual({ moved: 0 })
    expect(world.log).toEqual([])
  })
  it('keeps every switch that was off, from either place, and saves one the profile had missed', async () => {
    list.set('old@x.io', contact({ off: new Set(['news']) }))
    const db = database([ana({ off: ['LEADERBOARD'] })])
    await run(db.admin)
    expect([...list.get('new@x.io')!.off].sort()).toEqual(['leaderboard', 'news'])
    // Not on the list until they're set
    expect(world.log.slice(0, 3)).toEqual(['create new@x.io', 'topics new@x.io', 'segment new@x.io'])
    expect(db.saved).toMatchObject([{ user_id: 'ana', category: 'NEWS', channel: 'email', enabled: false }])
  })
  it('keeps a full unsubscribe', async () => {
    list.set('old@x.io', contact({ unsubscribed: true }))
    await run(database([ana()]).admin)
    expect(list.get('new@x.io')!.unsubscribed).toBe(true)
  })
  it('when the new address is already listed: adds what’s off, turns nothing on', async () => {
    list.set('old@x.io', contact({ unsubscribed: true, off: new Set(['news']) }))
    list.set('new@x.io', contact({ off: new Set(['admin']), listed: false }))
    await run(database([ana()]).admin)
    expect(list.get('new@x.io')).toEqual({ unsubscribed: true, off: new Set(['admin', 'news']), listed: true })
  })
  it('works from the profile when the old address was never listed', async () => {
    await run(database([ana({ off: ['PREDICTIONS'] })]).admin)
    expect([...list.get('new@x.io')!.off]).toEqual(['predictions'])
  })
})

describe('when something goes wrong', () => {
  it.each(['read', 'read topics', 'create', 'topics', 'segment'])('%s: the profile and the old address stay, and the next run finishes', async (step) => {
    list.set('old@x.io', contact({ off: new Set(['news']) }))
    const db = database([ana()])
    world.broken.add(step)
    expect(await run(db.admin)).toEqual({ moved: 0 })
    expect([db.people[0].email, list.has('old@x.io'), reported.mock.calls.length]).toEqual(['old@x.io', true, 1])
    world.broken.clear()
    expect(await run(db.admin)).toEqual({ moved: 1 })
    expect([...list.get('new@x.io')!.off]).toEqual(['news'])
  })
  it('choices that didn’t stick: the profile doesn’t move', async () => {
    list.set('old@x.io', contact({ off: new Set(['news']) }))
    world.ignoresTopics = true
    const db = database([ana()])
    expect(await run(db.admin)).toEqual({ moved: 0 })
    expect(db.people[0].email).toBe('old@x.io')
  })
  it('the old address couldn’t be removed: it is next time', async () => {
    list.set('old@x.io', contact())
    const db = database([ana()])
    world.broken.add('remove')
    expect(await run(db.admin)).toEqual({ moved: 1 })
    expect([...db.old]).toEqual(['old@x.io'])
    world.broken.clear()
    await run(db.admin)
    expect([list.has('old@x.io'), db.old.size]).toEqual([false, 0])
  })
  it('accounts that keep failing don’t hold up an old address', async () => {
    list.set('left@x.io', contact())
    world.broken.add('create')
    const db = database(Array.from({ length: 9 }, (_, i) => ({ user_id: `u${i}`, email: `o${i}@x.io`, login: `n${i}@x.io` })), { old: ['left@x.io'] })
    expect(await run(db.admin, 1_000)).toEqual({ moved: 0 })
    expect([list.has('left@x.io'), db.old.size]).toEqual([false, 0])
  })
  it('an old address somebody uses again stays on the list', async () => {
    list.set('old@x.io', contact())
    const db = database([{ user_id: 'ben', email: 'old@x.io', login: 'old@x.io' }], { old: ['old@x.io'] })
    await run(db.admin)
    expect([list.has('old@x.io'), db.old.size]).toEqual([true, 0])
  })
  it('a clash is left alone, and the others still move', async () => {
    const db = database([ana({ login: 'ben@x.io' }), { user_id: 'ben', email: 'ben@x.io', login: 'ben@x.io' }, { user_id: 'cat', email: 'c@x.io', login: 'c2@x.io' }])
    expect(await run(db.admin)).toEqual({ moved: 1 })
    expect(db.people.map((p) => p.email)).toEqual(['old@x.io', 'ben@x.io', 'c2@x.io'])
    expect(list.has('ben@x.io')).toBe(false)
  })
  it.each(['member_email_changes', 'follow_member_email'])('never throws into the job it shares: %s', async (breaks) => {
    expect(await run(database([ana()], { breaks }).admin)).toEqual({ moved: 0 })
    expect(reported).toHaveBeenCalledOnce()
  })
  it('stops when its time is up', async () => {
    const db = database(Array.from({ length: 9 }, (_, i) => ({ user_id: `u${i}`, email: `o${i}@x.io`, login: `n${i}@x.io` })))
    const { moved } = await run(db.admin, 2_000)
    expect(moved).toBeGreaterThan(0)
    expect(moved).toBeLessThan(9)
  })
})

it('has no way to send an email', () => {
  const code = readFileSync('lib/account/emailChanges.ts', 'utf8')
  expect(code).not.toMatch(/\.send\(|emails\.|broadcasts|sendEmail|notification_outbox/)
})
