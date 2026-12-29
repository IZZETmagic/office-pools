'use client'

import type { CSSProperties, ReactNode } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import { getModeChip, getModeName } from '@/lib/design/poolMode'
import type { LogRow, Mode, PersonLite, PoolLite } from '@/lib/staff/types'
import { cn } from '@/lib/utils/cn'
import { count, whenWords } from '@/lib/staff/words'
import { StaffLink, usePages, type Loaded } from './data'

export const link = 'font-bold text-primary-text hover:underline'
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600/40'

export function PageHead({ title, sub, children }: { title: string; sub?: string; /** Buttons. */ children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="t-page-title text-ink">{title}</h1>
        {sub && <p className="text-13 text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  )
}

export function Panel({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <Card padding="none" className="overflow-hidden">
      {title && (
        <div className="flex items-center justify-between gap-3 px-4 pt-5 pb-3 sm:px-6">
          <h2 className="t-section-header text-ink">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </Card>
  )
}

/** Main column and a narrower one beside it; one under the other below 1000px. */
export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 min-[1000px]:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">{main}</div>
      <div className="flex min-w-0 flex-col gap-5">{side}</div>
    </div>
  )
}

export function Stats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 min-[1000px]:grid-flow-col min-[1000px]:auto-cols-fr min-[1000px]:grid-cols-none">{children}</div>
}

export function Stat({ label, value, sub, warn, number, to }: { label: string; value: ReactNode; sub?: ReactNode; warn?: boolean; number?: boolean; to?: string }) {
  const body = (
    <Card padding="sm" className={cn('flex h-full flex-col gap-1.5', to && 'transition-colors group-hover:bg-mist')}>
      <span className="t-caption text-muted">{label}</span>
      <span className={cn('text-ink [overflow-wrap:anywhere]', number ? 't-num t-num-extrabold text-[1.375rem] leading-7' : 'text-lg leading-6 font-black')}>{value}</span>
      {sub && <span className={cn('text-13 leading-[1.125rem]', warn ? 'text-warning-700' : 'text-muted')}>{sub}</span>}
    </Card>
  )
  return to ? <StaffLink to={to} className="group rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40">{body}</StaffLink> : body
}

export function Row({ to, lead, title, sub, end }: { to?: string; lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode }) {
  const inside = (
    <>
      {lead}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-bold text-ink [overflow-wrap:anywhere]">{title}</span>
        {sub && <span className="text-13 text-muted [overflow-wrap:anywhere]">{sub}</span>}
      </span>
      {end && <span className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">{end}</span>}
      {to && <Icon name="chevron.right" size={18} className="shrink-0 text-muted" />}
    </>
  )
  const look = 'flex items-center gap-3 px-4 py-3 sm:px-6'
  return <li>{to ? <StaffLink to={to} className={cn(look, 'transition-colors hover:bg-mist', focus)}>{inside}</StaffLink> : <div className={look}>{inside}</div>}</li>
}

export const Rows = ({ children, flush }: { children: ReactNode; flush?: boolean }) => (
  <ul className={cn('divide-y divide-border-subtle', !flush && 'border-t border-border-subtle')}>{children}</ul>
)

export const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 pb-5 text-muted first:pt-5 sm:px-6">{children}</p>

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-border-subtle px-4 pb-3 sm:px-6">{children}</dl>
}
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-bold text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

export type Head = { label: string; right?: boolean; hidden?: boolean }
/** A table that turns into labelled blocks on a phone. The first column is each block's title. */
export function Table({ heads, rows }: { heads: Head[]; rows: Array<{ key: string; cells: ReactNode[] }> }) {
  return (
    <table className="mb-2 block w-full border-collapse sm:table">
      <thead className="hidden sm:table-header-group">
        <tr>
          {heads.map((h) => (
            <th key={h.label} scope="col" className={cn('t-caption px-3 pt-1 pb-2.5 whitespace-nowrap text-muted first:pl-6 last:pr-6', h.right ? 'text-right' : 'text-left')}>
              {h.hidden ? <span className="sr-only">{h.label}</span> : h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block sm:table-row-group">
        {rows.map((r) => (
          <tr key={r.key} className="block border-t border-border-subtle px-4 py-3 sm:table-row sm:p-0">
            {r.cells.map((c, i) => (
              <td
                key={heads[i].label}
                className={cn(
                  'text-ink sm:table-cell sm:border-t sm:border-border-subtle sm:px-3 sm:py-3 sm:first:pl-6 sm:last:pr-6',
                  i === 0 ? 'block pb-1.5' : 'flex items-baseline justify-between gap-3 py-0.5 text-right',
                  i > 0 && (heads[i].right ? 'sm:text-right' : 'sm:text-left'),
                  (c === null || c === '') && 'hidden',
                )}
              >
                {i > 0 && <span className="text-13 text-muted sm:hidden">{heads[i].label}</span>}
                {i > 0 ? <span className="min-w-0">{c}</span> : c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const pill = 'shrink-0 rounded-pill px-4 py-2.5 text-13 leading-5 font-bold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40'
const pillLook = (on: boolean) => cn(pill, on ? 'bg-primary-600/12 text-primary-700' : 'bg-mist text-muted hover:text-ink')
const strip = 'flex gap-2 overflow-x-auto p-0.5 [scrollbar-width:none]'

export function Pills<K extends string>({ label, options, value, onPick }: { label: string; options: Array<{ key: K; label: string }>; value: K | null; onPick: (k: K) => void }) {
  return (
    <div role="group" aria-label={label} className={strip}>
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={o.key === value} onClick={() => onPick(o.key)} className={pillLook(o.key === value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Tabs are pages: each has its own address, so back and refresh work. */
export function Tabs({ to, tabs, on }: { to: string; tabs: Array<{ key: string; label: string }>; on: string }) {
  return (
    <nav aria-label="Sections" className={strip}>
      {tabs.map((t) => (
        <StaffLink key={t.key} to={t.key ? `${to}/${t.key}` : to} scroll={false} aria-current={t.key === on ? 'page' : undefined} className={pillLook(t.key === on)}>
          {t.label}
        </StaffLink>
      ))}
    </nav>
  )
}

export function Crumbs({ items }: { items: Array<{ label: string; to?: string }> }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-2 text-13 text-muted">
        {items.map((c, i) => (
          <li key={`${i}${c.label}`} className="flex min-w-0 items-center gap-2">
            {i > 0 && <span aria-hidden="true">›</span>}
            {c.to !== undefined ? <StaffLink to={c.to} className={link}>{c.label}</StaffLink> : <span aria-current="page" className="font-bold text-ink [overflow-wrap:anywhere]">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}

const modeStyle = (m: Mode) => getModeChip(m.predictionMode, m.leagueMode) as CSSProperties
const MODE_ICON: Record<string, string> = { pickem: 'checklist', showdown: 'figure.boxing', last_man_standing: 'crown.fill', table: 'list.number' }

export const ModeTag = ({ mode }: { mode: Mode }) => (
  <span className="mode-pill rounded-pill px-2 py-0.5 text-11 font-bold whitespace-nowrap" style={modeStyle(mode)}>{getModeName(mode.predictionMode, mode.leagueMode)}</span>
)
export const ModeTile = ({ mode, big }: { mode: Mode; big?: boolean }) => (
  <span aria-hidden="true" className={cn('mode-pill grid shrink-0 place-items-center', big ? 'size-14 rounded-control' : 'size-10 rounded-chip')} style={modeStyle(mode)}>
    <Icon name={MODE_ICON[mode.leagueMode ?? ''] ?? 'trophy.fill'} size={big ? 28 : 20} />
  </span>
)

const STATE = { open: ['Open', 'green'], finished: ['Finished', 'gray'], upcoming: ['Upcoming', 'blue'], archived: ['Archived', 'gray'] } as const
export const StateTag = ({ state }: { state: PoolLite['state'] }) => <Badge variant={STATE[state][1]}>{STATE[state][0]}</Badge>

export const Face = ({ person, size = 40 }: { person: PersonLite; size?: number }) => <span aria-hidden="true"><Avatar person={person.avatar} size={size} /></span>

export const PersonRow = ({ person }: { person: PersonLite }) => (
  <Row
    to={`/person/${person.id}`}
    lead={<Face person={person} />}
    title={person.name}
    sub={[person.username, person.email, person.pools.length > 2 ? `${person.pools.slice(0, 2).join(', ')} and ${person.pools.length - 2} more` : person.pools.join(', ')].filter(Boolean).join(' · ')}
  />
)
export const PoolRow = ({ pool }: { pool: PoolLite }) => (
  <Row
    to={`/pool/${pool.id}`}
    lead={<ModeTile mode={pool.mode} />}
    title={pool.name}
    sub={[pool.competition, count(pool.members, 'member'), pool.code].filter(Boolean).join(' · ')}
    end={<><ModeTag mode={pool.mode} /><StateTag state={pool.state} /></>}
  />
)

const WHO = { staff: ['Staff', 'blue'], admin: ['Admin', 'yellow'], member: ['Member', 'gray'] } as const

export function LogRows({ rows }: { rows: LogRow[] }) {
  return (
    <Rows flush>
      {rows.map((r) => (
        <li key={r.key} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-3 sm:flex-nowrap sm:px-6">
          <time dateTime={r.at} className="text-13 text-muted sm:w-32 sm:shrink-0">{whenWords(r.at)}</time>
          <span className="sm:w-[4.5rem] sm:shrink-0"><Badge variant={WHO[r.who][1]}>{WHO[r.who][0]}</Badge></span>
          <span className="flex min-w-0 basis-full flex-col sm:flex-1 sm:basis-auto">
            <span className="font-bold text-ink [overflow-wrap:anywhere]">{r.text}</span>
            <span className="flex flex-wrap gap-x-1.5 text-13 text-muted [overflow-wrap:anywhere]">
              {r.by && <span>{r.by}</span>}
              {r.person && r.person.name !== r.by && <>{r.by && <span aria-hidden="true">·</span>}<StaffLink to={r.entryId ? `/entry/${r.entryId}` : `/person/${r.person.id}`} className={link}>{r.person.name}</StaffLink></>}
              {r.pool && <><span aria-hidden="true">·</span><StaffLink to={`/pool/${r.pool.id}`} className={link}>{r.pool.name}</StaffLink></>}
              {r.why && <><span aria-hidden="true">·</span><span>{r.why}</span></>}
            </span>
          </span>
        </li>
      ))}
    </Rows>
  )
}

/** A log with "Show more" under it. */
export function LogList({ path, empty = 'Nothing yet' }: { path: string; empty?: string }) {
  const pages = usePages<LogRow>(path)
  return (
    <Panel>
      <Load of={pages}>{() => (pages.rows!.length ? <LogRows rows={pages.rows!} /> : <Empty>{empty}</Empty>)}</Load>
      <More pages={pages} />
    </Panel>
  )
}

export function More({ pages }: { pages: { next: string | null; showMore: () => void; moreState: string } }) {
  if (!pages.next) return null
  return (
    <div className="flex items-center gap-3 border-t border-border-subtle px-4 py-4 sm:px-6">
      <Button variant="gray" size="sm" onClick={pages.showMore} loading={pages.moreState === 'busy'}>Show more</Button>
      {pages.moreState === 'failed' && <span role="alert" className="text-13 text-danger-700">That didn’t load</span>}
    </div>
  )
}

/** Loading, not there, or didn't load: said the same way everywhere. */
export function Load<T>({ of, children, what = 'This' }: { of: Loaded<T>; children: (data: T) => ReactNode; what?: string }) {
  if (of.data !== null) return <>{children(of.data)}</>
  if (of.error === 'not_found') return <div className="px-4 py-10 text-center text-muted sm:px-6">{what} isn’t here any more.</div>
  if (of.error)
    return (
      <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center text-muted sm:px-6">
        That didn’t load.
        <Button variant="gray" size="sm" onClick={of.retry}>Try again</Button>
      </div>
    )
  return <div role="status" className="px-4 py-10 text-center text-muted sm:px-6">Loading…</div>
}
