import { describe, expect, it } from 'vitest'
import { addMonths, billed, buckets, centsFrom, csv, firstMonth, isDay, lineAmounts, paidDays, perMonth, sum, sums, uncounted, type Bill, type Entry, type FinanceData } from '../finance'

const usd = (cents: number) => ({ amount: cents, currency: 'USD', usd: cents })
const bill = (more: Partial<Bill>): Bill => ({ id: 'b', line: 'host', what: null, every: 'month', from: '2026-01-10', until: null, files: [], ...usd(2000), ...more })
const entry = (more: Partial<Entry>): Entry => ({ id: 'e', line: 'data', what: null, on: '2026-09-20', months: 1, campaign: null, file: null, ...usd(1000), ...more })
const world = (more: Partial<FinanceData> = {}): FinanceData => ({
  today: '2026-12-29',
  groups: [{ key: 'sales', name: 'Sales', kind: 'sales' }, { key: 'off', name: 'Taken off', kind: 'off' }, { key: 'running', name: 'Running', kind: 'cost' }, { key: 'ads', name: 'Ads', kind: 'cost' }],
  lines: [
    { id: 'plus', group: 'sales', name: 'Pool Plus', source: 'plus' }, { id: 'fee', group: 'off', name: 'Fee', source: 'paddle_fee' },
    { id: 'host', group: 'running', name: 'Host', source: 'entries' }, { id: 'data', group: 'running', name: 'Data', source: 'entries' }, { id: 'flyers', group: 'ads', name: 'Flyers', source: 'entries' },
  ],
  bills: [], entries: [], actuals: [], sales: [], ...more,
})
const at = (d: FinanceData, id: string, months: string[], spread = true) => lineAmounts(d, d.lines.find((l) => l.id === id)!, months, spread)
const run = (from: string, n: number) => Array.from({ length: n }, (_, i) => addMonths(from, i))

describe('subscriptions', () => {
  it('a $120 yearly bill is $10 a month spread, or $120 once', () => {
    const d = world({ bills: [bill({ every: 'year', ...usd(12000), from: '2026-03-15' })] })
    const months = run('2026-02-01', 11)
    expect(at(d, 'host', months)).toEqual([0, ...Array(10).fill(1000)])
    expect(at(d, 'host', months, false)).toEqual([0, 12000, ...Array(9).fill(0)])
  })
  it('twelve shares add back up to the bill', () => {
    const d = world({ today: '2027-03-01', bills: [bill({ every: 'year', ...usd(9900 + 1), from: '2026-03-15' })] })
    expect(sum(at(d, 'host', run('2026-03-01', 12)))).toBe(9901)
  })
  it('a stopped one keeps its past, and the day it stopped isn’t paid', () => {
    const d = world({ bills: [bill({ from: '2026-05-09', until: '2026-08-09' })] })
    expect(at(d, 'host', run('2026-04-01', 6))).toEqual([0, 2000, 2000, 2000, 0, 0])
  })
  it('never counts ahead of today', () => {
    expect(paidDays({ every: 'month', from: '2026-10-30', until: null }, '2026-12-29')).toEqual(['2026-10-30', '2026-11-30'])
    expect(paidDays({ every: 'month', from: '2027-01-01', until: null }, '2026-12-29')).toEqual([])
  })
  it('one from the 31st is paid on the last day of a short month, then the 31st again', () => {
    expect(paidDays({ every: 'month', from: '2026-01-31', until: null }, '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
    expect(paidDays({ every: 'year', from: '2024-02-29', until: null }, '2026-12-29')).toEqual(['2024-02-29', '2025-02-28', '2026-02-28'])
  })
  it('what they come to now: yearly over twelve, stopped ones left out', () => {
    expect(perMonth([bill({}), bill({ every: 'year', ...usd(12000) }), bill({ until: '2026-12-29' })], '2026-12-29')).toBe(3000)
  })
})

describe('paid once', () => {
  it('three months bought at once are shared over the three, or counted when paid', () => {
    const d = world({ entries: [entry({ months: 3, ...usd(1000) })] })
    expect(at(d, 'data', run('2026-08-01', 5))).toEqual([0, 333, 334, 333, 0])
    expect(at(d, 'data', run('2026-08-01', 5), false)).toEqual([0, 1000, 0, 0, 0])
  })
  it('months still to come aren’t on the page yet', () => {
    const d = world({ entries: [entry({ on: '2026-12-20', months: 3, ...usd(3000) })] })
    expect(sums(d, 'all', true).costs).toEqual([1000])
  })
})

describe('lines we work out', () => {
  it('a real bill replaces ours for that month only, even when it’s nothing', () => {
    const sales = [{ source: 'plus', month: '2026-11-01', cents: 1900, others: 0 }, { source: 'plus', month: '2026-12-01', cents: 3800, others: 0 }]
    const real = { id: 'a', line: 'plus', what: null, month: '2026-12-01', file: null }
    const months = run('2026-11-01', 2)
    expect(at(world({ sales }), 'plus', months)).toEqual([1900, 3800])
    expect(at(world({ sales, actuals: [{ ...real, ...usd(3500) }] }), 'plus', months)).toEqual([1900, 3500])
    expect(at(world({ sales, actuals: [{ ...real, ...usd(0) }] }), 'plus', months)).toEqual([1900, 0])
  })
})

it('sales in another currency are counted up until the month has its real amount', () => {
  const sales = [{ source: 'plus', month: '2026-11-01', cents: 0, others: 2 }, { source: 'plus', month: '2026-12-01', cents: 0, others: 1 }]
  const real = { id: 'a', line: 'plus', what: null, month: '2026-11-01', file: null, ...usd(5000) }
  expect([uncounted(world({ sales })), uncounted(world({ sales, actuals: [real] }))]).toEqual([3, 1])
})

describe('the page', () => {
  const d = world({
    sales: [{ source: 'plus', month: '2026-11-01', cents: 10000, others: 0 }],
    actuals: [{ id: 'a', line: 'fee', what: null, month: '2026-11-01', file: null, ...usd(1000) }],
    bills: [bill({ from: '2026-11-02' })], entries: [entry({ line: 'flyers', on: '2026-12-01', ...usd(500) })],
  })
  it('adds up: sales, less what’s taken off, less costs', () => {
    const s = sums(d, 'all', true)
    expect(s).toMatchObject({ months: ['2026-11-01', '2026-12-01'], sales: [10000, 0], off: [1000, 0], keep: [9000, 0], costs: [2000, 2500], afterRunning: [7000, -2000], left: [7000, -2500] })
  })
  it('this year and the last twelve months', () => {
    expect(sums({ ...d, today: '2027-02-03' }, 'year', true).months).toEqual(['2027-01-01', '2027-02-01'])
    expect(sums(d, '12', true).months).toHaveLength(12)
  })
  it('starts at the first amount on a line that’s still there', () => {
    expect(firstMonth(world())).toBe('2026-12-01')
    expect(firstMonth(world({ bills: [bill({ line: 'removed', from: '2020-01-01' }), bill({ from: '2026-05-02' })] }))).toBe('2026-05-01')
  })
  it('quarters and years', () => {
    expect(buckets(run('2026-11-01', 4), 'q')).toEqual([{ label: 'Q4 2026', at: [0, 1] }, { label: 'Q1 2027', at: [2, 3] }])
    expect(buckets(run('2026-11-01', 4), 'y')).toEqual([{ label: '2026', at: [0, 1] }, { label: '2027', at: [2, 3] }])
  })
  it('downloads as numbers, and a name can’t run as a formula', () => {
    const s = sums({ ...d, lines: d.lines.map((l) => (l.id === 'flyers' ? { ...l, name: '=SUM("a")' } : l)) }, 'all', true)
    const rows = csv(s, 'm').split('\r\n')
    expect(rows[0]).toBe('"Group","Line","Nov 2026","Dec 2026","Total"')
    expect(rows).toContain(`"Ads","'=SUM(""a"")",0.00,5.00,5.00`)
    expect(rows.at(-1)).toBe('"","Left over",70.00,-25.00,45.00')
  })
})

describe('typing', () => {
  it('amounts', () => {
    expect(['25', '$1,234.50', ' 0.5 ', '19.99', '0'].map(centsFrom)).toEqual([2500, 123450, 50, 1999, 0])
    expect(['', '-5', '1.234', '1e3', '12,34', '1234567', 'abc', null, 25].map(centsFrom)).toEqual(Array(9).fill(null))
  })
  it('days', () => {
    expect(['2026-02-28', '2026-02-29', '2026-13-01', '1999-01-01', '', null].map(isDay)).toEqual([true, false, false, false, false, false])
  })
  it('another currency says what it came to', () => {
    expect([billed(usd(2500)), billed({ amount: 2500, currency: 'BMD', usd: 2500 }), billed({ amount: 2000, currency: 'EUR', usd: 2180 })]).toEqual(['$25.00', 'BD$25.00', '20.00 EUR ($21.80)'])
  })
})
