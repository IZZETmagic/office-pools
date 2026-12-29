'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { buckets, csv, isRunning, monthWords, sum, sums, uncounted, usd, type FinanceData, type GroupSums, type Range, type Sums, type View } from '@/lib/staff/finance'
import { count } from '@/lib/staff/words'
import { cn } from '@/lib/utils/cn'
import { useIsSuper } from './Act'
import { useLoad } from './data'
import { FinancePops, type Pop } from './FinancePops'
import { Load, PageHead, Panel, Pills, Stat, Stats } from './parts'

export function Finance() {
  const boss = useIsSuper()
  const data = useLoad<FinanceData>(boss ? '/finance' : null)
  if (!boss) return <p className="py-10 text-center text-muted">Only a super admin can see this.</p>
  if (!data.data) return <><PageHead title="Finance" /><Load of={data}>{() => null}</Load></>
  return <Page d={data.data} />
}

function save(name: string, text: string) {
  // The mark at the front tells Excel it isn't plain English letters only
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function Page({ d }: { d: FinanceData }) {
  const [view, setView] = useState<View>('m')
  const [range, setRange] = useState<Range>('all')
  const [spread, setSpread] = useState(true)
  const [pops, setPops] = useState<Pop[]>([])
  const s = useMemo(() => sums(d, range, spread), [d, range, spread])
  const open = (p: Pop) => setPops([p])

  const sales = sum(s.sales)
  const left = sum(s.left)
  const share = (n: number) => (sales ? `${Math.round((n / sales) * 100)}% of sales`.replace('-', '−') : undefined)
  const others = uncounted(d)
  const running = d.bills.filter((b) => isRunning(b, d.today) && d.lines.some((l) => l.id === b.line)).length
  const first = monthWords(s.months[0])
  const last = monthWords(s.months.at(-1)!)
  const during = first === last ? first : `${first} to ${last}`

  return (
    <>
      <PageHead title="Finance" sub={`${during} · US dollars`}>
        <Button type="button" onClick={() => open({ k: 'cost' })}><Icon name="plus" size={18} />Add a cost</Button>
        <Button type="button" variant="gray" onClick={() => open({ k: 'subs' })}>Subscriptions{running > 0 && <Badge variant="gray">{running}</Badge>}</Button>
        <Button type="button" variant="gray" onClick={() => open({ k: 'add-line' })}>Add a line</Button>
        <Button type="button" variant="gray" onClick={() => save(`sportpool-finance-${d.today}.csv`, csv(s, view))}><Icon name="square.and.arrow.down" size={18} />Download</Button>
      </PageHead>
      {others > 0 && <Alert variant="warning" className="">{`${count(others, 'sale')} in another currency ${others === 1 ? 'isn’t' : 'aren’t'} counted. Add the month’s real amount.`}</Alert>}
      <Stats>
        <Stat label="Sales" value={usd(sales)} number />
        <Stat label="Taken off sales" value={usd(sum(s.off))} sub={share(sum(s.off))} number />
        <Stat label="All costs" value={usd(sum(s.costs))} number />
        <Stat label="Left over" value={<Signed cents={left} />} sub={share(left)} number />
      </Stats>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Pills<View> label="Show" options={[{ key: 'm', label: 'Months' }, { key: 'q', label: 'Quarters' }, { key: 'y', label: 'Years' }]} value={view} onPick={setView} />
        <Pills<Range> label="Dates" options={[{ key: 'all', label: 'Since the start' }, { key: '12', label: 'Last 12 months' }, { key: 'year', label: 'This year' }]} value={range} onPick={setRange} />
        <Pills label="Yearly and prepaid" options={[{ key: 'spread', label: 'Spread out' }, { key: 'paid', label: 'When paid' }]} value={spread ? 'spread' : 'paid'} onPick={(k) => setSpread(k === 'spread')} />
      </div>
      <ProfitAndLoss s={s} view={view} open={open} />
      <FinancePops d={d} pops={pops} setPops={setPops} />
    </>
  )
}

const Signed = ({ cents }: { cents: number }) => (
  cents === 0 ? <>{usd(0)}</> : <span className={cents > 0 ? 'text-green-text' : 'text-red-text'}>{cents > 0 && '+'}{usd(cents)}</span>
)

type Look = 'group' | 'line' | 'sum' | 'quiet'
const ROW: Record<Look, string> = { group: 'font-bold', line: '', sum: 'font-black', quiet: 'text-muted' }
/** The name stays put while the months scroll under it, so it needs a solid colour of its own. */
const BACK: Record<Look, string> = { group: 'bg-surface', line: 'bg-surface', sum: 'bg-mist', quiet: 'bg-surface' }

function ProfitAndLoss({ s, view, open }: { s: Sums; view: View; open: (p: Pop) => void }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const cols = buckets(s.months, view)
  // The line under the title already says the year when there's only one
  const oneYear = view === 'm' && s.months[0].slice(0, 4) === s.months.at(-1)!.slice(0, 4)
  const sales = sum(s.sales)
  const toggle = (key: string) => setClosed((was) => {
    const now = new Set(was)
    if (!now.delete(key)) now.add(key)
    return now
  })

  const row = (key: string, look: Look, name: ReactNode, v: number[], how: 'plain' | 'off' | 'signed' = 'plain') => {
    const money = (cents: number) => (cents === 0 ? <span className="text-muted">–</span> : how === 'signed' ? <Signed cents={cents} /> : usd(how === 'off' ? -cents : cents))
    return (
      <tr key={key} className={cn('border-t border-border-subtle', ROW[look], look === 'sum' && 'bg-mist')}>
        <th scope="row" className={cn('sticky left-0 z-[1] w-44 min-w-44 py-2.5 pr-3 pl-4 text-left font-[inherit] sm:w-64 sm:min-w-64 sm:pl-6', BACK[look])}>{name}</th>
        {cols.map((c) => <td key={c.label} className="px-2.5 py-2.5 text-right whitespace-nowrap tabular-nums">{money(sum(v, c.at))}</td>)}
        <td className={cn('px-2.5 py-2.5 text-right whitespace-nowrap tabular-nums last:pr-6', look === 'line' && 'font-bold')}>{money(sum(v))}</td>
        {sales > 0 && <td className="py-2.5 pr-6 pl-3 text-right whitespace-nowrap text-muted tabular-nums">{sum(v) ? `${((Math.abs(sum(v)) / sales) * 100).toFixed(1)}%` : ''}</td>}
      </tr>
    )
  }
  const button = 'rounded-chip text-left [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40'
  const add = (key: string, label: string, pop: Pop) => (
    <tr key={key} className="border-t border-border-subtle">
      <th scope="row" colSpan={cols.length + (sales > 0 ? 3 : 2)} className="py-1.5 pl-4 text-left sm:pl-6">
        <button type="button" onClick={() => open(pop)} className={cn(button, 'sticky left-4 inline-flex min-h-8 items-center gap-1.5 text-13 font-bold text-primary-text hover:underline sm:left-6')}><Icon name="plus" size={14} />{label}</button>
      </th>
    </tr>
  )
  const group = (g: GroupSums) => {
    const on = !closed.has(g.key)
    const how = g.kind === 'off' ? 'off' : 'plain'
    return [
      row(g.key, 'group', (
        <button type="button" aria-expanded={on} onClick={() => toggle(g.key)} className={cn(button, 'flex w-full items-center gap-1.5')}>
          <Icon name={on ? 'chevron.down' : 'chevron.right'} size={16} className="shrink-0 text-muted" />{g.name}
        </button>
      ), g.v, how),
      ...(on ? [
        ...g.lines.map((l) => row(l.id, 'line', <button type="button" onClick={() => open({ k: 'line', id: l.id })} className={cn(button, 'pl-[1.375rem] hover:underline')}>{l.name}</button>, l.v, how)),
        add(`${g.key}+`, 'Add a line', { k: 'add-line', group: g.key }),
      ] : []),
    ]
  }
  const of = (kind: GroupSums['kind']) => s.groups.filter((g) => g.kind === kind)
  const totals = cols.map((c) => sum(s.left, c.at))
  const all = s.groups.map((g) => g.key)

  return (
    <Panel title="Profit and loss" aside={<Button type="button" variant="ghost" size="sm" onClick={() => setClosed(new Set(closed.size ? [] : all))}>{closed.size ? 'Open all' : 'Close all'}</Button>}>
      <div className="overflow-x-auto pb-2" tabIndex={0} role="region" aria-label="Profit and loss">
        <table className="w-full border-collapse text-ink">
          <thead>
            <tr className="t-caption text-muted">
              <th scope="col" className="sticky left-0 z-[1] bg-surface pb-2.5 pl-4 text-left font-[inherit] sm:pl-6">Line</th>
              {cols.map((c) => <th key={c.label} scope="col" className="px-2.5 pb-2.5 text-right font-[inherit] whitespace-nowrap">{oneYear ? c.label.slice(0, 3) : c.label}</th>)}
              <th scope="col" className="px-2.5 pb-2.5 text-right font-[inherit] last:pr-6">Total</th>
              {sales > 0 && <th scope="col" className="pr-6 pb-2.5 pl-3 text-right font-[inherit] whitespace-nowrap">% of sales</th>}
            </tr>
          </thead>
          <tbody>
            {of('sales').flatMap(group)}
            {of('off').flatMap(group)}
            {row('keep', 'sum', 'What we keep from sales', s.keep)}
            {of('cost').flatMap((g) => [...group(g), ...(g.key === 'running' ? [row('after', 'sum', 'Left after running SportPool', s.afterRunning, 'signed')] : [])])}
            {add('group+', 'Add a group', { k: 'add-line', group: 'new' })}
            {row('costs', 'sum', 'All costs', s.costs)}
            {row('left', 'sum', 'Left over', s.left, 'signed')}
            <tr className="border-t border-border-subtle text-muted">
              <th scope="row" className="sticky left-0 z-[1] bg-surface py-2.5 pl-4 text-left font-[inherit] sm:pl-6">Running total</th>
              {cols.map((c, i) => <td key={c.label} className="px-2.5 py-2.5 text-right whitespace-nowrap tabular-nums"><Signed cents={sum(totals.slice(0, i + 1))} /></td>)}
              <td colSpan={sales > 0 ? 2 : 1} />
            </tr>
          </tbody>
        </table>
      </div>
    </Panel>
  )
}
