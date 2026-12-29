import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { FinanceData, Invoice, Kind } from '../finance'
import { NotFound } from '../route'

export const BUCKET = 'finance'
const LINK_SECONDS = 600

/** Today where SportPool is run from. Months and days on this page are Bermuda's. */
export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Atlantic/Bermuda', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

type Money = { amount_cents: number; currency: string; usd_cents: number }
type LineRow = { id: string; group_key: string; name: string; source: string }
type BillRow = Money & { id: string; line_id: string; what: string | null; every: 'month' | 'year'; starts_on: string; ends_on: string | null }
type EntryRow = Money & { id: string; line_id: string; what: string | null; on_date: string; months: number; campaign: string | null }
type ActualRow = Money & { id: string; line_id: string; what: string | null; month: string }
type FileRow = { id: string; name: string; for_month: string | null; entry_id: string | null; bill_id: string | null; actual_id: string | null }

/** Everything on the Finance page: a few hundred small rows, added up in the browser (`lib/staff/finance.ts`). */
export async function readFinance(admin: SupabaseClient): Promise<FinanceData> {
  const all = <T,>(table: string, columns: string) =>
    fetchAllRows<T>((from, to) => admin.from(table).select(columns).order('id').range(from, to) as never, table)
  const [groups, lines, bills, entries, actuals, files, sales] = await Promise.all([
    admin.from('finance_groups').select('key, name, kind').order('sort').order('key'),
    admin.from('finance_lines').select('id, group_key, name, source').is('removed_at', null).order('sort').order('name').limit(1000),
    all<BillRow>('finance_bills', 'id, line_id, what, amount_cents, currency, usd_cents, every, starts_on, ends_on'),
    all<EntryRow>('finance_entries', 'id, line_id, what, amount_cents, currency, usd_cents, on_date, months, campaign'),
    all<ActualRow>('finance_actuals', 'id, line_id, what, amount_cents, currency, usd_cents, month'),
    fetchAllRows<FileRow>((from, to) => admin.from('finance_files').select('id, name, for_month, entry_id, bill_id, actual_id').is('removed_at', null).order('id').range(from, to), 'finance_files'),
    admin.rpc('staff_finance_sales'),
  ])
  for (const r of [groups, lines, sales]) if (r.error) throw new Error(`finance: ${r.error.message}`)

  const invoice = (f: FileRow): Invoice => ({ id: f.id, name: f.name, month: f.for_month })
  const one = (key: 'entry_id' | 'actual_id') => new Map(files.filter((f) => f[key]).map((f) => [f[key]!, invoice(f)]))
  const withEntry = one('entry_id')
  const withActual = one('actual_id')
  const withBill = new Map<string, Invoice[]>()
  for (const f of files) if (f.bill_id) withBill.set(f.bill_id, [...(withBill.get(f.bill_id) ?? []), invoice(f)])
  const base = (r: Money & { id: string; line_id: string; what: string | null }) => ({ id: r.id, line: r.line_id, what: r.what, amount: r.amount_cents, currency: r.currency, usd: r.usd_cents })
  const newest = <T,>(rows: T[], day: (r: T) => string) => [...rows].sort((a, b) => day(b).localeCompare(day(a)))

  return {
    today: today(),
    groups: (groups.data ?? []) as Array<{ key: string; name: string; kind: Kind }>,
    lines: ((lines.data ?? []) as LineRow[]).map((l) => ({ id: l.id, group: l.group_key, name: l.name, source: l.source })),
    bills: newest(bills.map((b) => ({ ...base(b), every: b.every, from: b.starts_on, until: b.ends_on, files: newest(withBill.get(b.id) ?? [], (f) => f.month ?? '') })), (b) => b.from),
    entries: newest(entries.map((e) => ({ ...base(e), on: e.on_date, months: e.months, campaign: e.campaign, file: withEntry.get(e.id) ?? null })), (e) => e.on),
    actuals: newest(actuals.map((a) => ({ ...base(a), month: a.month, file: withActual.get(a.id) ?? null })), (a) => a.month),
    sales: ((sales.data ?? []) as Array<{ source: string; month: string; cents: number; others: number }>).map((s) => ({ source: s.source, month: s.month, cents: Number(s.cents), others: Number(s.others) })),
  }
}

/** A link to an invoice that stops working after ten minutes. */
export async function invoiceLink(admin: SupabaseClient, id: string): Promise<{ url: string }> {
  const { data: file, error } = await admin.from('finance_files').select('path').eq('id', id).maybeSingle()
  if (error) throw new Error(`invoice: ${error.message}`)
  if (!file) throw new NotFound()
  const link = await admin.storage.from(BUCKET).createSignedUrl(file.path as string, LINK_SECONDS)
  if (link.error) throw new Error(`invoice link: ${link.error.message}`)
  return { url: link.data.signedUrl }
}
