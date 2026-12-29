'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import type { Ref, Report } from '@/lib/staff/types'
import { count, whenWords } from '@/lib/staff/words'
import { Ask } from './Act'
import { StaffLink, usePages, useStaff } from './data'
import { link, Load, More, PageHead, Pills } from './parts'

type Show = 'waiting' | 'done'

export function Reports() {
  return (
    <>
      <PageHead title="Reports" />
      <ReportList />
    </>
  )
}

/** Every report, or one pool's. */
export function ReportList({ poolId, waitingHere }: { poolId?: string; waitingHere?: number }) {
  const { waiting } = useStaff()
  const [show, setShow] = useState<Show>('waiting')
  const pages = usePages<Report>(`/reports?show=${show}${poolId ? `&pool=${poolId}` : ''}`)
  const n = poolId ? waitingHere : waiting?.waiting
  return (
    <>
      <Pills<Show> label="Show" value={show} onPick={setShow} options={[{ key: 'waiting', label: n ? `Waiting · ${n}` : 'Waiting' }, { key: 'done', label: 'Done' }]} />
      <Load of={pages}>
        {() =>
          pages.rows!.length ? (
            <div className="grid grid-cols-1 items-start gap-5 min-[1000px]:grid-cols-2">{pages.rows!.map((r) => <ReportCard key={r.key} r={r} done={show === 'done'} inPool={!!poolId} />)}</div>
          ) : (
            <Card><p className="text-muted">{show === 'done' ? 'Nothing yet' : 'Nothing waiting'}</p></Card>
          )
        }
      </Load>
      <More pages={pages} />
    </>
  )
}

const Who = ({ of }: { of: Ref }) => <StaffLink to={`/person/${of.id}`} className={link}>{of.name}</StaffLink>

function ReportCard({ r, done, inPool }: { r: Report; done: boolean; inPool: boolean }) {
  const [asking, setAsking] = useState<'remove' | 'fine' | 'back' | null>(null)
  const message = r.kind === 'message'
  const path = message ? `/reports/${r.id}` : `/pool/${r.id}/page`
  const close = () => setAsking(null)
  const facts: Array<[string, React.ReactNode]> = [
    [message ? 'Sent by' : 'Run by', r.about ? <Who key="a" of={r.about} /> : message ? 'Account deleted' : 'Nobody'],
    ['Reported by', r.reports > 1 ? count(r.reports, 'person', 'people') : r.from ? <Who key="f" of={r.from} /> : 'A visitor'],
    [r.reasons.length > 1 ? 'Reasons' : 'Reason', r.reasons.join(', ')],
    ...(inPool || !r.pool ? [] : [['Pool', <StaffLink key="p" to={`/pool/${r.pool.id}`} className={link}>{r.pool.name}</StaffLink>] as [string, React.ReactNode]]),
  ]
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex gap-2">
          <Badge variant={message ? 'blue' : 'yellow'}>{message ? 'Banter' : 'Pool page'}</Badge>
          {r.now === 'gone' && <Badge variant="gray">{message ? 'Removed' : 'Page is down'}</Badge>}
          {done && r.now === 'fine' && <Badge variant="green">Nothing wrong</Badge>}
        </span>
        <time dateTime={r.at} className="text-13 text-muted">{whenWords(r.at)}</time>
      </div>
      {r.picture === 'gone' ? <p className="text-muted">The picture has gone.</p>
        // eslint-disable-next-line @next/next/no-img-element -- a private link that lasts five minutes
        : r.picture ? <img src={r.picture} alt="The reported picture" className="max-h-80 w-full rounded-control bg-mist object-contain" />
        : null}
      {r.text && <blockquote className="rounded-control bg-mist px-4 py-3 font-bold text-ink [overflow-wrap:anywhere]">{r.text}</blockquote>}
      <dl className="flex flex-col gap-1.5">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted">{k}</dt>
            <dd className="min-w-0 text-right font-bold text-ink [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
      {r.details.map((d, i) => <p key={i} className="text-13 text-muted [overflow-wrap:anywhere]">“{d}”</p>)}
      {!done && (
        <div className="flex flex-wrap gap-2">
          {r.now === 'up' && <Button type="button" variant="danger" size="sm" onClick={() => setAsking('remove')}>{message ? 'Remove message' : 'Turn page off'}</Button>}
          <Button type="button" variant="gray" size="sm" onClick={() => setAsking('fine')}>{r.now === 'gone' ? 'Close report' : 'Nothing wrong'}</Button>
        </div>
      )}
      {done && !message && r.now === 'gone' && <div><Button type="button" variant="gray" size="sm" onClick={() => setAsking('back')}>Put page back</Button></div>}
      {asking === 'remove' && (message
        ? <Ask title="Remove message" sub="The chat shows “Message deleted”." button="Remove" danger path={path} body={{ decision: 'remove' }} onClose={close} />
        : <PageOff poolId={r.id} onClose={close} />)}
      {asking === 'fine' && <Ask title={r.now === 'gone' ? 'Close report' : 'Nothing wrong'} sub={r.reports > 1 ? `Closes all ${r.reports} reports.` : 'Closes this report.'} button="Close report" path={path} body={{ decision: 'fine' }} onClose={close} />}
      {asking === 'back' && <PageBack poolId={r.id} onClose={close} />}
    </Card>
  )
}

export const PageOff = ({ poolId, onClose }: { poolId: string; onClose: () => void }) => (
  <Ask title="Turn page off" sub="Visitors see “This page isn’t available”. The pool stays." button="Turn off" danger path={`/pool/${poolId}/page`} body={{ decision: 'off' }} onClose={onClose} />
)
export const PageBack = ({ poolId, onClose }: { poolId: string; onClose: () => void }) => (
  <Ask title="Put page back" sub="Anyone with the link can see it again." button="Put back" path={`/pool/${poolId}/page`} body={{ decision: 'on' }} onClose={onClose} />
)
