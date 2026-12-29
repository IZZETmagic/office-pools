import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createAdminClient: vi.fn() }))
vi.mock('@/lib/notifications/composers', () => ({ COMPOSERS: {} }))
vi.mock('@/lib/notifications/outbox', () => ({ dispatch: vi.fn(), enqueue: vi.fn() }))
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'
import { handleError, setMatchUpdates } from '../actions/health'
import { addStaff, resetAuthenticator, setStaffAccess, setStaffRole } from '../actions/team'
import type { Staff } from '../gate'

// Made-up people.
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const alex: Staff = { account_id: ID(1), name: 'Alex Reed', email: 'alex@sportpool.io', role: 'super_admin', active: true }
const sam: Staff = { account_id: ID(2), name: 'Sam Ortiz', email: 'sam@sportpool.io', role: 'support', active: true }

type Rules = Parameters<typeof fakeDb>[2]
function world({ rules = {}, factors = [{ id: 'f1' }], made = {} as Record<string, unknown> }: { rules?: Rules; factors?: Array<{ id: string }>; made?: Record<string, unknown> } = {}) {
  const db = fakeDb({
    staff: [{ ...alex }, { ...sam }], staff_log: [], users: [],
    sync_settings: [{ setting_key: 'sync_enabled', setting_value: true, updated_by: 'player-1' }],
    server_errors: [{ id: 7, handled_at: null }, { id: 8, handled_at: 'earlier' }],
  }, {}, { unique: { sync_settings: 'setting_key' }, ...rules })
  const createUser = vi.fn(async () => ({ data: { user: { id: ID(3) } }, error: null, ...made }))
  const deleteUser = vi.fn(async () => ({ error: null }))
  const deleteFactor = vi.fn(async () => ({ error: null }))
  const admin = Object.assign(db.client as object, { auth: { admin: { createUser, deleteUser, mfa: { listFactors: async () => ({ data: { factors }, error: null }), deleteFactor } } } }) as never
  return { ...db, by: { admin, staff: alex, why: 'They asked' }, createUser, deleteUser, deleteFactor, person: (n: number) => db.tables.staff.find((s) => s.account_id === ID(n)), log: () => db.tables.staff_log.map((l) => l.summary) }
}
const logBroken: Rules = { fail: (table, op) => (table === 'staff_log' && op === 'insert' ? 'log is down' : null) }
const NEW = { name: 'Jo Bell', email: 'Jo@SportPool.io', role: 'support' }

describe('never yourself', () => {
  it.each<[string, (w: ReturnType<typeof world>) => Promise<unknown>]>([
    ['role', (w) => setStaffRole(w.by, { id: ID(1), role: 'support' })],
    ['access', (w) => setStaffAccess(w.by, { id: ID(1) }, false)],
    ['authenticator', (w) => resetAuthenticator(w.by, { id: ID(1) })],
  ])('%s', async (_n, run) => {
    const w = world()
    await expect(run(w)).rejects.toThrow('your own access')
    expect(w.log()).toEqual([])
    expect(w.deleteFactor).not.toHaveBeenCalled()
  })
})

describe('the last super admin', () => {
  // The database refuses (232). This is that refusal reaching the screen as words.
  it.each<[string, (w: ReturnType<typeof world>) => Promise<unknown>]>([
    ['can’t be lowered', (w) => setStaffRole(w.by, { id: ID(2), role: 'super_admin' })],
    ['can’t be turned off', (w) => setStaffAccess(w.by, { id: ID(2) }, false)],
  ])('%s', async (_n, run) => {
    const w = world()
    const from = (w.by.admin as { from: (t: string) => unknown }).from
    const refused = { eq: () => refused, select: async () => ({ data: null, error: { code: 'P0232', message: 'x' } }) }
    Object.assign(w.by.admin, { from: (t: string) => (t === 'staff' ? Object.assign(from(t) as object, { update: () => refused }) : from(t)) })
    await expect(run(w)).rejects.toThrow('There has to be a super admin.')
    expect(w.log()).toHaveLength(2)
  })
})

describe('log first', () => {
  it.each<[string, (w: ReturnType<typeof world>) => Promise<unknown>]>([
    ['add', (w) => addStaff(w.by, NEW)],
    ['role', (w) => setStaffRole(w.by, { id: ID(2), role: 'super_admin' })],
    ['access', (w) => setStaffAccess(w.by, { id: ID(2) }, false)],
    ['authenticator', (w) => resetAuthenticator(w.by, { id: ID(2) })],
    ['pause', (w) => setMatchUpdates(w.by, false)],
    ['handled', (w) => handleError(w.by, { id: 7 })],
  ])('%s doesn’t happen when the log can’t be written', async (_n, run) => {
    const w = world({ rules: logBroken })
    const before = JSON.stringify(w.tables)
    await expect(run(w)).rejects.toThrow('log is down')
    expect(JSON.stringify(w.tables)).toBe(before)
    for (const f of [w.createUser, w.deleteFactor]) expect(f).not.toHaveBeenCalled()
  })
})

describe('adding someone', () => {
  it('makes a staff account, not a player', async () => {
    const w = world()
    expect(await addStaff(w.by, NEW)).toEqual({ done: 'Jo Bell added' })
    expect(w.createUser).toHaveBeenCalledWith({ email: 'jo@sportpool.io', email_confirm: true, app_metadata: { staff: true } })
    expect(w.person(3)).toMatchObject({ name: 'Jo Bell', email: 'jo@sportpool.io', role: 'support', added_by: ID(1) })
  })
  it.each([
    [{ ...NEW, email: 'jo@gmail.com' }, 'sportpool.io email'], [{ ...NEW, email: 'jo@sportpool.io.evil.com' }, 'sportpool.io email'],
    [{ ...NEW, role: 'owner' }, 'Choose a role'], [{ ...NEW, name: ' ' }, 'Add a name'], [{ ...NEW, email: 'SAM@sportpool.io' }, 'already here'],
  ])('refuses %o', async (asked, said) => {
    const w = world()
    await expect(addStaff(w.by, asked)).rejects.toThrow(said)
    expect(w.createUser).not.toHaveBeenCalled()
  })
  it('an email that already plays is refused', async () => {
    const w = world({ made: { data: { user: null }, error: { code: 'email_exists', message: 'x' } } })
    await expect(addStaff(w.by, NEW)).rejects.toThrow('already has a SportPool account')
    expect(w.tables.staff).toHaveLength(2)
  })
  it('takes the account away again when the list can’t be written', async () => {
    const w = world({ rules: { fail: (t, op) => (t === 'staff' && op === 'insert' ? 'down' : null) } })
    await expect(addStaff(w.by, NEW)).rejects.toThrow('down')
    expect(w.deleteUser).toHaveBeenCalledWith(ID(3))
    expect(w.log()[1]).toMatch(/^Didn’t go through/)
  })
})

describe('changing someone', () => {
  it('role, then off, then on', async () => {
    const w = world()
    await setStaffRole(w.by, { id: ID(2), role: 'super_admin' })
    await setStaffAccess(w.by, { id: ID(2) }, false)
    expect(w.person(2)).toMatchObject({ role: 'super_admin', active: false, switched_off_at: expect.any(String) })
    await setStaffAccess(w.by, { id: ID(2) }, true)
    expect(w.person(2)).toMatchObject({ active: true, switched_off_at: null })
    expect(w.log()).toEqual(['Made Sam Ortiz Super admin', 'Turned off access for Sam Ortiz', 'Turned on access for Sam Ortiz'])
  })
  it('nothing to change is said, not logged', async () => {
    const w = world()
    await expect(setStaffRole(w.by, { id: ID(2), role: 'support' })).rejects.toThrow('already Support')
    await expect(setStaffAccess(w.by, { id: ID(2) }, true)).rejects.toThrow('already on')
    await expect(setStaffRole(w.by, { id: ID(9), role: 'support' })).rejects.toThrow()
    expect(w.log()).toEqual([])
  })
  it('resets every authenticator they have', async () => {
    const w = world({ factors: [{ id: 'f1' }, { id: 'f2' }] })
    await resetAuthenticator(w.by, { id: ID(2) })
    expect(w.deleteFactor.mock.calls).toEqual([[{ userId: ID(2), id: 'f1' }], [{ userId: ID(2), id: 'f2' }]])
    await expect(resetAuthenticator(world({ factors: [] }).by, { id: ID(2) })).rejects.toThrow('haven’t set one up')
  })
})

describe('System health', () => {
  it('pauses and starts, and never leaves a player’s name on it', async () => {
    const w = world()
    await setMatchUpdates(w.by, false)
    expect(w.tables.sync_settings).toEqual([expect.objectContaining({ setting_value: false, updated_by: null })])
    await expect(setMatchUpdates(w.by, false)).rejects.toThrow('already paused')
    await setMatchUpdates(w.by, true)
    expect(w.tables.sync_settings[0].setting_value).toBe(true)
  })
  it('an error is handled once', async () => {
    const w = world()
    await handleError(w.by, { id: 7 })
    expect(w.tables.server_errors[0]).toMatchObject({ handled_by: ID(1) })
    await expect(handleError(w.by, { id: 8 })).rejects.toThrow('already handled')
    await expect(handleError(w.by, { id: '7' })).rejects.toThrow('Choose an error')
  })
})
