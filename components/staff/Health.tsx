'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { secondsWords, sizeWords, type HealthData, type JobState } from '@/lib/staff/health'
import { count, numberWords, whenWords } from '@/lib/staff/words'
import { Actions, Ask, useIsSuper } from './Act'
import { useLoad } from './data'
import { Columns, Empty, Fact, Facts, Load, PageHead, Panel, Row, Rows, Stat, Stats, Table } from './parts'

const JOB: Record<JobState, [string, 'green' | 'yellow' | 'red' | 'gray']> = {
  working: ['Working', 'green'], late: ['Late', 'yellow'], failed: ['Failed', 'red'], none: ['No run yet', 'gray'],
}
/** In the middle of a line: "today, 08:41" */
const when = (iso: string) => whenWords(iso).replace(/^(Today|Yesterday|Tomorrow)/, (w) => w.toLowerCase())
const two = (title: string, sub: string) => (
  <span className="flex min-w-0 flex-col"><span className="font-bold [overflow-wrap:anywhere]">{title}</span><span className="text-13 text-muted [overflow-wrap:anywhere]">{sub}</span></span>
)

export function Health() {
  const health = useLoad<HealthData>('/health')
  return (
    <>
      <PageHead title="System health" sub={health.data ? `Checked ${when(health.data.checked)}` : undefined}>
        <Button size="sm" variant="gray" onClick={health.retry}>Check again</Button>
      </PageHead>
      <Load of={health}>{(h) => <Checked h={h} />}</Load>
    </>
  )
}

function Checked({ h }: { h: HealthData }) {
  const boss = useIsSuper()
  const [asking, setAsking] = useState<'pause' | 'start' | { id: number; what: string } | null>(null)
  const close = () => setAsking(null)
  const { match } = h
  const sent = (s: { sent: number; failed: number }) => ({ value: s.failed ? `${numberWords(s.failed)} not sent` : 'Working', warn: s.failed > 0, sub: `${numberWords(s.sent)} sent in 24 hours` })
  return (
    <>
      <Stats>
        <Stat
          label="Match data"
          value={match.state === 'paused' ? 'Paused' : match.state === 'late' ? 'Stopped' : 'Working'}
          sub={match.state === 'paused' ? match.since && `Since ${when(match.since)}` : match.problems ? `${count(match.problems, 'problem')} in the last hour` : match.at ? `Updated ${when(match.at)}` : 'Never updated'}
          warn={match.state !== 'working' || match.problems > 0}
        />
        <Stat label="Scoring" value={h.unscored ? `${numberWords(h.unscored)} not scored` : 'Working'} sub={h.unscored ? 'Finished matches' : 'Up to date'} warn={h.unscored > 0} />
        <Stat label="Notifications" {...sent(h.push)} {...(h.stuck > 0 && { value: `${numberWords(h.stuck)} waiting`, sub: 'Over 10 minutes', warn: true })} />
        <Stat label="Emails" {...sent(h.email)} />
      </Stats>
      <Columns
        main={
          <>
            <Panel title="Errors">
              {h.errors.length ? (
                <Table
                  heads={[{ label: 'What happened' }, { label: 'Times', right: true }, { label: 'Last' }, { label: 'Handled', right: true, hidden: true }]}
                  rows={h.errors.map((e) => ({
                    key: String(e.id),
                    cells: [
                      two(e.what, e.where),
                      numberWords(e.times),
                      <span key="l" className="sm:whitespace-nowrap">{whenWords(e.last)}</span>,
                      e.handled ? <Badge key="h" variant="green">Handled</Badge> : boss ? <Button key="h" size="sm" variant="gray" className="whitespace-nowrap" onClick={() => setAsking({ id: e.id, what: e.what })}>Mark handled</Button> : <Badge key="h" variant="yellow">New</Badge>,
                    ],
                  }))}
                />
              ) : <Empty>Nothing new</Empty>}
            </Panel>
            <Panel title="Not delivered, 7 days">
              {h.undelivered.length ? (
                <Table
                  heads={[{ label: 'Why' }, { label: 'People', right: true }, { label: 'Messages', right: true }, { label: 'Last' }]}
                  rows={h.undelivered.map((u) => ({ key: u.key, cells: [two(u.what, u.handled ? `${u.as} · Taken off` : u.as), numberWords(u.people), numberWords(u.times), <span key="l" className="sm:whitespace-nowrap">{whenWords(u.last)}</span>] }))}
                />
              ) : <Empty>Everything was delivered</Empty>}
            </Panel>
            <Panel title="Scheduled jobs">
              <Rows>{h.jobs.map((j) => <Row key={j.key} title={j.name} sub={[j.every, j.at && `Last ${when(j.at)}`].filter(Boolean).join(' · ')} end={<Badge variant={JOB[j.state][1]}>{JOB[j.state][0]}</Badge>} />)}</Rows>
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Match data">
              <Facts>
                <Fact label="Provider">API-Football</Fact>
                <Fact label="Calls left today">{match.left === null ? '—' : numberWords(match.left)}</Fact>
              </Facts>
            </Panel>
            {boss && <Actions items={[match.state === 'paused' ? { label: 'Start match updates', open: () => setAsking('start') } : { label: 'Pause match updates', danger: true, open: () => setAsking('pause') }]} />}
            <Panel title="Competitions">
              <Rows>
                {h.competitions.map((c) => (
                  <Row key={c.name} title={c.name} sub={[c.matchweek && `Matchweek ${c.matchweek}`, c.next ? `Next ${when(c.next)}` : 'No more matches'].filter(Boolean).join(' · ')} end={c.live > 0 && <Badge variant="green">{c.live} live</Badge>} />
                ))}
              </Rows>
            </Panel>
            <Panel title="Slowest, 24 hours">
              {h.slow.length ? <Rows>{h.slow.map((s) => <Row key={s.call} title={s.call} sub={`${count(s.times, 'call')} · usually ${secondsWords(s.usual)}`} end={<span className="font-bold text-ink">{secondsWords(s.slow)}</span>} />)}</Rows> : <Empty>Nothing yet</Empty>}
            </Panel>
            <Panel title="Email changes">
              <Facts>
                <Fact label="Waiting">{numberWords(h.emails.waiting)}</Fact>
              </Facts>
              {h.emails.taken.length > 0 && <Rows>{h.emails.taken.map((t) => <Row key={t.id} to={`/person/${t.id}`} title={t.name} sub="New email is on another account" />)}</Rows>}
            </Panel>
            <Panel title="Size">
              <Facts>
                <Fact label="Database">{sizeWords(h.size.database)}</Fact>
                <Fact label="Pictures">{sizeWords(h.size.pictures)}</Fact>
              </Facts>
            </Panel>
          </>
        }
      />
      {asking === 'pause' && <Ask title="Pause match updates" sub="Live scores stop for every competition" button="Pause" danger path="/health/do/pause" onClose={close} />}
      {asking === 'start' && <Ask title="Start match updates" sub="Scores catch up in a minute or two" button="Start" path="/health/do/start" onClose={close} />}
      {asking && typeof asking === 'object' && <Ask title="Mark handled" sub={asking.what} button="Mark handled" why={null} path="/health/do/handled" body={{ id: asking.id }} onClose={close} />}
    </>
  )
}
