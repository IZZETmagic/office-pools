'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { FormField } from '@/components/ui/FormField'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import {
  addMonths, billed, centsFrom, COVERS, CURRENCIES, dayWords, FILE_MAX, FILE_TYPES, isDollars, isRunning, monthOf, monthWords, perMonth, typedAmount, usd,
  type Actual, type Bill, type Entry, type FinanceData, type FinanceLine, type Invoice, type Money,
} from '@/lib/staff/finance'
import { count } from '@/lib/staff/words'
import { Ask } from './Act'
import { Refused, useStaff } from './data'

type CostKind = 'once' | 'sub' | 'paper' | 'real'
type Gone = 'entry' | 'bill' | 'actual' | 'invoice' | 'line'
export type Pop =
  | { k: 'cost'; kind?: CostKind; line?: string; bill?: string }
  | { k: 'add-line'; group?: string }
  | { k: 'subs' }
  | { k: 'line' | 'edit-line' | 'bill' | 'edit-bill' | 'entry' | 'actual'; id: string }
  | { k: 'delete'; what: Gone; id: string; name: string }

type Go = { d: FinanceData; push: (p: Pop) => void; close: () => void; /** After deleting: nothing about it stays open. */ gone: (id: string) => void }

/** One pop-up at a time. Closing one goes back to the one it was opened from. */
export function FinancePops({ d, pops, setPops }: { d: FinanceData; pops: Pop[]; setPops: (f: (was: Pop[]) => Pop[]) => void }) {
  const top = pops.at(-1)
  if (!top) return null
  const go: Go = {
    d,
    push: (p) => setPops((was) => [...was, p]),
    close: () => setPops((was) => was.slice(0, -1)),
    gone: (id) => setPops((was) => was.filter((p) => !('id' in p) || p.id !== id)),
  }
  const key = `${pops.length}${top.k}${'id' in top ? top.id : ''}`
  const line = 'id' in top ? d.lines.find((l) => l.id === top.id) : undefined
  const bill = 'id' in top ? d.bills.find((b) => b.id === top.id) : undefined
  switch (top.k) {
    case 'cost': return <CostForm key={key} go={go} preset={top} />
    case 'add-line': return <AddLine key={key} go={go} group={top.group} />
    case 'subs': return <Subscriptions key={key} go={go} />
    case 'line': return line ? <LineView key={key} go={go} line={line} /> : null
    case 'edit-line': return line ? <EditLine key={key} go={go} line={line} /> : null
    case 'bill': return bill ? <BillView key={key} go={go} bill={bill} /> : null
    case 'edit-bill': return bill ? <EditBill key={key} go={go} bill={bill} /> : null
    case 'entry': { const e = d.entries.find((x) => x.id === top.id); return e ? <EditEntry key={key} go={go} entry={e} /> : null }
    case 'actual': { const a = d.actuals.find((x) => x.id === top.id); return a ? <EditActual key={key} go={go} actual={a} /> : null }
    case 'delete': return <Delete key={key} go={go} pop={top} />
  }
}

const lineName = (d: FinanceData, id: string) => d.lines.find((l) => l.id === id)?.name ?? ''
const everyWords = (b: Bill) => `${billed(b)} every ${b.every}`
const sinceWords = (b: Bill, today: string) => (b.until ? `${dayWords(b.from)} to ${dayWords(b.until)}` : `${b.from > today ? 'Starts' : 'Since'} ${dayWords(b.from)}`)
const coversWords = (n: number) => (n > 1 ? `Covers ${n} months` : null)

// ---------------------------------------------------------------- looking
function Sheet({ title, sub, foot, onClose, children }: { title: string; sub?: string; foot?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <Modal isOpen onClose={onClose} title={title} size="md">
      <div className="flex flex-col gap-5 overflow-y-auto px-4 py-5 sm:px-6">
        {sub && <p className="text-sm text-muted">{sub}</p>}
        {children}
        <div className="flex justify-end gap-2">
          {foot}
          <Button type="button" onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  )
}
function Section({ title, onAdd, empty, children }: { title: string; onAdd?: () => void; empty: boolean; children: ReactNode }) {
  return (
    <section>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h3 className="t-caption text-muted">{title}</h3>
        {onAdd && <Button type="button" variant="gray" size="sm" onClick={onAdd} aria-label={`Add to ${title.toLowerCase()}`}><Icon name="plus" size={14} />Add</Button>}
      </div>
      {empty ? <p className="py-2 text-muted">None</p> : <ul className="divide-y divide-border-subtle">{children}</ul>}
    </section>
  )
}
const Item = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => (
  <li className="flex items-center gap-3 py-2.5">
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="font-bold text-ink [overflow-wrap:anywhere]">{title}</span>
      {sub && <span className="text-13 text-muted [overflow-wrap:anywhere]">{sub}</span>}
    </span>
    <span className="flex shrink-0 gap-2">{children}</span>
  </li>
)
const Small = ({ onClick, children, label }: { onClick: () => void; children: string; label: string }) => (
  <Button type="button" variant="gray" size="sm" onClick={onClick} aria-label={`${children}: ${label}`}>{children}</Button>
)

/** Opens in a new tab. The tab is opened on the click itself, or the browser would block it. */
function OpenInvoice({ file, label = 'Invoice' }: { file: Invoice; label?: string }) {
  const { api, onSignedOut } = useStaff()
  const { showToast } = useToast()
  async function open() {
    const tab = window.open('', '_blank')
    try {
      const { url } = await api.load<{ url: string }>(`/finance/file/${file.id}`)
      if (!tab) throw new Error('blocked')
      tab.opener = null
      tab.location.href = url
    } catch (e) {
      tab?.close()
      if (e instanceof Refused && ['signed_out', 'needs_code', 'not_staff'].includes(e.reason)) return onSignedOut()
      showToast('The invoice didn’t open', 'error')
    }
  }
  return <Small onClick={open} label={file.name}>{label}</Small>
}

function Subscriptions({ go }: { go: Go }) {
  const { d } = go
  const bills = d.bills.filter((b) => d.lines.some((l) => l.id === b.line))
  const now = bills.filter((b) => isRunning(b, d.today))
  const stopped = bills.filter((b) => !isRunning(b, d.today))
  const row = (b: Bill) => (
    <Item key={b.id} title={lineName(d, b.line)} sub={[everyWords(b), sinceWords(b, d.today), b.files.length ? count(b.files.length, 'invoice') : null].filter(Boolean).join(' · ')}>
      <Small onClick={() => go.push({ k: 'bill', id: b.id })} label={lineName(d, b.line)}>Open</Small>
    </Item>
  )
  return (
    <Sheet title="Subscriptions" sub={now.length ? `About ${usd(perMonth(now, d.today))} a month` : undefined} onClose={go.close}>
      <Section title="Paying now" onAdd={() => go.push({ k: 'cost', kind: 'sub' })} empty={!now.length}>{now.map(row)}</Section>
      {stopped.length > 0 && <Section title="Stopped" empty={false}>{stopped.map(row)}</Section>}
    </Sheet>
  )
}

function BillView({ go, bill }: { go: Go; bill: Bill }) {
  return (
    <Sheet
      title={lineName(go.d, bill.line)}
      sub={[everyWords(bill), sinceWords(bill, go.d.today), bill.what].filter(Boolean).join(' · ')}
      onClose={go.close}
      foot={<Button type="button" variant="gray" onClick={() => go.push({ k: 'edit-bill', id: bill.id })}>Change</Button>}
    >
      <Section title="Invoices" onAdd={() => go.push({ k: 'cost', kind: 'paper', bill: bill.id })} empty={!bill.files.length}>
        {bill.files.map((f) => (
          <Item key={f.id} title={f.month ? monthWords(f.month) : 'Invoice'} sub={f.name}>
            <OpenInvoice file={f} label="View" />
            <Small onClick={() => go.push({ k: 'delete', what: 'invoice', id: f.id, name: f.name })} label={f.name}>Remove</Small>
          </Item>
        ))}
      </Section>
    </Sheet>
  )
}

function LineView({ go, line }: { go: Go; line: FinanceLine }) {
  const { d } = go
  const bills = d.bills.filter((b) => b.line === line.id)
  const entries = d.entries.filter((e) => e.line === line.id)
  const actuals = d.actuals.filter((a) => a.line === line.id)
  return (
    <Sheet title={line.name} sub={d.groups.find((g) => g.key === line.group)?.name} onClose={go.close} foot={<Button type="button" variant="gray" onClick={() => go.push({ k: 'edit-line', id: line.id })}>Change the line</Button>}>
      {line.source === 'entries' ? (
        <>
          <Section title="Subscriptions" onAdd={() => go.push({ k: 'cost', kind: 'sub', line: line.id })} empty={!bills.length}>
            {bills.map((b) => (
              <Item key={b.id} title={everyWords(b)} sub={[sinceWords(b, d.today), b.what].filter(Boolean).join(' · ')}>
                <Small onClick={() => go.push({ k: 'bill', id: b.id })} label={everyWords(b)}>Open</Small>
              </Item>
            ))}
          </Section>
          <Section title="Paid once" onAdd={() => go.push({ k: 'cost', kind: 'once', line: line.id })} empty={!entries.length}>
            {entries.map((e) => (
              <Item key={e.id} title={billed(e)} sub={[dayWords(e.on), coversWords(e.months), e.what, e.campaign].filter(Boolean).join(' · ')}>
                {e.file && <OpenInvoice file={e.file} />}
                <Small onClick={() => go.push({ k: 'entry', id: e.id })} label={`${billed(e)}, ${dayWords(e.on)}`}>Change</Small>
              </Item>
            ))}
          </Section>
        </>
      ) : (
        <Section title="Real amounts" onAdd={() => go.push({ k: 'cost', kind: 'real', line: line.id })} empty={!actuals.length}>
          {actuals.map((a) => (
            <Item key={a.id} title={`${monthWords(a.month)} · ${billed(a)}`} sub={a.what ?? undefined}>
              {a.file && <OpenInvoice file={a.file} label="Bill" />}
              <Small onClick={() => go.push({ k: 'actual', id: a.id })} label={monthWords(a.month)}>Change</Small>
            </Item>
          ))}
        </Section>
      )}
    </Sheet>
  )
}

// ---------------------------------------------------------------- typing
type Typed = Record<'line' | 'lineName' | 'group' | 'groupName' | 'kind' | 'amount' | 'currency' | 'usd' | 'on' | 'months' | 'every' | 'from' | 'until' | 'month' | 'bill' | 'what' | 'campaign', string>
const blank = (d: FinanceData): Typed => ({
  line: '', lineName: '', group: 'running', groupName: '', kind: 'cost', amount: '', currency: 'USD', usd: '', on: d.today, months: '1', every: 'month', from: d.today, until: '',
  month: monthOf(d.today), bill: '', what: '', campaign: '',
})
const typedMoney = (m: Money) => ({ amount: typedAmount(m.amount), currency: m.currency, usd: isDollars(m.currency) ? '' : typedAmount(m.usd) })
type F = { d: FinanceData; t: Typed; set: (more: Partial<Typed>) => void }
function useTyped(d: FinanceData, start: Partial<Typed> = {}): F {
  const [t, setT] = useState<Typed>(() => ({ ...blank(d), ...start }))
  return { d, t, set: (more) => setT((was) => ({ ...was, ...more })) }
}

const positive = (typed: string, zero = false) => { const n = centsFrom(typed); return n !== null && (n > 0 || zero) }
const moneyReady = (t: Typed, zero = false) => positive(t.amount, zero) && (isDollars(t.currency) || positive(t.usd, zero))
const groupReady = (t: Typed) => t.group !== 'new' || !!t.groupName.trim()
const lineReady = (t: Typed) => (t.line === 'new' ? !!t.lineName.trim() && groupReady(t) : !!t.line)

const Two = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">{children}</div>
const Day = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <FormField label={label}><DatePicker value={value} onChange={onChange} ariaLabel={label} /></FormField>
)
const wrong = (typed: string) => (typed.trim() && centsFrom(typed) === null ? 'Not an amount' : undefined)
function MoneyFields({ t, set }: F) {
  return (
    <>
      <Two>
        <FormField label="Amount" error={wrong(t.amount)}><Input value={t.amount} inputMode="decimal" placeholder="25.00" autoComplete="off" onChange={(e) => set({ amount: e.target.value })} /></FormField>
        <FormField label="Currency"><Select fullWidth value={t.currency} onChange={(e) => set({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></FormField>
      </Two>
      {!isDollars(t.currency) && <FormField label="In US dollars" error={wrong(t.usd)}><Input value={t.usd} inputMode="decimal" placeholder="25.00" autoComplete="off" onChange={(e) => set({ usd: e.target.value })} /></FormField>}
    </>
  )
}
const What = ({ t, set }: F) => <FormField label="What for (optional)"><Input value={t.what} maxLength={160} autoComplete="off" onChange={(e) => set({ what: e.target.value })} /></FormField>
function GroupFields({ d, t, set, fresh = true }: F & { fresh?: boolean }) {
  return (
    <>
      <FormField label="Group">
        <Select fullWidth value={t.group} onChange={(e) => set({ group: e.target.value })}>
          {d.groups.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
          {fresh && <option value="new">A new group…</option>}
        </Select>
      </FormField>
      {fresh && t.group === 'new' && (
        <Two>
          <FormField label="New group"><Input value={t.groupName} maxLength={60} autoComplete="off" onChange={(e) => set({ groupName: e.target.value })} /></FormField>
          <FormField label="It is"><Select fullWidth value={t.kind} onChange={(e) => set({ kind: e.target.value })}><option value="cost">A cost</option><option value="sales">Money in</option><option value="off">Taken off sales</option></Select></FormField>
        </Two>
      )}
    </>
  )
}
function LineFields(f: F) {
  const { d, t, set } = f
  return (
    <>
      <FormField label="Line">
        <Select fullWidth value={t.line} onChange={(e) => set({ line: e.target.value })}>
          <option value="">Choose…</option>
          {d.groups.map((g) => {
            const own = d.lines.filter((l) => l.group === g.key && l.source === 'entries')
            return own.length > 0 && <optgroup key={g.key} label={g.name}>{own.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>
          })}
          <option value="new">A new line…</option>
        </Select>
      </FormField>
      {t.line === 'new' && <><LineNameField {...f} label="New line" /><GroupFields {...f} /></>}
    </>
  )
}
const LineNameField = ({ t, set, label }: F & { label: string }) => <FormField label={label}><Input value={t.lineName} maxLength={80} autoComplete="off" onChange={(e) => set({ lineName: e.target.value })} /></FormField>
const EntryFields = (f: F) => (
  <Two>
    <Day label="Day paid" value={f.t.on} onChange={(on) => f.set({ on })} />
    <FormField label="Covers"><Select fullWidth value={f.t.months} onChange={(e) => f.set({ months: e.target.value })}>{COVERS.map((n) => <option key={n} value={n}>{count(n, 'month')}</option>)}</Select></FormField>
  </Two>
)
const Campaign = ({ t, set }: F) => <FormField label="Campaign (optional)"><Input value={t.campaign} maxLength={80} autoComplete="off" onChange={(e) => set({ campaign: e.target.value })} /></FormField>
const Every = ({ t, set }: F) => <FormField label="Paid"><Select fullWidth value={t.every} onChange={(e) => set({ every: e.target.value })}><option value="month">Every month</option><option value="year">Every year</option></Select></FormField>
function MonthField({ d, t, set, from }: F & { from?: string }) {
  const months: string[] = []
  // From when it started, newest first; two years where there's no start
  const first = monthOf(from ?? addMonths(d.today, -23))
  for (let m = monthOf(d.today); m >= first; m = addMonths(m, -1)) months.push(m)
  return <FormField label="Month"><Select fullWidth value={t.month} onChange={(e) => set({ month: e.target.value })}>{months.map((m) => <option key={m} value={m}>{monthWords(m)}</option>)}</Select></FormField>
}

type Picked = { state: 'none' } | { state: 'busy'; name: string } | { state: 'there'; id: string; name: string } | { state: 'failed'; said: string }
/** Uploaded as soon as it's chosen, kept when the form is saved. */
function usePicked() {
  const { api, onSignedOut } = useStaff()
  const [file, setFile] = useState<Picked>({ state: 'none' })
  const turn = useRef(0)
  async function pick(chosen: File) {
    const mine = ++turn.current
    const say = (f: Picked) => mine === turn.current && setFile(f)
    if (!Object.hasOwn(FILE_TYPES, chosen.type)) return say({ state: 'failed', said: 'Choose a PDF or a photo.' })
    if (chosen.size > FILE_MAX) return say({ state: 'failed', said: 'Choose a file under 10 MB.' })
    say({ state: 'busy', name: chosen.name })
    try {
      const { id } = await api.upload(chosen)
      say({ state: 'there', id, name: chosen.name })
    } catch (e) {
      if (e instanceof Refused && ['signed_out', 'needs_code', 'not_staff'].includes(e.reason)) return onSignedOut()
      say({ state: 'failed', said: (e instanceof Refused && e.words) || 'That didn’t upload. Try again.' })
    }
  }
  const drop = () => { turn.current++; setFile({ state: 'none' }) }
  return { file, pick, drop, body: file.state === 'there' ? { file: file.id } : {}, waiting: file.state === 'busy' }
}
function InvoiceField({ picked, label }: { picked: ReturnType<typeof usePicked>; label: string }) {
  const { file, pick, drop } = picked
  const id = useId()
  const [over, setOver] = useState(false)
  const has = file.state === 'busy' || file.state === 'there'
  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void pick(f) }}
        className={`flex items-center gap-2 rounded-control border border-dashed pr-2 focus-within:ring-2 focus-within:ring-primary-600/40 ${over ? 'border-primary-600 bg-primary-600/10' : 'border-border-default'}`}
      >
        <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-3">
          <Icon name={has ? 'doc.text' : 'paperclip'} size={20} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold text-ink">{has ? file.name : label}</span>
            <span role="status" className="block text-13 text-muted">{file.state === 'busy' ? 'Uploading…' : file.state === 'there' ? 'Uploaded' : 'PDF or photo, up to 10 MB'}</span>
          </span>
        </label>
        <input id={id} type="file" accept={Object.keys(FILE_TYPES).join(',')} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f) }} />
        {has && <Button type="button" variant="ghost" size="sm" onClick={drop} aria-label={`Take off ${file.name}`}><Icon name="xmark" size={16} /></Button>}
      </div>
      {file.state === 'failed' && <p role="alert" className="t-detail mt-1.5 text-red-text">{file.said}</p>}
    </div>
  )
}

const KINDS: Array<{ key: CostKind; label: string }> = [
  { key: 'once', label: 'Paid once' }, { key: 'sub', label: 'A subscription' }, { key: 'paper', label: 'An invoice for a subscription already here' }, { key: 'real', label: 'The real amount for a line we work out' },
]
const TITLES: Record<CostKind, string> = { once: 'Add a cost', sub: 'Add a subscription', paper: 'Add an invoice', real: 'Add a real amount' }
const PATHS: Record<CostKind, string> = { once: 'entry', sub: 'bill', paper: 'invoice', real: 'actual' }

/** What the server is sent: only what that kind of cost has. */
function bodyOf(kind: CostKind, t: Typed): Record<string, unknown> {
  const money = { amount: t.amount, currency: t.currency, usd: t.usd }
  const line = { line: t.line, ...(t.line === 'new' && { lineName: t.lineName, group: t.group, groupName: t.groupName, kind: t.kind }) }
  if (kind === 'once') return { ...line, ...money, on: t.on, months: Number(t.months), what: t.what, campaign: t.campaign }
  if (kind === 'sub') return { ...line, ...money, every: t.every, from: t.from, until: t.until, what: t.what }
  if (kind === 'paper') return { bill: t.bill, month: t.month }
  return { line: t.line, ...money, month: t.month, what: t.what }
}

function CostForm({ go, preset }: { go: Go; preset: Extract<Pop, { k: 'cost' }> }) {
  const { d } = go
  const [kind, setKind] = useState<CostKind>(preset.kind ?? 'once')
  const f = useTyped(d, { line: preset.line ?? '', bill: preset.bill ?? '' })
  const { t, set } = f
  const picked = usePicked()
  const bill = d.bills.find((b) => b.id === t.bill)
  const ready = !picked.waiting && (kind === 'paper' ? !!bill && picked.file.state === 'there' : kind === 'real' ? !!t.line && moneyReady(t, true) : lineReady(t) && moneyReady(t))
  const choose = (k: CostKind) => {
    setKind(k)
    // A line of one sort isn't on the other's list
    if ((k === 'real') !== (kind === 'real')) set({ line: '' })
  }
  return (
    <Ask title={TITLES[kind]} button={kind === 'once' ? 'Add the cost' : 'Add'} path={`/finance/do/${PATHS[kind]}`} body={{ ...bodyOf(kind, t), ...picked.body }} ready={ready} why={null} onClose={go.close}>
      <InvoiceField picked={picked} label={kind === 'paper' ? 'Add the invoice' : 'Add the invoice (optional)'} />
      {!preset.kind && (
        <fieldset className="flex flex-col gap-2">
          <legend className="t-caption mb-2 text-muted">What is it</legend>
          {KINDS.map((k) => (
            <label key={k.key} className="flex cursor-pointer items-center gap-3 rounded-control bg-mist px-4 py-2.5 font-bold text-ink focus-within:ring-2 focus-within:ring-primary-600/40">
              <input type="radio" name="kind" checked={k.key === kind} onChange={() => choose(k.key)} className="size-4.5 shrink-0 accent-primary-600" />{k.label}
            </label>
          ))}
        </fieldset>
      )}
      {(kind === 'once' || kind === 'sub') && !preset.line && <LineFields {...f} />}
      {kind === 'real' && !preset.line && (
        <FormField label="Line">
          <Select fullWidth value={t.line} onChange={(e) => set({ line: e.target.value })}>
            <option value="">Choose…</option>
            {d.lines.filter((l) => l.source !== 'entries').map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </FormField>
      )}
      {preset.line && <p className="font-bold text-ink">{lineName(d, preset.line)}</p>}
      {kind === 'paper' && (preset.bill ? <p className="font-bold text-ink">{bill && lineName(d, bill.line)}</p> : (
        <FormField label="Subscription">
          <Select fullWidth value={t.bill} onChange={(e) => set({ bill: e.target.value })}>
            <option value="">Choose…</option>
            {d.bills.filter((b) => lineName(d, b.line)).map((b) => <option key={b.id} value={b.id}>{`${lineName(d, b.line)} (${everyWords(b)})`}</option>)}
          </Select>
        </FormField>
      ))}
      {kind !== 'paper' && <MoneyFields {...f} />}
      {kind === 'once' && <EntryFields {...f} />}
      {kind === 'sub' && <Two><Every {...f} /><Day label="Started" value={t.from} onChange={(from) => set({ from })} /></Two>}
      {(kind === 'paper' || kind === 'real') && <MonthField {...f} from={bill && kind === 'paper' && bill.from <= d.today ? bill.from : undefined} />}
      {kind !== 'paper' && <What {...f} />}
      {kind === 'once' && <Campaign {...f} />}
    </Ask>
  )
}

const DeleteButton = ({ children, onClick }: { children: string; onClick: () => void }) => (
  <Button type="button" variant="ghost" size="sm" className="self-start text-red-text" onClick={onClick}><Icon name="trash" size={16} />{children}</Button>
)

function EditEntry({ go, entry: e }: { go: Go; entry: Entry }) {
  const f = useTyped(go.d, { ...typedMoney(e), line: e.line, on: e.on, months: String(e.months), what: e.what ?? '', campaign: e.campaign ?? '' })
  const picked = usePicked()
  return (
    <Ask title="Change the amount" sub={lineName(go.d, e.line)} button="Save" path="/finance/do/entry" body={{ ...bodyOf('once', f.t), id: e.id, ...picked.body }} ready={!picked.waiting && moneyReady(f.t)} why={null} onClose={go.close}>
      <InvoiceField picked={picked} label={e.file ? 'Replace the invoice (optional)' : 'Add the invoice (optional)'} />
      <MoneyFields {...f} /><EntryFields {...f} /><What {...f} /><Campaign {...f} />
      <DeleteButton onClick={() => go.push({ k: 'delete', what: 'entry', id: e.id, name: `${lineName(go.d, e.line)}, ${billed(e)} on ${dayWords(e.on)}` })}>Delete</DeleteButton>
    </Ask>
  )
}
function EditBill({ go, bill: b }: { go: Go; bill: Bill }) {
  const f = useTyped(go.d, { ...typedMoney(b), line: b.line, every: b.every, from: b.from, until: b.until ?? '', what: b.what ?? '' })
  const { t, set } = f
  return (
    <Ask title="Change the subscription" sub={lineName(go.d, b.line)} warning={t.until && t.until <= t.from ? 'It has to stop after it started.' : undefined} button="Save" path="/finance/do/bill" body={{ ...bodyOf('sub', t), id: b.id }} ready={moneyReady(t)} why={null} onClose={go.close}>
      <MoneyFields {...f} />
      <Every {...f} />
      <Two>
        <Day label="Started" value={t.from} onChange={(from) => set({ from })} />
        <div>
          <Day label="Stopped (optional)" value={t.until} onChange={(until) => set({ until })} />
          {t.until && <Button type="button" variant="ghost" size="xs" className="mt-1" onClick={() => set({ until: '' })}>Still paying</Button>}
        </div>
      </Two>
      <What {...f} />
      <DeleteButton onClick={() => go.push({ k: 'delete', what: 'bill', id: b.id, name: `${lineName(go.d, b.line)}, ${everyWords(b)}` })}>Delete</DeleteButton>
    </Ask>
  )
}
function EditActual({ go, actual: a }: { go: Go; actual: Actual }) {
  const f = useTyped(go.d, { ...typedMoney(a), line: a.line, month: a.month, what: a.what ?? '' })
  const picked = usePicked()
  return (
    <Ask title="Change the real amount" sub={lineName(go.d, a.line)} button="Save" path="/finance/do/actual" body={{ ...bodyOf('real', f.t), id: a.id, ...picked.body }} ready={!picked.waiting && moneyReady(f.t, true)} why={null} onClose={go.close}>
      <InvoiceField picked={picked} label={a.file ? 'Replace the bill (optional)' : 'Add the bill (optional)'} />
      <MoneyFields {...f} />
      <MonthField {...f} from={a.month < addMonths(monthOf(go.d.today), -23) ? a.month : undefined} />
      <What {...f} />
      <DeleteButton onClick={() => go.push({ k: 'delete', what: 'actual', id: a.id, name: `${lineName(go.d, a.line)}, ${monthWords(a.month)}` })}>Delete</DeleteButton>
    </Ask>
  )
}

function AddLine({ go, group }: { go: Go; group?: string }) {
  const f = useTyped(go.d, { group: group ?? 'running' })
  const { t, set } = f
  const paid = !!t.amount.trim()
  return (
    <Ask
      title={group === 'new' ? 'Add a group' : 'Add a line'}
      button="Add"
      path="/finance/do/add-line"
      body={{ lineName: t.lineName, group: t.group, groupName: t.groupName, kind: t.kind, ...(paid && { amount: t.amount, currency: t.currency, usd: t.usd, every: t.every, from: t.from }) }}
      ready={!!t.lineName.trim() && groupReady(t) && (!paid || moneyReady(t))}
      why={null}
      onClose={go.close}
    >
      <GroupFields {...f} />
      <LineNameField {...f} label={t.group === 'new' ? 'Its first line' : 'Name'} />
      <fieldset className="flex flex-col gap-4 border-t border-border-subtle pt-4">
        <legend className="sr-only">Its subscription (optional)</legend>
        <p className="font-bold text-ink">Its subscription (optional)</p>
        <MoneyFields {...f} />
        <Two><Every {...f} /><Day label="Started" value={t.from} onChange={(from) => set({ from })} /></Two>
      </fieldset>
    </Ask>
  )
}
function EditLine({ go, line }: { go: Go; line: FinanceLine }) {
  const f = useTyped(go.d, { lineName: line.name, group: line.group })
  const ours = line.source !== 'entries'
  return (
    <Ask title="Change the line" sub={line.name} button="Save" path="/finance/do/line" body={{ id: line.id, lineName: f.t.lineName, group: f.t.group }} ready={!!f.t.lineName.trim() && (f.t.lineName.trim() !== line.name || f.t.group !== line.group)} why={null} onClose={go.close}>
      <LineNameField {...f} label="Name" />
      {!ours && <GroupFields {...f} fresh={false} />}
      {!ours && <DeleteButton onClick={() => go.push({ k: 'delete', what: 'line', id: line.id, name: line.name })}>Remove the line</DeleteButton>}
    </Ask>
  )
}

const DELETE: Record<Gone, { title: string; button: string; path: string; note?: string }> = {
  entry: { title: 'Delete this amount?', button: 'Delete', path: 'delete-entry' },
  bill: { title: 'Delete this subscription?', button: 'Delete', path: 'delete-bill', note: 'Every month it was paid goes too. If you’ve stopped paying it, add the day it stopped instead.' },
  actual: { title: 'Delete this real amount?', button: 'Delete', path: 'delete-actual', note: 'The month goes back to the amount we work out.' },
  invoice: { title: 'Remove this invoice?', button: 'Remove', path: 'remove-invoice', note: 'The cost stays.' },
  line: { title: 'Remove this line?', button: 'Remove', path: 'remove-line', note: 'Its amounts leave every month and total.' },
}
function Delete({ go, pop }: { go: Go; pop: Extract<Pop, { k: 'delete' }> }) {
  const a = DELETE[pop.what]
  return (
    <Ask title={a.title} sub={pop.name} button={a.button} danger path={`/finance/do/${a.path}`} body={{ id: pop.id }} why={null} onClose={go.close} onDone={() => go.gone(pop.id)}>
      {a.note && <p className="text-ink">{a.note}</p>}
    </Ask>
  )
}
