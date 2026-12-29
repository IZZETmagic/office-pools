import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/server', async (real) => ({ ...(await real<typeof import('next/server')>()), after: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: vi.fn() }))
vi.mock('@/lib/notifications/composers', () => ({ COMPOSERS: {} }))
vi.mock('@/lib/notifications/outbox', () => ({ dispatch: vi.fn(), enqueue: vi.fn(async (_a: unknown, n: unknown[]) => n.map((_, i) => i + 1)) }))
vi.mock('@/lib/pools/join', () => ({ joinPool: vi.fn(async () => ({ ok: true, queued: [], restoredEntries: 0 })) }))
vi.mock('@/lib/pools/removePlayer', () => ({ removePlayer: vi.fn(async () => ({ error: null, queued: [] })) }))
vi.mock('@/lib/account/deleteAccount', () => ({ deleteAccount: vi.fn(async () => ({ ok: true })) }))
vi.mock('@/lib/banter/mediaSweep', () => ({ sweepBanterMedia: vi.fn(async () => undefined) }))

import { deleteAccount } from '@/lib/account/deleteAccount'
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'
import { enqueue } from '@/lib/notifications/outbox'
import { joinPool } from '@/lib/pools/join'
import { removePlayer } from '@/lib/pools/removePlayer'
import { addMember, handOver, removeMember, setRole } from '../actions/members'
import { addNote, deletePerson, sendCode } from '../actions/people'
import { adjustPoints } from '../actions/points'
import { changeCode, deletePool, setArchived, setJoining } from '../actions/pools'
import { decideMessage, decidePage } from '../actions/reports'

// Made-up people. Pinned: the log comes first, nobody does the same thing twice, and what half worked says so.
const KEY = '00000000-0000-4000-8000-000000000001'
const staff = { account_id: 'staff-1', name: 'Alex Reed', email: 'alex@sportpool.io', role: 'super_admin' as const, active: true }

type Seed = Record<string, Array<Record<string, unknown>>>
type Rules = Parameters<typeof fakeDb>[2]
function world(more: Seed = {}, rules: Rules = {}) {
  const db = fakeDb(
    {
      staff_log: [], staff_notes: [], point_adjustments: [], pool_purchases: [], landing_reports: [], landing_takedowns: [], pool_message_reactions: [],
      users: [{ user_id: 'mia', username: 'mia', full_name: 'Mia Lowe', email: 'mia@example.com', auth_user_id: 'auth-mia' }],
      pools: [{ pool_id: 'p1', pool_name: 'Friday Office', pool_code: 'FRIDAY', status: 'open', archived_at: null, accepting_members: true, admin_user_id: 'dana' }],
      pool_members: [{ member_id: 'm-dana', pool_id: 'p1', user_id: 'dana', role: 'admin' }, { member_id: 'm-mia', pool_id: 'p1', user_id: 'mia', role: 'player' }],
      ...more,
    },
    {},
    { unique: { point_adjustments: 'id', landing_takedowns: 'pool_id' }, ...rules },
  )
  const reset = vi.fn(async () => ({ error: null as null | { status?: number } }))
  const admin = Object.assign(db.client as object, {
    auth: { resetPasswordForEmail: reset, admin: { getUserById: async () => ({ data: { user: { email: 'mia.signin@example.com' } }, error: null }) } },
  }) as never
  return { ...db, by: { admin, staff, why: 'They asked' }, reset, kinds: () => db.tables.staff_log.map((l) => l.kind) }
}
const logBroken: Rules = { fail: (table, op) => (table === 'staff_log' && op === 'insert' ? 'log is down' : null) }

beforeEach(() => vi.clearAllMocks())

describe('log first: when the log write fails, the action isn’t called', () => {
  const report = [{ report_id: 'r1', message_id: 'x1', pool_id: 'p1', reported_user_id: 'mia', status: 'open' }]
  const entry = [{ entry_id: 'e1', user_id: 'mia', member_id: 'm-mia', retired_at: null, pool_members: { pool_id: 'p1', pools: { prediction_mode: 'league_pickem', league_mode: 'pickem' } } }]
  const all: Array<[string, (w: ReturnType<typeof world>) => Promise<unknown>]> = [
    ['password code', (w) => sendCode(w.by, 'mia')],
    ['note', (w) => addNote(w.by, 'mia', { note: 'Hello' })],
    ['delete account', (w) => deletePerson(w.by, 'mia', 'mia')],
    ['add', (w) => addMember(w.by, 'p1', 'zoe')],
    ['remove', (w) => removeMember(w.by, 'p1', 'mia')],
    ['role', (w) => setRole(w.by, 'p1', 'mia', 'admin')],
    ['hand over', (w) => handOver(w.by, 'p1', 'mia')],
    ['code', (w) => changeCode(w.by, 'p1', 'NEWCODE')],
    ['joining', (w) => setJoining(w.by, 'p1', false)],
    ['archive', (w) => setArchived(w.by, 'p1', true)],
    ['delete pool', (w) => deletePool(w.by, 'p1', 'FRIDAY')],
    ['points', (w) => adjustPoints(w.by, 'e1', { amount: 5, key: KEY })],
    ['message', (w) => decideMessage(w.by, 'r1', 'remove')],
    ['page', (w) => decidePage(w.by, 'p1', 'off')],
  ]
  it.each(all)('%s', async (_name, run) => {
    const w = world({ pool_message_reports: report, pool_entries: entry, league_entry_totals: [] }, logBroken)
    const before = JSON.stringify(w.tables)
    await expect(run(w)).rejects.toThrow('log is down')
    expect(JSON.stringify(w.tables)).toBe(before)
    for (const f of [w.reset, joinPool, removePlayer, deleteAccount, enqueue]) expect(f).not.toHaveBeenCalled()
  })
})

describe('what goes wrong part-way', () => {
  it('writes a second line saying it didn’t go through', async () => {
    const w = world({}, { fail: (t, op) => (t === 'pools' && op === 'update' ? 'no' : null) })
    await expect(changeCode(w.by, 'p1', 'NEWCODE')).rejects.toThrow()
    expect(w.kinds()).toEqual(['pool_code', 'didnt_work'])
  })

  it('a handover that can’t step the old admin down says so, and the pool still has its new one', async () => {
    const w = world({}, { fail: (t, op, p) => (t === 'pool_members' && op === 'update' && p?.role === 'player' ? 'no' : null) })
    expect(await handOver(w.by, 'p1', 'mia')).toEqual({ done: 'Handed over', but: 'The old admin is still an admin too.' })
    expect(w.tables.pools[0].admin_user_id).toBe('mia')
  })

  it('a handover that fails leaves the old admin in place', async () => {
    const w = world({}, { fail: (t, op) => (t === 'pools' && op === 'update' ? 'no' : null) })
    await expect(handOver(w.by, 'p1', 'mia')).rejects.toThrow()
    expect(w.tables.pool_members.find((m) => m.user_id === 'dana')!.role).toBe('admin')
  })

  it('an account that only half went says to do it again', async () => {
    vi.mocked(deleteAccount).mockResolvedValueOnce({ ok: false, status: 500, error: 'x', started: true } as never)
    await expect(deletePerson(world().by, 'mia', 'MIA')).rejects.toThrow('Only part of it went. Delete it again to finish.')
  })
})

describe('people', () => {
  it('sends the code to the sign-in’s address, which can differ from the profile’s', async () => {
    const w = world()
    await sendCode(w.by, 'mia')
    expect(w.reset).toHaveBeenCalledWith('mia.signin@example.com')
  })

  it('never writes a name or an email in the log', async () => {
    const w = world()
    await sendCode(w.by, 'mia')
    await removeMember(w.by, 'p1', 'mia')
    await addNote(w.by, 'mia', { note: 'Mia Lowe rang', flag: true })
    expect(w.kinds()).toEqual(['password_code', 'remove_member', 'note', 'flag'])
    expect(JSON.stringify(w.tables.staff_log.map((l) => l.summary))).not.toMatch(/mia|lowe|example/i)
  })

  it('won’t delete without the right name, or somebody who still runs a pool', async () => {
    await expect(deletePerson(world().by, 'mia', 'mai')).rejects.toThrow('That name doesn’t match.')
    const runs = world({ pools: [{ pool_id: 'p1', pool_name: 'Friday Office', admin_user_id: 'mia' }] })
    await expect(deletePerson(runs.by, 'mia', 'mia')).rejects.toThrow('Friday Office needs a new admin first.')
    expect(deleteAccount).not.toHaveBeenCalled()
  })
})

describe('pools', () => {
  it('won’t remove whoever runs it, or an admin', async () => {
    await expect(removeMember(world().by, 'p1', 'dana')).rejects.toThrow('Hand it over first.')
    await expect(setRole(world().by, 'p1', 'dana', 'player')).rejects.toThrow('Hand it over first.')
    expect(removePlayer).not.toHaveBeenCalled()
  })

  it('won’t take a code another pool has, or one that isn’t letters and numbers', async () => {
    const w = world()
    w.tables.pools.push({ pool_id: 'p2', pool_code: 'TAKEN1' })
    await expect(changeCode(w.by, 'p1', 'taken1')).rejects.toThrow('Another pool has that code.')
    await expect(changeCode(w.by, 'p1', 'no spaces')).rejects.toThrow('letters and numbers')
    expect(w.kinds()).toEqual([])
  })

  it('archives once: the second person is told, and the members hear once', async () => {
    const w = world()
    expect(await setArchived(w.by, 'p1', true)).toEqual({ done: 'Pool archived' })
    await expect(setArchived(w.by, 'p1', true)).rejects.toThrow('It’s already archived.')
    expect(enqueue).toHaveBeenCalledTimes(1)
    expect(w.tables.pools[0].archived_by).toBeNull()
  })

  it('won’t delete a pool somebody paid for, or without its code', async () => {
    await expect(deletePool(world().by, 'p1', 'FRIDAYS')).rejects.toThrow('That code doesn’t match.')
    const paid = world({ pool_purchases: [{ purchase_id: 'b1', pool_id: 'p1' }] })
    await expect(deletePool(paid.by, 'p1', 'friday')).rejects.toThrow('Archive it instead.')
    expect(paid.tables.pools).toHaveLength(1)
  })
})

describe('adjusting points', () => {
  const at = (prediction_mode: string, league_mode: string | null, more: Seed = {}, rules: Rules = {}) =>
    world({
      pool_entries: [{ entry_id: 'e1', user_id: 'mia', member_id: 'm-mia', retired_at: null, point_adjustment: 0, pool_members: { pool_id: 'p1', pools: { prediction_mode, league_mode } } }],
      league_entry_totals: [{ entry_id: 'e1', pool_id: 'p1', match_points: 300, bonus_points: 20, point_adjustment: 10, total_points: 330 }],
      ...more,
    }, { unique: { point_adjustments: 'id' }, ...rules })

  it('a league pool: the league totals, and never the World Cup column', async () => {
    const w = at('league_pickem', 'pickem')
    expect(await adjustPoints(w.by, 'e1', { amount: -50, key: KEY })).toEqual({ done: 'Points adjusted' })
    expect(w.tables.league_entry_totals[0]).toMatchObject({ point_adjustment: -40, total_points: 280 })
    expect(w.tables.pool_entries[0].point_adjustment).toBe(0)
    expect(w.rpcCalls.map((c) => c.fn)).toEqual(['league_finalize_ranks'])
  })

  it('a league entry with no score yet', async () => {
    const w = at('league_pickem', 'pickem', { league_entry_totals: [] })
    await adjustPoints(w.by, 'e1', { amount: 25, key: KEY })
    expect(w.tables.league_entry_totals[0]).toMatchObject({ point_adjustment: 25, total_points: 25 })
  })

  it('a World Cup pool: the entry, as the sum of its records', async () => {
    const w = at('full_tournament', null, { point_adjustments: [{ id: 'old', entry_id: 'e1', amount: 5 }] })
    await adjustPoints(w.by, 'e1', { amount: 50, key: KEY })
    expect(w.tables.pool_entries[0].point_adjustment).toBe(55)
    expect(w.tables.league_entry_totals[0].point_adjustment).toBe(10)
  })

  it('the same one sent twice adds once', async () => {
    const w = at('league_pickem', 'pickem')
    await adjustPoints(w.by, 'e1', { amount: 50, key: KEY })
    await expect(adjustPoints(w.by, 'e1', { amount: 50, key: KEY })).rejects.toThrow('already been added')
    expect(w.tables.league_entry_totals[0].point_adjustment).toBe(60)
    expect(enqueue).toHaveBeenCalledTimes(1)
  })

  it('leaves no record, and tells nobody, when the total can’t be written', async () => {
    const w = at('league_pickem', 'pickem', {}, { fail: (t, op) => (t === 'league_entry_totals' && op === 'update' ? 'no' : null) })
    await expect(adjustPoints(w.by, 'e1', { amount: 50, key: KEY })).rejects.toThrow()
    expect(w.tables.point_adjustments).toEqual([])
    expect(enqueue).not.toHaveBeenCalled()
  })

  it('not in Last Man Standing, and not nothing', async () => {
    await expect(adjustPoints(at('league_pickem', 'last_man_standing').by, 'e1', { amount: 5, key: KEY })).rejects.toThrow('has no points')
    for (const amount of [0, 1.5, '50']) await expect(adjustPoints(at('league_pickem', 'pickem').by, 'e1', { amount, key: KEY })).rejects.toThrow('whole number')
    await expect(adjustPoints(at('league_pickem', 'pickem').by, 'e1', { amount: 20_000, key: KEY })).rejects.toThrow('the most at once')
  })
})

describe('reports', () => {
  const reported = (rules: Rules = {}) => world({
    pool_message_reports: ['r1', 'r2'].map((report_id) => ({ report_id, message_id: 'x1', pool_id: 'p1', reported_user_id: 'mia', status: 'open' })),
    pool_messages: [{ message_id: 'x1', content: 'Rude', deleted_at: null }],
  }, rules)

  it('two people deciding the same one: the second is told', async () => {
    const w = reported()
    expect(await decideMessage(w.by, 'r1', 'remove')).toEqual({ done: 'Message removed' })
    await expect(decideMessage(w.by, 'r2', 'fine')).rejects.toThrow('Somebody has already dealt with this.')
    expect(w.tables.pool_messages[0]).toMatchObject({ content: 'Message deleted', deleted_by: null })
    expect(w.tables.pool_message_reports.map((r) => r.status)).toEqual(['actioned', 'actioned'])
  })

  it('both pressing at the same moment: one gets it', async () => {
    const w = reported()
    const both = await Promise.allSettled([decideMessage(w.by, 'r1', 'fine'), decideMessage(w.by, 'r1', 'fine')])
    expect(both.map((b) => b.status).sort()).toEqual(['fulfilled', 'rejected'])
  })

  it('opens the report again when the message can’t be removed', async () => {
    const w = reported({ fail: (t, op) => (t === 'pool_messages' && op === 'update' ? 'no' : null) })
    await expect(decideMessage(w.by, 'r1', 'remove')).rejects.toThrow()
    expect(w.tables.pool_message_reports.every((r) => r.status === 'open')).toBe(true)
  })

  it('a page: down closes its reports and names nobody, then back', async () => {
    const w = world({ landing_reports: [{ report_id: 'l1', pool_id: 'p1', status: 'open' }] })
    await decidePage(w.by, 'p1', 'off')
    expect(w.tables.landing_takedowns).toEqual([{ pool_id: 'p1', taken_down_by: null }])
    expect(w.tables.landing_reports[0].status).toBe('actioned')
    await expect(decidePage(w.by, 'p1', 'off')).rejects.toThrow('already down')
    await decidePage(w.by, 'p1', 'on')
    expect(w.tables.landing_takedowns).toEqual([])
  })
})
