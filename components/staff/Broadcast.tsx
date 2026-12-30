'use client'

import { useState, type ReactNode } from 'react'
import { HomeBannerLook } from '@/components/home/HomeBanner'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { FormField } from '@/components/ui/FormField'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Input'
import { TimePicker } from '@/components/ui/TimePicker'
import { BODY_MAX, LABEL_MAX, SITE, sitePage, TITLE_MAX } from '@/lib/banner/page'
import { broadcastEmail } from '@/lib/email/broadcastEmail'
import type { BroadcastData, SentMessage, StaffBanner } from '@/lib/staff/types'
import { count, numberWords, whenWords } from '@/lib/staff/words'
import { area, Ask, typedBack, TypeBack, useIsSuper } from './Act'
import { useLoad, usePages } from './data'
import { Columns, Empty, Fact, Load, More, PageHead, Panel, Pills, Row, Rows, Table } from './parts'

type Typed = { title: string; body: string; label: string; page: string; tone: 'news' | 'problem'; untilDay: string; untilTime: string }

const pad = (n: number) => String(n).padStart(2, '0')
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const timeOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
/** On this device's clock. Built from its parts: a bare date parsed as text is read as UTC. */
function moment(day: string, time: string): Date | null {
  const [y, m, d] = day.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const at = new Date(y, m - 1, d, h, min)
  return Number.isNaN(at.getTime()) ? null : at
}
function daysOn(n: number): { day: string; time: string } {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return { day: dayOf(d), time: `${pad(d.getHours())}:00` }
}
const blank = (): Typed => ({ title: '', body: '', label: '', page: '', tone: 'news', untilDay: daysOn(7).day, untilTime: daysOn(7).time })
const linkOf = (t: Typed) => {
  const path = sitePage(t.page)
  return t.label.trim() && path ? { label: t.label.trim(), path } : null
}
/** `button`: a notification alone has a page to open, and no button. */
const wordsReady = (t: Typed, button = true) => !!t.title.trim() && !!t.body.trim() && (!button || !t.label.trim() === !t.page.trim()) && (!t.page.trim() || sitePage(t.page) !== null)
const sent = (t: Typed) => ({ title: t.title, body: t.body, label: t.label, page: t.page, tone: t.tone, until: moment(t.untilDay, t.untilTime)?.toISOString() })

export function Broadcast() {
  const boss = useIsSuper()
  const data = useLoad<BroadcastData>(boss ? '/broadcast' : null)
  if (!boss) return <p className="py-10 text-center text-muted">Only a super admin can do this.</p>
  return (
    <>
      <PageHead title="Broadcast" />
      <Load of={data}>
        {(d) => (
          <>
            <Panel title="Showing now">
              {d.showing ? <Rows><BannerRow b={d.showing} on /></Rows> : <Empty>No banner</Empty>}
            </Panel>
            {d.next.length > 0 && <Panel title="Booked"><Rows>{d.next.map((b) => <BannerRow key={b.id} b={b} />)}</Rows></Panel>}
            <Compose data={d} />
          </>
        )}
      </Load>
      <Sent />
    </>
  )
}

function BannerRow({ b, on }: { b: StaffBanner; on?: boolean }) {
  const [asking, setAsking] = useState<'change' | 'down' | null>(null)
  const close = () => setAsking(null)
  return (
    <>
      <Row
        lead={<Icon name={b.tone === 'problem' ? 'exclamationmark.triangle.fill' : 'info.circle.fill'} size={22} solid className={b.tone === 'problem' ? 'text-warning-800' : 'text-primary-800'} />}
        title={b.title}
        sub={`${on ? 'Until' : `${whenWords(b.from)} to`} ${whenWords(b.until)}`}
        end={
          <>
            <Button type="button" variant="gray" size="sm" onClick={() => setAsking('change')}>Change</Button>
            <Button type="button" variant="gray" size="sm" className="text-red-text" onClick={() => setAsking('down')}>Take down</Button>
          </>
        }
      />
      {asking === 'change' && <ChangeBanner b={b} onClose={close} />}
      {asking === 'down' && <Ask title="Take the banner down" sub={b.title} button="Take down" danger path={`/broadcast/banner/${b.id}`} body={{ do: 'down' }} onClose={close} />}
    </>
  )
}

function ChangeBanner({ b, onClose }: { b: StaffBanner; onClose: () => void }) {
  const until = new Date(b.until)
  const [t, setT] = useState<Typed>({ title: b.title, body: b.body, label: b.link?.label ?? '', page: b.link?.path ?? '', tone: b.tone, untilDay: dayOf(until), untilTime: timeOf(until) })
  return (
    <Ask title="Change the banner" sub="Anyone who closed it won’t see it again." button="Save" path={`/broadcast/banner/${b.id}`} body={{ do: 'change', ...sent(t) }} ready={wordsReady(t)} why={null} onClose={onClose}>
      <MessageFields t={t} onChange={setT} />
      <Tone t={t} onChange={setT} />
      <Until t={t} onChange={setT} />
    </Ask>
  )
}

type Fields = { t: Typed; onChange: (t: Typed) => void }
const left = (text: string, max: number) => (text.length > max * 0.75 ? `${max - text.length} left` : undefined)

function MessageFields({ t, onChange, button = true }: Fields & { button?: boolean }) {
  const set = (more: Partial<Typed>) => onChange({ ...t, ...more })
  return (
    <>
      <FormField label="Title" helperText={left(t.title, TITLE_MAX)}><Input value={t.title} maxLength={TITLE_MAX} autoComplete="off" onChange={(e) => set({ title: e.target.value })} /></FormField>
      <FormField label="Message" helperText={left(t.body, BODY_MAX)}><textarea value={t.body} maxLength={BODY_MAX} rows={3} className={area} onChange={(e) => set({ body: e.target.value })} /></FormField>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {button && <FormField label="Button (optional)"><Input value={t.label} maxLength={LABEL_MAX} autoComplete="off" onChange={(e) => set({ label: e.target.value })} /></FormField>}
        <FormField label={button ? 'Opens' : 'Opens (optional)'} error={t.page.trim() && sitePage(t.page) === null ? 'Not a SportPool page' : undefined}>
          <Input value={t.page} maxLength={300} placeholder="sportpool.io/pools" autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => set({ page: e.target.value })} />
        </FormField>
      </div>
    </>
  )
}

const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1.5"><span className="t-caption text-muted">{label}</span>{children}</div>
)
const Tone = ({ t, onChange }: Fields) => (
  <Group label="Looks like"><Pills<Typed['tone']> label="Looks like" options={[{ key: 'news', label: 'News' }, { key: 'problem', label: 'Problem' }]} value={t.tone} onPick={(tone) => onChange({ ...t, tone })} /></Group>
)
const When = ({ label, day, time, onDay, onTime }: { label: string; day: string; time: string; onDay: (d: string) => void; onTime: (t: string) => void }) => (
  <div className="grid grid-cols-2 gap-3">
    <DatePicker value={day} onChange={onDay} min={dayOf(new Date())} ariaLabel={`${label} date`} />
    <TimePicker value={time} onChange={onTime} ariaLabel={`${label} time`} />
  </div>
)
const Until = ({ t, onChange }: Fields) => (
  <Group label="Until"><When label="Until" day={t.untilDay} time={t.untilTime} onDay={(untilDay) => onChange({ ...t, untilDay })} onTime={(untilTime) => onChange({ ...t, untilTime })} /></Group>
)

type Way = 'banner' | 'email' | 'push'

/** Near enough how a phone shows it: phones cut a long message, and each does it differently. */
function PushLook({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex items-center gap-3 rounded-card bg-mist p-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/apple-touch-icon.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-control" />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <p className="flex items-baseline gap-2"><span className="flex-1 font-bold text-ink">{title}</span><span className="t-caption text-muted">now</span></p>
        <p className="line-clamp-4 text-ink">{body}</p>
      </div>
    </div>
  )
}

function Compose({ data }: { data: BroadcastData }) {
  // One id per message, kept until it goes: pressing again after a lost connection can't send it twice
  const [id, setId] = useState(() => crypto.randomUUID())
  const [t, setT] = useState(blank)
  const [banner, setBanner] = useState(true)
  const [email, setEmail] = useState(false)
  const [push, setPush] = useState(false)
  const [important, setImportant] = useState(false)
  const [from, setFrom] = useState<{ day: string; time: string } | null>(null)
  const [show, setShow] = useState<Way>('banner')
  // When Review was pressed, or null: what “now” means in the pop-up
  const [review, setReview] = useState<number | null>(null)
  const [typed, setTyped] = useState('')

  const starts = from ? moment(from.day, from.time) : null
  const until = moment(t.untilDay, t.untilTime)
  const problem = !banner ? null : !until || until.getTime() <= (review ?? 0) ? '“Until” has already passed.' : starts && starts >= until ? '“Until” is before it starts.' : null
  const button = banner || email
  const ready = (button || push) && wordsReady(t, button)
  // These two can't be taken back
  const goes = email || push
  const at = Math.max(review ?? 0, starts?.getTime() ?? 0)
  const replaces = banner && until ? [data.showing, ...data.next].filter((b) => b && Date.parse(b.from) < until.getTime() && Date.parse(b.until) > at).map((b) => b!.title) : []
  const link = linkOf(t)
  const look = { title: t.title.trim() || 'Title', body: t.body.trim() || 'Message', link }

  const tick = (label: string, on: boolean, set: (v: boolean) => void, icon: string, which: Way, none?: string) => (
    <label className="flex flex-1 cursor-pointer has-disabled:cursor-default has-disabled:text-muted items-center gap-3 rounded-control bg-mist px-4 py-3 font-bold text-ink focus-within:ring-2 focus-within:ring-primary-600/40">
      <input type="checkbox" checked={on} disabled={!!none} onChange={(e) => { set(e.target.checked); if (e.target.checked) setShow(which) }} className="size-5 accent-primary-600" />
      <span className="flex-1">{label}{none && <span className="t-caption block text-muted">{none}</span>}</span>
      <Icon name={icon} size={20} className="text-muted" />
    </label>
  )

  return (
    <>
    <Columns
      main={
        <Panel title="New message">
          <form className="flex flex-col gap-4 px-4 pb-5 sm:px-6" onSubmit={(e) => { e.preventDefault(); setTyped(''); setReview(Date.now()) }}>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="t-caption mb-1.5 text-muted">Send as</legend>
              <div className="flex flex-col gap-3 sm:flex-row">
                {tick('Banner', banner, setBanner, 'info.circle.fill', 'banner')}
                {tick('Email', email, setEmail, 'envelope', 'email')}
                {tick('Notification', push, setPush, 'bell.fill', 'push', data.phones === 0 ? '0 people' : undefined)}
              </div>
            </fieldset>
            {email && (
              <Group label="Kind of email">
                <Pills label="Kind of email" options={[{ key: 'news', label: 'News' }, { key: 'important', label: 'Important notice' }]} value={important ? 'important' : 'news'} onPick={(k) => setImportant(k === 'important')} />
                {important && <span className="text-sm text-muted">For Terms, privacy or account changes. Goes to people who turned News off too.</span>}
              </Group>
            )}
            <MessageFields t={t} onChange={setT} button={button || !push} />
            {banner && (
              <>
                <Tone t={t} onChange={setT} />
                <Group label="From">
                  <Pills label="From" options={[{ key: 'now', label: 'Now' }, { key: 'later', label: 'Later' }]} value={from ? 'later' : 'now'} onPick={(k) => setFrom(k === 'now' ? null : from ?? daysOn(1))} />
                  {from && <When label="From" day={from.day} time={from.time} onDay={(day) => setFrom({ ...from, day })} onTime={(time) => setFrom({ ...from, time })} />}
                </Group>
                <Until t={t} onChange={setT} />
              </>
            )}
            <div className="flex justify-end"><Button type="submit" disabled={!ready}>Review</Button></div>
          </form>
        </Panel>
      }
      side={
        <Panel title="Preview">
          <div className="flex flex-col gap-4 px-4 pb-5 sm:px-6">
            <Pills label="Preview" options={[{ key: 'banner', label: 'Banner' }, { key: 'email', label: 'Email' }, { key: 'push', label: 'Phone' }]} value={show} onPick={setShow} />
            {show === 'banner' ? (
              <HomeBannerLook {...look} tone={t.tone} preview />
            ) : show === 'push' ? (
              <PushLook title={look.title} body={look.body} />
            ) : (
              <iframe title="Email preview" sandbox="" srcDoc={broadcastEmail(look, 'Dana')} className="h-[32rem] w-full rounded-control border border-border-subtle bg-white" />
            )}
          </div>
        </Panel>
      }
    />
    {review !== null && (
      <Ask
        title={email ? (important ? 'Send this important notice?' : 'Send this to everyone?') : push ? 'Send this notification?' : from ? 'Book this banner?' : 'Put this banner up?'}
        sub={t.title.trim()}
        warning={problem ?? undefined}
        button={goes ? 'Send' : from ? 'Book it' : 'Put it up'}
        path="/broadcast"
        body={{ ...sent(t), id, banner, email, push, important: email && important, to: 'everyone', ...(from && { from: starts?.toISOString() }), ...(goes && { confirm: 'SEND' }) }}
        ready={!goes || typedBack('SEND', typed)}
        why={null}
        onClose={() => setReview(null)}
        onDone={() => {
          setId(crypto.randomUUID())
          setT(blank())
          setBanner(true)
          setEmail(false)
          setPush(false)
          setImportant(false)
          setFrom(null)
          setShow('banner')
        }}
      >
        <dl className="divide-y divide-border-subtle">
          {banner && until && <Fact label="Banner">{starts ? whenWords(starts.toISOString()) : 'Now'} to {whenWords(until.toISOString())}</Fact>}
          {replaces.length > 0 && <Fact label="Replaces">{replaces.join(', ')}</Fact>}
          {email && <Fact label={important ? 'Important notice' : 'Email'}>Now, to {count(important ? data.members : data.everyone, 'person', 'people')}</Fact>}
          {push && <Fact label="Notification">Now, to {count(data.phones, 'person', 'people')}</Fact>}
          {link ? <Fact label="Button opens">{SITE.replace('https://', '')}{link.path}</Fact> : !button && sitePage(t.page) && <Fact label="Opens">{SITE.replace('https://', '')}{sitePage(t.page)}</Fact>}
        </dl>
        {goes && <TypeBack word="SEND" value={typed} onChange={setTyped} />}
      </Ask>
    )}
    </>
  )
}

function Sent() {
  const pages = usePages<SentMessage>('/broadcast/sent')
  return (
    <Panel title="Sent">
      <Load of={pages}>
        {() =>
          pages.rows!.length ? (
            <Table
              heads={[{ label: 'Message' }, { label: 'Sent as' }, { label: 'When' }, { label: 'Reached', right: true }]}
              rows={pages.rows!.map((m) => ({
                key: m.id,
                cells: [
                  <span key="t" className="font-bold [overflow-wrap:anywhere]">{m.title}</span>,
                  <span key="a" className="inline-flex flex-wrap justify-end gap-1.5 sm:justify-start">{m.banner && <Badge variant="blue">Banner</Badge>}{m.email && <Badge variant="gray">Email</Badge>}{m.push && <Badge variant="gray">Notification</Badge>}</span>,
                  <time key="w" dateTime={m.when}>{whenWords(m.when)}</time>,
                  <Reached key="r" m={m} />,
                ],
              }))}
            />
          ) : (
            <Empty>Nothing yet</Empty>
          )
        }
      </Load>
      <More pages={pages} />
    </Panel>
  )
}

function Reached({ m }: { m: SentMessage }) {
  const { banner, email, push } = m
  return (
    <span className="flex flex-col items-end gap-1">
      {banner && <span>{numberWords(banner.seen)} saw it{banner.closed > 0 && <span className="text-muted"> · {numberWords(banner.closed)} closed it</span>}</span>}
      {email && (!email.sent ? <Badge variant="yellow">Email not confirmed</Badge>
        : email.opened === null ? <span className="text-muted">Emailed to {numberWords(email.to)}</span>
        : <span>{numberWords(email.opened)} opened<span className="text-muted"> of {numberWords(email.delivered ?? 0)} delivered</span></span>)}
      {push && (push.sent ? <span className="text-muted">Sent to {count(push.phones ?? 0, 'phone', 'phones')}</span> : <Badge variant="yellow">Notification stopped part-way</Badge>)}
    </span>
  )
}
