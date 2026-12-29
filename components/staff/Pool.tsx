'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { designHeaderGradient, designLook } from '@/lib/pools/design'
import type { MemberPage, MemberRow, PoolData, PoolDesign, PoolLite } from '@/lib/staff/types'
import { count, dateWords, numberWords, ordinal, placeWords, whenWords } from '@/lib/staff/words'
import { Actions, useIsSuper } from './Act'
import { StaffLink, useLoad, useStaff } from './data'
import { Columns, Crumbs, Empty, Face, Fact, Facts, link, Load, LogList, ModeTag, ModeTile, Panel, Row, Rows, Stat, StateTag, Stats, Table, Tabs } from './parts'
import { Notes } from './Person'
import { MemberMenu, PoolActions } from './PoolActions'
import { PageBack, PageOff, ReportList } from './Reports'

const TABS = [
  { key: '', label: 'Overview' },
  { key: 'members', label: 'Members' },
  { key: 'design', label: 'Design' },
  { key: 'banter', label: 'Reports' },
  { key: 'history', label: 'History' },
]
const PER_PAGE = 50

export function Pool({ id, tab }: { id: string; tab: string }) {
  const pool = useLoad<PoolData>(`/pool/${id}`)
  return (
    <Load of={pool} what="This pool">
      {(d) => {
        const here = TABS.find((t) => t.key === tab) ?? TABS[0]
        return (
          <>
            <Crumbs items={[{ label: 'Home', to: '' }, { label: d.pool.name, to: here.key ? `/pool/${id}` : undefined }, ...(here.key ? [{ label: here.label }] : [])]} />
            <div className="flex flex-wrap items-center gap-4">
              <ModeTile mode={d.pool.mode} big />
              <div className="min-w-0 flex-[1_1_15rem]">
                <h1 className="t-page-title text-ink [overflow-wrap:anywhere]">{d.pool.name}</h1>
                <p className="text-13 text-muted">{[d.pool.competition, d.pool.code, `since ${dateWords(d.created)}`].filter(Boolean).join(' · ')}</p>
              </div>
              <ModeTag mode={d.pool.mode} />
              <StateTag state={d.pool.state} />
            </div>
            <Tabs to={`/pool/${id}`} tabs={TABS} on={here.key} />
            {here.key === '' && <Overview d={d} />}
            {here.key === 'members' && <Members pool={d.pool} />}
            {here.key === 'design' && <Design id={id} name={d.pool.name} archived={d.pool.state === 'archived'} />}
            {here.key === 'banter' && <ReportList poolId={id} waitingHere={d.reports.waiting} />}
            {here.key === 'history' && <LogList path={`/pool/${id}/history`} />}
          </>
        )
      }}
    </Load>
  )
}

function Overview({ d }: { d: PoolData }) {
  const lms = d.pool.mode.leagueMode === 'last_man_standing'
  return (
    <>
      <Stats>
        <Stat label="Run by" value={d.runBy?.name ?? 'Nobody'} sub={d.runBy?.username} to={d.runBy ? `/person/${d.runBy.id}` : undefined} />
        <Stat label="Members" value={d.memberLimit ? `${numberWords(d.pool.members)} of ${numberWords(d.memberLimit)}` : numberWords(d.pool.members)} sub={`${numberWords(d.seenThisWeek)} seen this week`} />
        {d.picks && <Stat label={d.picks.label} value={`${d.picks.done} of ${d.picks.of} picked`} sub={d.picks.closes ? `Closes ${whenWords(d.picks.closes)}` : undefined} />}
        <Stat label="Joining" value={d.joining ? 'Open' : 'Closed'} sub={d.isPrivate ? 'Invite only' : 'Anyone can find it'} />
      </Stats>
      <Columns
        main={
          <>
            <Panel title={lms ? 'Standing' : 'Leaderboard'} aside={d.top.total > d.top.rows.length && <StaffLink to={`/pool/${d.pool.id}/members`} className={`${link} text-13`}>All {numberWords(d.top.total)}</StaffLink>}>
              <MemberTable page={d.top} lms={lms} />
            </Panel>
            {d.reports.waiting > 0 && (
              <Panel title="Needs a look">
                <Rows>
                  <Row to={`/pool/${d.pool.id}/banter`} lead={<span aria-hidden="true" className="size-2 shrink-0 rounded-pill bg-warning-500" />} title={count(d.reports.waiting, 'report')} sub={d.reports.oldest ? whenWords(d.reports.oldest) : undefined} />
                </Rows>
              </Panel>
            )}
            <Notes notes={d.notes} />
          </>
        }
        side={
          <>
          <Panel title="Setup">
            <Facts>
              {d.season && <Fact label="Season">{d.season}</Fact>}
              {d.startsFrom !== null && <Fact label="Starts from">Matchweek {d.startsFrom}</Fact>}
              {d.scoring && <Fact label={d.scoring.label}><span className="t-num">{d.scoring.value}</span></Fact>}
              <Fact label="Crew">{d.crew ?? 'None'}</Fact>
            </Facts>
          </Panel>
          <PoolActions d={d} />
          </>
        }
      />
    </>
  )
}

function MemberTable({ page, lms, pool }: { page: MemberPage; lms: boolean; /** Given: each row can be acted on. */ pool?: PoolLite }) {
  if (page.rows.length === 0) return <Empty>No members</Empty>
  const week = page.week !== null
  const heads = [{ label: 'Member' }, { label: 'Role' }, ...(week ? [{ label: page.week! }] : []), ...(lms ? [] : [{ label: 'Points', right: true }]), { label: lms ? 'Standing' : 'Place', right: true }, ...(pool ? [{ label: 'Actions', right: true, hidden: true }] : [])]
  return <Table heads={heads} rows={page.rows.map((r) => ({ key: r.key, cells: [...memberCells(r, week, lms), ...(pool ? [<MemberMenu key="a" r={r} pool={pool} />] : [])] }))} />
}

function memberCells(r: MemberRow, week: boolean, lms: boolean) {
  const short = r.picks && r.picks.made < r.picks.total
  return [
    <span key="m" className="flex items-center gap-3">
      <Face person={r.person} size={32} />
      <span className="flex min-w-0 flex-col">
        <StaffLink to={r.entryId ? `/entry/${r.entryId}` : `/person/${r.person.id}`} className="font-bold text-ink hover:underline [overflow-wrap:anywhere]">{r.person.name}</StaffLink>
        <span className="text-13 text-muted">{[r.person.username, r.entryName].filter(Boolean).join(' · ')}</span>
      </span>
    </span>,
    !r.runs ? 'Member' : r.owner ? 'Runs it' : 'Admin',
    ...(week ? [r.picks ? <span key="w" className={short ? 'text-warning-700' : undefined}>{r.picks.made} of {r.picks.total}</span> : ''] : []),
    ...(lms ? [] : [r.points === null ? '' : <span key="n" className="t-num">{numberWords(r.points)}</span>]),
    r.entryId === null ? 'No entry' : r.place?.kind === 'place' ? ordinal(r.place.rank) : placeWords(r.place),
  ]
}

function Members({ pool }: { pool: PoolLite }) {
  const boss = useIsSuper()
  const [page, setPage] = useState(0)
  const members = useLoad<MemberPage>(`/pool/${pool.id}/members?page=${page}`)
  return (
    <Panel title="Members">
      <Load of={members}>
        {(m) => (
          <>
            <MemberTable page={m} lms={pool.mode.leagueMode === 'last_man_standing'} pool={boss ? pool : undefined} />
            {m.total > PER_PAGE && (
              <div className="flex items-center justify-between gap-3 border-t border-border-subtle px-4 py-4 sm:px-6">
                <span className="text-13 text-muted">{page * PER_PAGE + 1}–{Math.min(m.total, (page + 1) * PER_PAGE)} of {numberWords(m.total)}</span>
                <span className="flex gap-2">
                  <Button variant="gray" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                  <Button variant="gray" size="sm" disabled={(page + 1) * PER_PAGE >= m.total} onClick={() => setPage(page + 1)}>Next</Button>
                </span>
              </div>
            )}
          </>
        )}
      </Load>
    </Panel>
  )
}

const PAGE = { on: ['On', 'green'], off: ['Off', 'gray'], taken_down: ['Taken down', 'red'] } as const

function Design({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const { base } = useStaff()
  const router = useRouter()
  const boss = useIsSuper()
  const [page, setPage] = useState<'off' | 'back' | null>(null)
  const design = useLoad<PoolDesign>(`/pool/${id}/design`)
  return (
    <Load of={design}>
      {(d) => {
        const look = d.color ? designLook(d.color, d.accent) : null
        return (
          <Columns
            main={
              <Panel title="Design">
                {look && d.color ? (
                  <div className="px-4 pb-5 sm:px-6">
                    <div className="flex items-center gap-4 rounded-control p-6" style={{ background: designHeaderGradient(d.color, d.accent), color: look.words }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- the pool's own uploaded logo */}
                      {d.logo ? <img src={d.logo} alt="" className="size-14 rounded-chip object-cover" /> : d.emoji && <span aria-hidden="true" className="text-4xl">{d.emoji}</span>}
                      <span className="text-2xl font-black [overflow-wrap:anywhere]">{d.name || name}</span>
                    </div>
                  </div>
                ) : (
                  <Empty>No design of its own</Empty>
                )}
              </Panel>
            }
            side={
              <>
              <Panel title="Landing page" aside={<Badge variant={PAGE[d.page][1]}>{PAGE[d.page][0]}</Badge>}>
                <Facts>
                  <Fact label="Address">{d.address ? d.page === 'on' ? <a href={d.address} target="_blank" rel="noreferrer" className={link}>{d.address}</a> : d.address : 'None'}</Fact>
                  <Fact label="Design changed">{d.changed ? `${whenWords(d.changed.at)}${d.changed.by ? ` by ${d.changed.by}` : ''}` : 'Not yet'}</Fact>
                </Facts>
              </Panel>
              <Actions
                items={[
                  boss && !archived && { label: 'Open the design', open: () => router.push(`${base}/pool/${id}/customize`) },
                  d.page === 'on' && { label: 'Turn page off', danger: true, open: () => setPage('off') },
                  d.page === 'taken_down' && { label: 'Put page back', open: () => setPage('back') },
                ]}
              />
              {page === 'off' && <PageOff poolId={id} onClose={() => setPage(null)} />}
              {page === 'back' && <PageBack poolId={id} onClose={() => setPage(null)} />}
              </>
            }
          />
        )
      }}
    </Load>
  )
}
