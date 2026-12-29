import 'server-only'
import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { centsFrom, COVERS, CURRENCIES, dayWords, FILE_MAX, FILE_TYPES, isDay, isDollars, monthOf, monthWords } from '../finance'
import { BUCKET, today } from '../read/finance'
import { NotFound, Stop } from '../route'
import { act, idIn, words, type Asked, type By, type Done } from './run'

// =============================================================
// Finance: lines, subscriptions, amounts and their invoices
// =============================================================
// ⚠ NO AMOUNTS IN THE LOG. Support can read the log and can't open Finance.
//
// ⚠ AN INVOICE NEVER CHANGES WHAT'S COUNTED. The amount counts itself, and a subscription already counts
// every month. So if keeping the invoice fails after the amount is saved, the amount stays and the
// answer says the invoice didn't.
//
// The file goes from the browser straight to the private bucket, with a one-time address made here:
// Vercel refuses anything over 4.5 MB. Nothing is saved against a file until it's really there.
// =============================================================

type Who = Omit<By, 'why'>
type FileRow = { id: string; path: string; name: string; entry_id: string | null; bill_id: string | null; actual_id: string | null }
type LineRow = { id: string; group_key: string; name: string; source: string }

const optional = (asked: Asked, field: string, max: number): string | null => {
  const text = typeof asked[field] === 'string' ? (asked[field] as string).trim() : ''
  if (text.length > max) throw new Stop(`Keep it under ${max} characters.`)
  return text || null
}
function ok<T>(what: string, r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return r.data
}

function moneyFrom(asked: Asked, zero = false) {
  const cents = (field: string, missing: string) => {
    const n = centsFrom(asked[field])
    if (n === null || (n === 0 && !zero)) throw new Stop(missing)
    return n
  }
  const currency = String(asked.currency ?? '')
  if (!CURRENCIES.includes(currency)) throw new Stop('Choose the currency.')
  const amount_cents = cents('amount', 'Type the amount, like 25.00.')
  return { amount_cents, currency, usd_cents: isDollars(currency) ? amount_cents : cents('usd', 'Type what it came to in US dollars.') }
}
function dayFrom(asked: Asked, field: string, missing: string): string {
  if (!isDay(asked[field])) throw new Stop(missing)
  return asked[field] as string
}
function monthFrom(asked: Asked): string {
  const month = monthOf(dayFrom(asked, 'month', 'Choose the month.'))
  if (month > today()) throw new Stop('That month hasn’t started yet.')
  return month
}

async function lineOf(admin: SupabaseClient, id: string): Promise<LineRow> {
  const line = ok('line', await admin.from('finance_lines').select('id, group_key, name, source').eq('id', id).is('removed_at', null).maybeSingle())
  if (!line) throw new Stop('That line isn’t there any more.', 409)
  return line as LineRow
}
async function rowOf<T>(admin: SupabaseClient, table: string, id: string): Promise<T> {
  const row = ok(table, await admin.from(table).select('*').eq('id', id).maybeSingle())
  if (!row) throw new NotFound()
  return row as T
}

/** The group named, or a new one still to be made. */
async function groupFrom(admin: SupabaseClient, asked: Asked) {
  if (asked.group !== 'new') {
    const group = ok('group', await admin.from('finance_groups').select('key, name').eq('key', String(asked.group ?? '')).maybeSingle())
    if (!group) throw new Stop('Choose its group.')
    return { key: group.key as string, name: group.name as string, make: null }
  }
  const name = words(asked, 'groupName', 60, 'Name the new group.')
  const kind = asked.kind
  if (kind !== 'sales' && kind !== 'off' && kind !== 'cost') throw new Stop('Choose what the group is.')
  const key = `g${randomUUID().replaceAll('-', '').slice(0, 12)}`
  return { key, name, make: { key, name, kind } }
}

type Target = { name: string; /** Makes the line if it's new, and takes it back if what follows fails. */ on: <T>(work: (lineId: string) => Promise<T>) => Promise<T> }
/** Where a cost goes: a line that's there, or one made with it. */
async function targetFrom({ admin, staff }: Who, asked: Asked): Promise<Target> {
  if (asked.line !== 'new') {
    const line = await lineOf(admin, idIn(asked, 'line', 'Choose its line.'))
    if (line.source !== 'entries') throw new Stop('We work this line out. Add its real amount instead.')
    return { name: line.name, on: (work) => work(line.id) }
  }
  const name = words(asked, 'lineName', 80, 'Name the new line.')
  const group = await groupFrom(admin, asked)
  return {
    name,
    on: async (work) => {
      const last = async (table: string, key?: string) => {
        let q = admin.from(table).select('sort').order('sort', { ascending: false }).limit(1)
        if (key) q = q.eq('group_key', key)
        return Number((ok(table, await q) as Array<{ sort: number }>)[0]?.sort ?? 0) + 10
      }
      if (group.make) ok('group', await admin.from('finance_groups').insert({ ...group.make, sort: await last('finance_groups'), created_by: staff.account_id }))
      const id = randomUUID()
      try {
        ok('line', await admin.from('finance_lines').insert({ id, group_key: group.key, name, sort: await last('finance_lines', group.key), created_by: staff.account_id }))
        return await work(id)
      } catch (e) {
        // Trying again would otherwise leave two
        await admin.from('finance_lines').delete().eq('id', id)
        if (group.make) await admin.from('finance_groups').delete().eq('key', group.key)
        throw e
      }
    },
  }
}

// ---------------------------------------------------------------- invoices
/** A file that's in the bucket and not kept with anything yet. */
async function fileFrom(admin: SupabaseClient, asked: Asked, needed = false): Promise<FileRow | null> {
  if (!asked.file && !needed) return null
  const id = idIn(asked, 'file', 'Add the invoice.')
  const file = ok('invoice', await admin.from('finance_files').select('id, path, name, entry_id, bill_id, actual_id').eq('id', id).is('removed_at', null).maybeSingle()) as FileRow | null
  if (!file || file.entry_id || file.bill_id || file.actual_id) throw new Stop('Add the invoice again.', 409)
  const there = await admin.storage.from(BUCKET).exists(file.path)
  if (!there.data) throw new Stop('The invoice didn’t arrive. Add it again.', 409)
  return file
}
type Keep = { entry_id: string } | { actual_id: string } | { bill_id: string; for_month: string }
async function attach(admin: SupabaseClient, file: FileRow, to: Keep) {
  // One each for an amount: a new one takes the old one's place, which stays on record
  const [column, id] = Object.entries(to)[0]
  if (column !== 'bill_id') ok('invoice', await admin.from('finance_files').update({ removed_at: new Date().toISOString() }).eq(column, id).is('removed_at', null))
  ok('invoice', await admin.from('finance_files').update(to).eq('id', file.id))
}
async function keep(admin: SupabaseClient, file: FileRow | null, to: Keep, done: string): Promise<Done> {
  if (!file) return { done }
  try {
    await attach(admin, file, to)
    return { done }
  } catch (e) {
    console.error('[staff] invoice not kept', e)
    return { done, but: 'Its invoice wasn’t kept. Add it again.' }
  }
}

/** Somewhere to put a file: its row, and an address that takes that one file. */
export async function startFile({ admin, staff }: Who, asked: Asked): Promise<{ id: string; name: string; url: string }> {
  const type = String(asked.type ?? '')
  if (!Object.hasOwn(FILE_TYPES, type)) throw new Stop('Choose a PDF or a photo.')
  if (typeof asked.size !== 'number' || !(asked.size > 0)) throw new Stop('That file is empty.')
  if (asked.size > FILE_MAX) throw new Stop('Choose a file under 10 MB.')
  const name = String(asked.name ?? '').replace(/[\u0000-\u001f\u007f/\\]/g, '').trim().slice(0, 200) || 'Invoice'
  const id = randomUUID()
  const path = `${today().slice(0, 7).replace('-', '/')}/${id}.${FILE_TYPES[type]}`
  const address = await admin.storage.from(BUCKET).createSignedUploadUrl(path)
  if (address.error) throw new Error(`invoice address: ${address.error.message}`)
  ok('invoice', await admin.from('finance_files').insert({ id, path, name, type, created_by: staff.account_id }))
  return { id, name, url: address.data.signedUrl }
}

/** An invoice for a subscription that's already here, for one month. */
async function addInvoice({ admin, staff }: Who, asked: Asked): Promise<Done> {
  const bill = await rowOf<{ id: string; line_id: string }>(admin, 'finance_bills', idIn(asked, 'bill', 'Choose the subscription.'))
  const month = monthFrom(asked)
  const line = await lineOf(admin, bill.line_id)
  const file = (await fileFrom(admin, asked, true))!
  return act(admin, { staff, kind: 'finance', summary: `Finance: added an invoice to ${line.name} for ${monthWords(month)}` }, async () => {
    await attach(admin, file, { bill_id: bill.id, for_month: month })
    return { done: 'Invoice added' }
  })
}
async function removeInvoice({ admin, staff }: Who, asked: Asked): Promise<Done> {
  const file = await rowOf<FileRow & { removed_at: string | null }>(admin, 'finance_files', idIn(asked, 'id', 'Choose the invoice.'))
  if (file.removed_at) throw new NotFound()
  return act(admin, { staff, kind: 'finance', summary: 'Finance: removed an invoice' }, async () => {
    ok('invoice', await admin.from('finance_files').update({ removed_at: new Date().toISOString() }).eq('id', file.id))
    return { done: 'Invoice removed' }
  })
}

// ---------------------------------------------------------------- amounts
async function saveEntry(who: Who, asked: Asked): Promise<Done> {
  const { admin, staff } = who
  const was = asked.id ? await rowOf<{ id: string; line_id: string }>(admin, 'finance_entries', idIn(asked, 'id', '')) : null
  const target = await targetFrom(who, was ? { line: was.line_id } : asked)
  const on = dayFrom(asked, 'on', 'Choose the day it was paid.')
  if (on > today()) throw new Stop('That day hasn’t come yet.')
  if (!COVERS.includes(asked.months as number)) throw new Stop('Choose how many months it covers.')
  const row = { on_date: on, months: asked.months as number, ...moneyFrom(asked), what: optional(asked, 'what', 160), campaign: optional(asked, 'campaign', 80) }
  const file = await fileFrom(admin, asked)
  return act(admin, { staff, kind: 'finance', summary: `Finance: ${was ? 'changed' : 'added'} an amount on ${target.name}, ${dayWords(on)}` }, async () => {
    const id = was?.id ?? randomUUID()
    if (was) ok('amount', await admin.from('finance_entries').update(row).eq('id', id))
    else await target.on(async (line_id) => ok('amount', await admin.from('finance_entries').insert({ id, line_id, ...row, created_by: staff.account_id })))
    return keep(admin, file, { entry_id: id }, was ? 'Saved' : 'Cost added')
  })
}

async function saveBill(who: Who, asked: Asked): Promise<Done> {
  const { admin, staff } = who
  const was = asked.id ? await rowOf<{ id: string; line_id: string }>(admin, 'finance_bills', idIn(asked, 'id', '')) : null
  const target = await targetFrom(who, was ? { line: was.line_id } : asked)
  const { row, from } = billFrom(asked)
  const file = await fileFrom(admin, asked)
  return act(admin, { staff, kind: 'finance', summary: `Finance: ${was ? 'changed' : 'added'} a subscription on ${target.name}` }, async () => {
    const id = was?.id ?? randomUUID()
    if (was) ok('subscription', await admin.from('finance_bills').update(row).eq('id', id))
    else await target.on(async (line_id) => ok('subscription', await admin.from('finance_bills').insert({ id, line_id, ...row, created_by: staff.account_id })))
    return keep(admin, file, { bill_id: id, for_month: monthOf(from) }, was ? 'Saved' : 'Subscription added')
  })
}
function billFrom(asked: Asked) {
  if (asked.every !== 'month' && asked.every !== 'year') throw new Stop('Choose every month or every year.')
  const from = dayFrom(asked, 'from', 'Choose the day it started.')
  const until = asked.until ? dayFrom(asked, 'until', 'Choose the day it stopped.') : null
  if (until && until <= from) throw new Stop('It has to stop after it started.')
  return { from, row: { ...moneyFrom(asked), every: asked.every, starts_on: from, ends_on: until, what: optional(asked, 'what', 160) } }
}

/** The real amount for a month on a line we work out. A second one for the same month replaces the first. */
async function saveActual({ admin, staff }: Who, asked: Asked): Promise<Done> {
  const was = asked.id ? await rowOf<{ id: string; line_id: string }>(admin, 'finance_actuals', idIn(asked, 'id', '')) : null
  const line = await lineOf(admin, was?.line_id ?? idIn(asked, 'line', 'Choose its line.'))
  if (line.source === 'entries') throw new Stop('Add a cost to this line instead.')
  const month = monthFrom(asked)
  const row = { month, ...moneyFrom(asked, true), what: optional(asked, 'what', 160) }
  const there = ok('real amount', await admin.from('finance_actuals').select('id').eq('line_id', line.id).eq('month', month).maybeSingle()) as { id: string } | null
  if (was && there && there.id !== was.id) throw new Stop(`${monthWords(month)} already has a real amount.`, 409)
  const file = await fileFrom(admin, asked)
  return act(admin, { staff, kind: 'finance', summary: `Finance: real amount for ${line.name}, ${monthWords(month)}` }, async () => {
    const old = was?.id ?? there?.id
    const id = old ?? randomUUID()
    if (old) ok('real amount', await admin.from('finance_actuals').update(row).eq('id', id))
    else ok('real amount', await admin.from('finance_actuals').insert({ id, line_id: line.id, ...row, created_by: staff.account_id }))
    return keep(admin, file, { actual_id: id }, 'Real amount saved')
  })
}

const KINDS = { entry: ['finance_entries', 'an amount', 'Amount deleted'], bill: ['finance_bills', 'a subscription', 'Subscription deleted'], actual: ['finance_actuals', 'a real amount', 'Real amount deleted'] } as const
async function remove({ admin, staff }: Who, asked: Asked, kind: keyof typeof KINDS): Promise<Done> {
  const [table, what, done] = KINDS[kind]
  const row = await rowOf<{ id: string; line_id: string }>(admin, table, idIn(asked, 'id', 'Choose one.'))
  const line = await rowOf<LineRow>(admin, 'finance_lines', row.line_id)
  return act(admin, { staff, kind: 'finance', summary: `Finance: deleted ${what} on ${line.name}` }, async () => {
    ok(table, await admin.from(table).delete().eq('id', row.id))
    return { done }
  })
}

// ---------------------------------------------------------------- lines
async function addLine(who: Who, asked: Asked): Promise<Done> {
  const { admin, staff } = who
  const target = await targetFrom(who, { ...asked, line: 'new' })
  const bill = asked.amount ? billFrom(asked) : null
  return act(admin, { staff, kind: 'finance', summary: `Finance: added the line ${target.name}` }, async () => {
    await target.on(async (line_id) => {
      if (bill) ok('subscription', await admin.from('finance_bills').insert({ id: randomUUID(), line_id, ...bill.row, created_by: staff.account_id }))
    })
    return { done: 'Line added' }
  })
}
async function saveLine({ admin, staff }: Who, asked: Asked): Promise<Done> {
  const line = await lineOf(admin, idIn(asked, 'id', 'Choose the line.'))
  const name = words(asked, 'lineName', 80, 'Name the line.')
  if (asked.group === 'new') throw new Stop('Choose its group.')
  const group = await groupFrom(admin, asked)
  if (line.source !== 'entries' && group.key !== line.group_key) throw new Stop('We work this line out, so it stays in its group.')
  const summary = name !== line.name ? `Finance: renamed the line ${line.name} to ${name}` : `Finance: moved the line ${name} to ${group.name}`
  return act(admin, { staff, kind: 'finance', summary }, async () => {
    ok('line', await admin.from('finance_lines').update({ name, group_key: group.key }).eq('id', line.id))
    return { done: 'Saved' }
  })
}
async function removeLine({ admin, staff }: Who, asked: Asked): Promise<Done> {
  const line = await lineOf(admin, idIn(asked, 'id', 'Choose the line.'))
  if (line.source !== 'entries') throw new Stop('We work this line out, so it stays.')
  return act(admin, { staff, kind: 'finance', summary: `Finance: removed the line ${line.name}` }, async () => {
    ok('line', await admin.from('finance_lines').update({ removed_at: new Date().toISOString() }).eq('id', line.id))
    return { done: 'Line removed' }
  })
}

const DO: Record<string, (who: Who, asked: Asked) => Promise<Done>> = {
  entry: saveEntry,
  bill: saveBill,
  actual: saveActual,
  invoice: addInvoice,
  'delete-entry': (who, asked) => remove(who, asked, 'entry'),
  'delete-bill': (who, asked) => remove(who, asked, 'bill'),
  'delete-actual': (who, asked) => remove(who, asked, 'actual'),
  'remove-invoice': removeInvoice,
  'add-line': addLine,
  line: saveLine,
  'remove-line': removeLine,
}
export async function doFinance(who: Who, action: string, asked: Asked): Promise<Done> {
  if (!Object.hasOwn(DO, action)) throw new NotFound()
  return DO[action](who, asked)
}
