'use client'

import { Badge } from '@/components/ui/Badge'
import type { EntryLite, MessageRow, Note, PersonData, PersonPool, PicksNow } from '@/lib/staff/types'
import { count, dateWords, numberWords, placeWords, whenWords } from '@/lib/staff/words'
import { StaffLink, useLoad, usePages } from './data'
import { PersonActions } from './PersonActions'
import { Columns, Crumbs, Empty, Face, Fact, Facts, link, Load, LogList, ModeTag, ModeTile, More, Panel, Row, Rows, Stat, Stats, Table, Tabs } from './parts'

const TABS = [
  { key: '', label: 'Overview' },
  { key: 'pools', label: 'Pools' },
  { key: 'messages', label: 'Messages' },
  { key: 'history', label: 'History' },
]

export const picksWords = (p: NonNullable<PicksNow>) => `${p.made} of ${p.total} picked`
export const closesWords = (p: NonNullable<PicksNow>) => (p.closes ? `Closes ${whenWords(p.closes)}` : undefined)

export function Person({ id, tab }: { id: string; tab: string }) {
  const person = useLoad<PersonData>(`/person/${id}`)
  return (
    <Load of={person} what="This person">
      {(d) => {
        const runs = d.pools.filter((p) => p.runs).length
        const here = TABS.find((t) => t.key === tab) ?? TABS[0]
        return (
          <>
            <Crumbs items={[{ label: 'Home', to: '' }, { label: d.person.name, to: here.key ? `/person/${id}` : undefined }, ...(here.key ? [{ label: here.label }] : [])]} />
            <div className="flex flex-wrap items-center gap-4">
              <Face person={d.person} size={56} />
              <div className="min-w-0 flex-[1_1_15rem]">
                <h1 className="t-page-title text-ink [overflow-wrap:anywhere]">{d.person.name}</h1>
                <p className="text-13 text-muted [overflow-wrap:anywhere]">{[d.person.username, d.person.email, `joined ${dateWords(d.joined)}`].filter(Boolean).join(' · ')}</p>
              </div>
              {d.flagged && <Badge variant="red">Flagged</Badge>}
              {runs > 0 && <Badge>Runs {count(runs, 'pool')}</Badge>}
            </div>
            <Tabs to={`/person/${id}`} tabs={TABS} on={here.key} />
            {here.key === '' && <Overview d={d} runs={runs} />}
            {here.key === 'pools' && <Pools pools={d.pools} />}
            {here.key === 'messages' && <Messages id={id} />}
            {here.key === 'history' && <LogList path={`/person/${id}/history`} />}
          </>
        )
      }}
    </Load>
  )
}

type Line = { pool: PersonPool; entry: EntryLite | null }
const lines = (pools: PersonPool[]): Line[] => pools.flatMap((pool): Line[] => (pool.entries.length ? pool.entries.map((entry) => ({ pool, entry })) : [{ pool, entry: null }]))
const lineKey = ({ pool, entry }: Line) => entry?.entryId ?? pool.pool.id
// Somebody in a pool with no entry has nothing to open but the pool
const lineTo = ({ pool, entry }: Line) => (entry ? `/entry/${entry.entryId}` : `/pool/${pool.pool.id}`)
const picksTo = (p: PersonPool) => (p.picksEntryId ? `/entry/${p.picksEntryId}` : `/pool/${p.pool.id}`)
const lineName = ({ pool, entry }: Line) => (entry?.entryName ? `${pool.pool.name} · ${entry.entryName}` : pool.pool.name)

function Overview({ d, runs }: { d: PersonData; runs: number }) {
  const open = d.pools.filter((p) => p.picks).sort((a, b) => Date.parse(a.picks!.closes ?? '') - Date.parse(b.picks!.closes ?? ''))
  const owed = open.filter((p) => p.picks!.owed)
  const next = owed[0] ?? open[0]
  const nextTo = next && picksTo(next)
  const all = lines(d.pools)
  return (
    <>
      <Stats>
        <Stat label="Last seen" value={d.lastSeen ? whenWords(d.lastSeen.at) : 'Not yet'} sub={d.lastSeen?.on} />
        <Stat label="Pools" value={numberWords(d.pools.length)} sub={runs ? `Runs ${runs}` : undefined} />
        <Stat label={next ? next.picks!.label : 'Picks'} value={next ? picksWords(next.picks!) : 'None open'} sub={next && closesWords(next.picks!)} warn={!!owed[0]} to={nextTo} />
        <Stat label="Reached by" value={d.phones ? 'Email and phone' : 'Email'} sub={d.phones ? count(d.phones, 'phone') : 'Phone notifications off'} />
      </Stats>
      <Columns
        main={
          <>
            <Panel title="Pools" aside={all.length > 5 && <StaffLink to={`/person/${d.person.id}/pools`} className={`${link} text-13`}>See all</StaffLink>}>
              {all.length ? (
                <Rows>
                  {all.slice(0, 5).map((l) => (
                    <Row
                      key={lineKey(l)}
                      to={lineTo(l)}
                      lead={<ModeTile mode={l.pool.pool.mode} />}
                      title={lineName(l)}
                      sub={[l.pool.pool.competition, l.pool.runs ? 'Runs it' : 'Member'].filter(Boolean).join(' · ')}
                      end={<><ModeTag mode={l.pool.pool.mode} /><span className="text-right font-bold text-ink">{l.entry ? placeWords(l.entry.place) : 'No entry'}</span></>}
                    />
                  ))}
                </Rows>
              ) : (
                <Empty>Not in a pool</Empty>
              )}
            </Panel>
            {owed.length > 0 && (
              <Panel title="Needs a look">
                <Rows>
                  {owed.map((p) => (
                    <Row
                      key={p.pool.id}
                      to={picksTo(p)}
                      lead={<span aria-hidden="true" className="size-2 shrink-0 rounded-pill bg-warning-500" />}
                      title={`${count(p.picks!.total - p.picks!.made, 'pick')} missing`}
                      sub={[p.pool.name, p.picks!.label, closesWords(p.picks!)].filter(Boolean).join(' · ')}
                    />
                  ))}
                </Rows>
              </Panel>
            )}
            <Notes notes={d.notes} />
          </>
        }
        side={
          <>
          <Panel title="Account">
            <Facts>
              <Fact label="Signs in with">{d.signsInWith.join(', ') || 'No sign-in'}</Fact>
              {d.signInEmail && <Fact label="Sign-in email">{d.signInEmail}</Fact>}
              <Fact label="Terms agreed">{d.termsAgreed ? dateWords(d.termsAgreed) : 'Not recorded'}</Fact>
              <Fact label={d.crews.length > 1 ? 'Crews' : 'Crew'}>{d.crews.join(', ') || 'None'}</Fact>
            </Facts>
          </Panel>
          <PersonActions d={d} />
          </>
        }
      />
    </>
  )
}

export function Notes({ notes }: { notes: Note[] }) {
  if (notes.length === 0) return null
  return (
    <Panel title="Notes">
      <Rows>{notes.map((n) => <Row key={n.at} title={n.body} sub={`${n.by} · ${whenWords(n.at)}`} />)}</Rows>
    </Panel>
  )
}

function Pools({ pools }: { pools: PersonPool[] }) {
  if (pools.length === 0) return <Panel><Empty>Not in a pool</Empty></Panel>
  return (
    <Panel title="Pools">
      <Table
        heads={[{ label: 'Pool' }, { label: 'Game' }, { label: 'Role' }, { label: 'Points', right: true }, { label: 'Place', right: true }]}
        rows={lines(pools).map((l) => ({
          key: lineKey(l),
          cells: [
            <span key="p" className="flex items-center gap-3">
              <ModeTile mode={l.pool.pool.mode} />
              <span className="flex min-w-0 flex-col">
                <StaffLink to={lineTo(l)} className="font-bold text-ink hover:underline [overflow-wrap:anywhere]">{lineName(l)}</StaffLink>
                <span className="text-13 text-muted">{l.pool.pool.competition}</span>
              </span>
            </span>,
            <ModeTag key="m" mode={l.pool.pool.mode} />,
            l.pool.runs ? 'Runs it' : 'Member',
            l.entry && l.entry.points !== null ? <span key="n" className="t-num">{numberWords(l.entry.points)}</span> : '',
            l.entry ? placeWords(l.entry.place) : 'No entry',
          ],
        }))}
      />
    </Panel>
  )
}

const RESULT = { delivered: ['Delivered', 'green'], sent: ['Sent', 'gray'], failed: ['Not delivered', 'red'], phone_gone: ['Phone no longer set up', 'yellow'] } as const

function Messages({ id }: { id: string }) {
  const pages = usePages<MessageRow>(`/person/${id}/messages`)
  return (
    <Panel title="Emails and notifications">
      <Load of={pages}>
        {() =>
          pages.rows!.length ? (
            <Table
              heads={[{ label: 'Message' }, { label: 'Sent as' }, { label: 'When' }, { label: 'Result', right: true }]}
              rows={pages.rows!.map((m) => ({
                key: m.key,
                cells: [<span key="w" className="font-bold">{m.what}</span>, m.as, whenWords(m.at), <Badge key="r" variant={RESULT[m.result][1]}>{RESULT[m.result][0]}</Badge>],
              }))}
            />
          ) : (
            <Empty>Nothing sent</Empty>
          )
        }
      </Load>
      <More pages={pages} />
    </Panel>
  )
}
