// The Finance page's sums. Nothing here reads or writes: the server sends every line, bill and amount
// (`read/finance.ts`) and this adds them up, so changing the view is instant and the page, its totals
// and the download can't disagree.
//
// Money is whole US cents. A month is its first day, "2026-12-01". Dates are plain days, never times,
// so a phone in another country gets the same month.

export type Kind = 'sales' | 'off' | 'cost'
export type Money = { amount: number; currency: string; usd: number }
export type Invoice = { id: string; name: string; month: string | null }
export type FinanceGroup = { key: string; name: string; kind: Kind }
/** `source`: 'entries' takes what staff add. Anything else we work out ourselves. */
export type FinanceLine = { id: string; group: string; name: string; source: string }
/** A subscription. `until`: the day it stopped, which isn't paid. */
export type Bill = Money & { id: string; line: string; what: string | null; every: 'month' | 'year'; from: string; until: string | null; files: Invoice[] }
/** Paid once, for `months` months from that one. */
export type Entry = Money & { id: string; line: string; what: string | null; on: string; months: number; campaign: string | null; file: Invoice | null }
/** The real amount for a month on a line we work out. */
export type Actual = Money & { id: string; line: string; what: string | null; month: string; file: Invoice | null }
export type FinanceData = {
  today: string
  groups: FinanceGroup[]
  lines: FinanceLine[]
  bills: Bill[]
  entries: Entry[]
  actuals: Actual[]
  /** Live purchases, by line and month. `others`: sales in a currency we can't add up. */
  sales: Array<{ source: string; month: string; cents: number; others: number }>
}

export type View = 'm' | 'q' | 'y'
export type Range = 'all' | '12' | 'year'

export const CURRENCIES = ['USD', 'BMD', 'EUR', 'GBP', 'CAD', 'AUD', 'CHF', 'JPY']
/** Bermuda dollars are worth the same. */
export const isDollars = (currency: string) => currency === 'USD' || currency === 'BMD'
export const COVERS = [1, 2, 3, 6, 12]
export const FILE_MAX = 10 * 1024 * 1024
export const FILE_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

// ---------------------------------------------------------------- days and months
const two = (n: number) => String(n).padStart(2, '0')
const parts = (day: string) => day.split('-').map(Number) as [number, number, number]
export const monthOf = (day: string) => `${day.slice(0, 7)}-01`
const index = (day: string) => parts(day)[0] * 12 + parts(day)[1] - 1
const fromIndex = (i: number) => `${Math.floor(i / 12)}-${two((i % 12) + 1)}-01`
export const addMonths = (month: string, n: number) => fromIndex(index(month) + n)
/** The same day `n` months on; the last day where that month is shorter. */
function sameDay(day: string, n: number): string {
  const month = addMonths(day, n)
  const [y, m] = parts(month)
  return `${month.slice(0, 8)}${two(Math.min(parts(day)[2], new Date(Date.UTC(y, m, 0)).getUTCDate()))}`
}
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return false
  const [y, m, d] = parts(value)
  const at = new Date(Date.UTC(y, m - 1, d))
  return at.getUTCMonth() === m - 1 && at.getUTCDate() === d
}
const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthWords = (day: string) => `${NAMES[parts(day)[1] - 1]} ${parts(day)[0]}`
export const dayWords = (day: string) => `${parts(day)[2]} ${monthWords(day)}`

// ---------------------------------------------------------------- money
/** "$1,234.50" → 123450. Null when it isn't an amount of money. */
export function centsFrom(typed: unknown): number | null {
  const text = typeof typed === 'string' ? typed.replace(/[$\s]/g, '') : ''
  if (!/^(\d{1,6}|\d{1,3},\d{3})(\.\d{1,2})?$/.test(text)) return null
  return Math.round(Number(text.replace(',', '')) * 100)
}
const plain = (cents: number) => (Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const usd = (cents: number) => `${cents < 0 ? '−' : ''}$${plain(cents)}`
/** As it was billed: "$25.00", "20.00 EUR ($21.80)". */
export function billed(m: Money): string {
  if (isDollars(m.currency)) return `${m.currency === 'BMD' ? 'BD' : ''}$${plain(m.amount)}`
  return `${plain(m.amount)} ${m.currency} (${usd(m.usd)})`
}
/** For an amount's own field: "25.00". */
export const typedAmount = (cents: number) => (cents / 100).toFixed(2)

// ---------------------------------------------------------------- what each line came to
/** Share `cents` over `n` months so they add back up exactly. */
const share = (cents: number, n: number) => Array.from({ length: n }, (_, i) => Math.round((cents * (i + 1)) / n) - Math.round((cents * i) / n))

/** The days a subscription has been paid, up to today and before it stopped. */
export function paidDays(b: Pick<Bill, 'every' | 'from' | 'until'>, today: string): string[] {
  const days: string[] = []
  for (let n = 0; ; n += b.every === 'year' ? 12 : 1) {
    const day = sameDay(b.from, n)
    if (day > today || (b.until && day >= b.until)) return days
    days.push(day)
  }
}
export const isRunning = (b: Pick<Bill, 'until'>, today: string) => !b.until || b.until > today

/**
 * What one line came to in each month. `spread`: a yearly bill, or a payment for several months, counts
 * a share in each month it paid for. Otherwise all of it counts in the month it was paid.
 */
export function lineAmounts(d: FinanceData, line: FinanceLine, months: string[], spread: boolean): number[] {
  const got = new Map<string, number>()
  const add = (month: string, cents: number) => got.set(month, (got.get(month) ?? 0) + cents)
  const pay = (day: string, cents: number, over: number) => {
    if (day > d.today) return
    share(cents, spread ? over : 1).forEach((c, i) => add(addMonths(monthOf(day), i), c))
  }
  for (const s of d.sales) if (s.source === line.source) add(s.month, s.cents)
  for (const e of d.entries) if (e.line === line.id) pay(e.on, e.usd, e.months)
  for (const b of d.bills) if (b.line === line.id) for (const day of paidDays(b, d.today)) pay(day, b.usd, b.every === 'year' ? 12 : 1)
  // The real amount takes the place of ours
  for (const a of d.actuals) if (a.line === line.id) got.set(a.month, a.usd)
  return months.map((m) => got.get(m) ?? 0)
}

// ---------------------------------------------------------------- the page
const plus = (a: number[], b: number[], sign = 1) => a.map((x, i) => x + sign * b[i])
export const sum = (v: number[], at?: number[]) => (at ? at.reduce((t, i) => t + v[i], 0) : v.reduce((t, x) => t + x, 0))

export type LineSums = FinanceLine & { v: number[] }
export type GroupSums = FinanceGroup & { lines: LineSums[]; v: number[] }
export type Sums = {
  months: string[]
  groups: GroupSums[]
  sales: number[]
  off: number[]
  /** Sales, less what's taken off them. */
  keep: number[]
  costs: number[]
  afterRunning: number[]
  left: number[]
}

/** The first month with anything in it. */
export function firstMonth(d: FinanceData): string {
  const lines = new Set(d.lines.map((l) => l.id))
  const days = [
    ...d.sales.map((s) => s.month),
    ...[...d.bills.map((b) => ({ line: b.line, day: b.from })), ...d.entries.map((e) => ({ line: e.line, day: e.on })), ...d.actuals.map((a) => ({ line: a.line, day: a.month }))]
      .filter((x) => lines.has(x.line))
      .map((x) => x.day),
    d.today,
  ]
  return monthOf(days.reduce((a, b) => (b < a ? b : a)))
}

export function sums(d: FinanceData, range: Range, spread: boolean): Sums {
  const last = monthOf(d.today)
  const from = range === '12' ? addMonths(last, -11) : range === 'year' ? `${last.slice(0, 4)}-01-01` : firstMonth(d)
  const months = Array.from({ length: index(last) - index(from) + 1 }, (_, i) => addMonths(from, i))
  const none = months.map(() => 0)
  const groups = d.groups.map((g) => {
    const lines = d.lines.filter((l) => l.group === g.key).map((l) => ({ ...l, v: lineAmounts(d, l, months, spread) }))
    return { ...g, lines, v: lines.reduce((t, l) => plus(t, l.v), none) }
  })
  const total = (kind: Kind) => groups.filter((g) => g.kind === kind).reduce((t, g) => plus(t, g.v), none)
  const sales = total('sales')
  const off = total('off')
  const costs = total('cost')
  const keep = plus(sales, off, -1)
  return { months, groups, sales, off, keep, costs, afterRunning: plus(keep, groups.find((g) => g.key === 'running')?.v ?? none, -1), left: plus(keep, costs, -1) }
}

export type Bucket = { label: string; at: number[] }
/** Months put into quarters or years. */
export function buckets(months: string[], view: View): Bucket[] {
  const out: Bucket[] = []
  months.forEach((m, i) => {
    const [y, n] = parts(m)
    const label = view === 'm' ? monthWords(m) : view === 'q' ? `Q${Math.ceil(n / 3)} ${y}` : String(y)
    if (out.at(-1)?.label === label) out.at(-1)!.at.push(i)
    else out.push({ label, at: [i] })
  })
  return out
}

/** Sales in a currency we can't add up, in months nobody has given the real amount for. */
export const uncounted = (d: FinanceData) =>
  d.sales.reduce((t, s) => t + (d.actuals.some((a) => a.month === s.month && d.lines.some((l) => l.id === a.line && l.source === s.source)) ? 0 : s.others), 0)

/** What the subscriptions running now come to in a month. */
export const perMonth = (bills: Bill[], today: string) =>
  bills.filter((b) => isRunning(b, today)).reduce((t, b) => t + (b.every === 'year' ? Math.round(b.usd / 12) : b.usd), 0)

/** The page as a spreadsheet: every line, whatever is closed on screen. */
export function csv(s: Sums, view: View): string {
  const cols = buckets(s.months, view)
  // A name starting = + - or @ would run as a formula
  const cell = (t: string) => `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`
  const row = (group: string, name: string, v: number[]) => [cell(group), cell(name), ...cols.map((c) => (sum(v, c.at) / 100).toFixed(2)), (sum(v) / 100).toFixed(2)].join(',')
  const group = (g: GroupSums) => [...g.lines.map((l) => row(g.name, l.name, l.v)), row(g.name, 'Total', g.v)]
  const of = (kind: Kind) => s.groups.filter((g) => g.kind === kind).flatMap(group)
  return [
    ['Group', 'Line', ...cols.map((c) => c.label), 'Total'].map(cell).join(','),
    ...of('sales'), ...of('off'), row('', 'What we keep from sales', s.keep),
    ...of('cost'), row('', 'All costs', s.costs), row('', 'Left over', s.left),
  ].join('\r\n')
}
