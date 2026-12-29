import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createAdminClient: vi.fn() }))

import { fakeDb } from '@/lib/crews/__tests__/fakeDb'
import { doFinance, startFile } from '../actions/finance'
import { invoiceLink, readFinance, today } from '../read/finance'

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const [HOST, DATA, PLUS, BILL, ENTRY, FILE, OTHER] = [1, 2, 3, 4, 5, 6, 7].map(U)
const staff = { account_id: 'staff-1', name: 'Alex Reed', email: 'alex@sportpool.io', role: 'super_admin' as const, active: true }
const money = { amount_cents: 2500, currency: 'USD', usd_cents: 2500 }
const COST = { line: DATA, amount: '51.30', currency: 'USD', on: '2026-09-20', months: 3, what: 'Three months' }
const SUB = { line: HOST, amount: '25', currency: 'USD', every: 'month', from: '2026-05-27' }

type Rules = NonNullable<Parameters<typeof fakeDb>[2]>
function world(rules: Rules = {}, arrived = true) {
  const file = (id: string, more = {}) => ({ id, path: `2026/12/${id}.pdf`, name: 'invoice.pdf', type: 'application/pdf', entry_id: null, bill_id: null, actual_id: null, for_month: null, removed_at: null, ...more })
  const db = fakeDb({
    staff_log: [],
    finance_groups: [{ key: 'sales', name: 'Sales', kind: 'sales', sort: 10 }, { key: 'running', name: 'Running SportPool', kind: 'cost', sort: 30 }],
    finance_lines: [
      { id: HOST, group_key: 'running', name: 'Host', source: 'entries', sort: 10, removed_at: null }, { id: DATA, group_key: 'running', name: 'Match data', source: 'entries', sort: 20, removed_at: null },
      { id: PLUS, group_key: 'sales', name: 'Pool Plus', source: 'plus', sort: 10, removed_at: null },
    ],
    finance_bills: [{ id: BILL, line_id: HOST, ...money, every: 'month', starts_on: '2026-05-27', ends_on: null, what: 'Pro' }],
    finance_entries: [{ id: ENTRY, line_id: DATA, ...money, on_date: '2026-08-10', months: 1, what: null, campaign: null }],
    finance_actuals: [],
    finance_files: [file(FILE), file(OTHER, { entry_id: ENTRY })],
  }, { staff_finance_sales: [{ source: 'plus', month: '2026-12-01', cents: '1900', others: '0' }] }, rules)
  const storage = {
    exists: vi.fn(async () => ({ data: arrived, error: null })),
    createSignedUploadUrl: vi.fn(async (path: string) => ({ data: { signedUrl: `https://store/${path}?token=t`, token: 't', path }, error: null })),
    createSignedUrl: vi.fn(async (path: string, seconds: number) => ({ data: { signedUrl: `https://store/${path}?for=${seconds}` }, error: null })),
  }
  const admin = Object.assign(db.client as object, { storage: { from: () => storage } }) as never
  return { t: db.tables, admin, storage, who: { admin, staff }, go: (action: string, asked: Record<string, unknown>) => doFinance({ admin, staff }, action, asked), log: () => db.tables.staff_log.map((l) => l.summary) }
}

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))

describe('log first', () => {
  const all: Array<[string, Record<string, unknown>]> = [
    ['entry', COST], ['entry', { ...COST, id: ENTRY }], ['bill', SUB], ['bill', { ...SUB, id: BILL }], ['actual', { line: PLUS, month: '2026-11-01', amount: '5', currency: 'USD' }],
    ['invoice', { bill: BILL, month: '2026-11-01', file: FILE }], ['delete-entry', { id: ENTRY }], ['delete-bill', { id: BILL }], ['remove-invoice', { id: OTHER }],
    ['add-line', { lineName: 'Icons', group: 'running' }], ['line', { id: HOST, lineName: 'Hosting', group: 'running' }], ['remove-line', { id: HOST }],
  ]
  it.each(all)('%s: nothing changes when the log can’t be written', async (action, asked) => {
    const w = world({ fail: (table, op) => (table === 'staff_log' && op === 'insert' ? 'log is down' : null) })
    const before = JSON.stringify(w.t)
    await expect(w.go(action, asked)).rejects.toThrow('log is down')
    expect(JSON.stringify(w.t)).toBe(before)
  })
  it.each(all)('%s: says what, and never how much', async (action, asked) => {
    const w = world()
    await w.go(action, asked)
    expect(w.log()).toHaveLength(1)
    expect(w.log()[0]).toMatch(/^Finance: /)
    expect(w.log()[0]).not.toMatch(/\$|USD|51\.30|\b25\b/)
  })
})

describe('adding a cost', () => {
  it('paid once, for three months, with its invoice', async () => {
    const w = world()
    expect(await w.go('entry', { ...COST, file: FILE })).toEqual({ done: 'Cost added' })
    const made = w.t.finance_entries[1]
    expect(made).toMatchObject({ line_id: DATA, on_date: '2026-09-20', months: 3, amount_cents: 5130, usd_cents: 5130, created_by: 'staff-1' })
    expect(w.t.finance_files[0].entry_id).toBe(made.id)
  })
  it('another currency needs what it came to in dollars', async () => {
    const w = world()
    await expect(w.go('entry', { ...COST, currency: 'EUR' })).rejects.toThrow('US dollars')
    await w.go('entry', { ...COST, currency: 'EUR', usd: '55.10' })
    expect(w.t.finance_entries[1]).toMatchObject({ amount_cents: 5130, currency: 'EUR', usd_cents: 5510 })
  })
  it('on a new line in a new group', async () => {
    const w = world()
    await w.go('entry', { ...COST, line: 'new', lineName: 'Flyers', group: 'new', groupName: 'Marketing', kind: 'cost' })
    const group = w.t.finance_groups[2]
    expect(group).toMatchObject({ name: 'Marketing', kind: 'cost', sort: 40 })
    expect(w.t.finance_lines[3]).toMatchObject({ name: 'Flyers', group_key: group.key })
    expect(w.t.finance_entries[1].line_id).toBe(w.t.finance_lines[3].id)
  })
  it('if the amount can’t be saved, the new line and group go too', async () => {
    const w = world({ fail: (table, op) => (table === 'finance_entries' && op === 'insert' ? 'no' : null) })
    await expect(w.go('entry', { ...COST, line: 'new', lineName: 'Flyers', group: 'new', groupName: 'Marketing', kind: 'cost' })).rejects.toThrow()
    expect([w.t.finance_lines.length, w.t.finance_groups.length]).toEqual([3, 2])
    expect(w.log().at(-1)).toMatch(/^Didn’t go through/)
  })
  it('refuses what isn’t right, before anything is written', async () => {
    const w = world()
    const no: Array<[string, Record<string, unknown>, string]> = [
      ['entry', { ...COST, amount: '0' }, 'amount'], ['entry', { ...COST, on: '2999-01-01' }, 'day'], ['entry', { ...COST, months: 5 }, 'months'], ['entry', { ...COST, line: PLUS }, 'real amount'],
      ['entry', { ...COST, currency: 'XXX' }, 'currency'], ['bill', { ...SUB, until: '2026-05-27' }, 'after'], ['bill', { ...SUB, every: 'week' }, 'every'],
      ['actual', { line: HOST, month: '2026-11-01', amount: '5', currency: 'USD' }, 'Add a cost'], ['remove-line', { id: PLUS }, 'stays'], ['line', { id: PLUS, lineName: 'x', group: 'running' }, 'stays'],
      ['invoice', { bill: BILL, month: '2026-11-01' }, 'Add the invoice'], ['entry', { ...COST, file: OTHER }, 'again'],
    ]
    for (const [action, asked, says] of no) await expect(w.go(action, asked), JSON.stringify(asked)).rejects.toThrow(says)
    for (const action of ['nothing', 'constructor']) await expect(w.go(action, {})).rejects.toThrow()
    expect(w.log()).toEqual([])
  })
})

describe('invoices', () => {
  it('one that never arrived isn’t kept, and nothing is saved', async () => {
    const w = world({}, false)
    await expect(w.go('entry', { ...COST, file: FILE })).rejects.toThrow('didn’t arrive')
    expect(w.t.finance_entries).toHaveLength(1)
  })
  it('a new one takes the old one’s place, which stays on record', async () => {
    const w = world()
    await w.go('entry', { ...COST, id: ENTRY, file: FILE })
    expect(w.t.finance_files.map((f) => [f.entry_id, f.removed_at !== null])).toEqual([[ENTRY, false], [ENTRY, true]])
  })
  it('if it can’t be kept, the cost stays and the answer says so', async () => {
    const w = world({ fail: (table, op) => (table === 'finance_files' && op === 'update' ? 'no' : null) })
    expect(await w.go('entry', { ...COST, file: FILE })).toEqual({ done: 'Cost added', but: expect.stringContaining('invoice') })
    expect(w.t.finance_entries).toHaveLength(2)
  })
  it('one for a subscription, for its month', async () => {
    const w = world()
    await w.go('invoice', { bill: BILL, month: '2026-11-14', file: FILE })
    expect(w.t.finance_files[0]).toMatchObject({ bill_id: BILL, for_month: '2026-11-01' })
    expect(w.t.finance_bills).toHaveLength(1)
  })
  it('PDFs and photos up to 10 MB, under a name that can’t be guessed', async () => {
    const w = world()
    const f = { name: '../../x\u0000.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 }
    const got = await startFile(w.who, f)
    expect(w.storage.createSignedUploadUrl.mock.calls[0][0]).toBe(`${today().slice(0, 7).replace('-', '/')}/${got.id}.pdf`)
    expect(got.name).toBe('....x.pdf')
    for (const bad of [{ ...f, size: f.size + 1 }, { ...f, size: 0 }, { ...f, type: 'image/heic' }, { ...f, type: 'text/html' }, { ...f, type: 'toString' }]) await expect(startFile(w.who, bad)).rejects.toThrow()
  })
  it('opens with a link that stops after ten minutes', async () => {
    const w = world()
    expect((await invoiceLink(w.admin, FILE)).url).toContain('for=600')
    await expect(invoiceLink(w.admin, U(99))).rejects.toThrow()
  })
})

describe('real amounts and lines', () => {
  it('a second one for the month replaces the first', async () => {
    const w = world()
    await w.go('actual', { line: PLUS, month: '2026-11-01', amount: '5', currency: 'USD' })
    await w.go('actual', { line: PLUS, month: '2026-11-01', amount: '0', currency: 'USD' })
    expect(w.t.finance_actuals).toEqual([expect.objectContaining({ month: '2026-11-01', usd_cents: 0 })])
  })
  it('a removed line keeps its amounts', async () => {
    const w = world()
    await w.go('remove-line', { id: HOST })
    expect(w.t.finance_bills).toHaveLength(1)
    expect((await readFinance(w.admin)).lines.map((l) => l.id)).not.toContain(HOST)
  })
  it('a line can come with its subscription', async () => {
    const w = world()
    await w.go('add-line', { ...SUB, lineName: 'Icons', group: 'running' })
    expect(w.t.finance_bills[1]).toMatchObject({ line_id: w.t.finance_lines[3].id, starts_on: '2026-05-27' })
  })
})

it('reads it all, each invoice with what it’s for', async () => {
  const w = world()
  await w.go('invoice', { bill: BILL, month: '2026-11-14', file: FILE })
  const d = await readFinance(w.admin)
  expect(d.sales).toEqual([{ source: 'plus', month: '2026-12-01', cents: 1900, others: 0 }])
  expect(d.bills[0]).toMatchObject({ line: HOST, usd: 2500, files: [{ id: FILE, month: '2026-11-01' }] })
  expect(d.entries[0]).toMatchObject({ line: DATA, on: '2026-08-10', file: { id: OTHER } })
})

it('today is Bermuda’s', () => {
  expect(today(new Date('2027-01-01T03:30:00Z'))).toBe('2026-12-31')
})
