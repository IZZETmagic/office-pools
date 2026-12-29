'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import type { HealthData } from '@/lib/staff/health'
import type { HomeData, Me, SearchResult } from '@/lib/staff/types'
import { numberWords, whenWords } from '@/lib/staff/words'
import { Refused, StaffLink, useLoad, useStaff } from './data'
import { Columns, Empty, link, Load, PageHead, Panel, PersonRow, PoolRow, Row, Rows, Stat, Stats } from './parts'

const heading = (what: string, shown: number, total: number) => `${what} · ${total > shown ? `${shown} of ${numberWords(total)}` : total}`

export function Home({ me }: { me: Me }) {
  const { q, setQ } = useStaff()
  const now = new Date()
  const part = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening'
  return (
    <>
      <PageHead title={`Good ${part}, ${me.name.split(' ')[0]}`} sub={now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} />
      <Card padding="none" className="p-4 sm:p-6">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="flex">
          <label className="flex h-[3.25rem] min-w-0 flex-1 items-center gap-2.5 rounded-control border border-transparent bg-mist px-4 text-muted transition-colors focus-within:border-primary-600 focus-within:ring-2 focus-within:ring-primary-600/20">
            <Icon name="magnifyingglass" size={20} className="shrink-0" />
            <span className="sr-only">Find a person or pool</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, email, pool or code"
              autoComplete="off"
              maxLength={100}
              autoFocus
              className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted/80"
            />
          </label>
        </form>
      </Card>
      {q.trim().length < 2 ? <Lately /> : <Results q={q.trim()} />}
    </>
  )
}

function Lately() {
  const { waiting } = useStaff()
  const home = useLoad<HomeData>('/home')
  return (
    <Load of={home}>
      {(d) => (
        <>
        <Stats>
          {!!waiting?.waiting && <Stat label="Reports" value={`${waiting.waiting} waiting`} sub={waiting.oldest && `Oldest ${whenWords(waiting.oldest)}`} warn to="/reports" />}
          <HealthTile />
        </Stats>
        <Columns
          main={
            <Panel title="You opened recently">
              {d.recent.length ? <Rows>{d.recent.map((r) => ('person' in r ? <PersonRow key={r.person.id} person={r.person} /> : <PoolRow key={r.pool.id} pool={r.pool} />))}</Rows> : <Empty>Nothing yet</Empty>}
            </Panel>
          }
          side={
            <Panel title="Lately" aside={<StaffLink to="/activity" className={`${link} text-13`}>Activity log</StaffLink>}>
              {d.lately.length ? <Rows>{d.lately.map((r) => <Row key={r.key} title={r.text} sub={[r.by, r.person && r.person.name !== r.by ? r.person.name : null, r.pool?.name, whenWords(r.at)].filter(Boolean).join(' · ')} />)}</Rows> : <Empty>Nothing yet</Empty>}
            </Panel>
          }
        />
        </>
      )}
    </Load>
  )
}

/** Says nothing until it knows. The page itself says when the check didn't work. */
function HealthTile() {
  const { data } = useLoad<HealthData>('/health')
  if (!data) return null
  const [first, ...more] = data.look
  return <Stat label="System health" value={first ?? 'Working'} sub={more.length ? more.join(' · ') : first ? null : 'Nothing to look at'} warn={!!first} to="/health" />
}

function Results({ q }: { q: string }) {
  const { api, onSignedOut } = useStaff()
  const [got, setGot] = useState<{ q: string; result: SearchResult | null } | null>(null)
  const [turn, setTurn] = useState(0)

  useEffect(() => {
    let current = true
    // Once they pause, not on every letter
    const timer = setTimeout(() => {
      api.search(q).then(
        (result) => current && setGot({ q, result }),
        (e) => {
          if (!current) return
          if (e instanceof Refused && ['signed_out', 'needs_code', 'not_staff'].includes(e.reason)) onSignedOut()
          else setGot({ q, result: null })
        },
      )
    }, 250)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [api, onSignedOut, q, turn])

  // The last results stay up while the next ones come
  const r = got?.result
  if (got && !r)
    return (
      <Card className="flex flex-col items-start gap-3">
        <p role="alert" className="text-muted">The search didn’t work.</p>
        <Button variant="gray" size="sm" onClick={() => setTurn((t) => t + 1)}>Try again</Button>
      </Card>
    )
  if (!got || !r) return <p role="status" className="px-2 text-muted">Searching…</p>
  const waiting = got.q !== q
  return (
    <div aria-busy={waiting} className="flex flex-col gap-5">
      <p role="status" className="sr-only">{waiting ? '' : `${r.poolTotal} pools and ${r.peopleTotal} people`}</p>
      {r.pools.length > 0 && <Panel title={heading('Pools', r.pools.length, r.poolTotal)}><Rows>{r.pools.map((p) => <PoolRow key={p.id} pool={p} />)}</Rows></Panel>}
      {r.people.length > 0 && <Panel title={heading('People', r.people.length, r.peopleTotal)}><Rows>{r.people.map((p) => <PersonRow key={p.id} person={p} />)}</Rows></Panel>}
      {!waiting && r.pools.length + r.people.length === 0 && <Card><p className="text-muted [overflow-wrap:anywhere]">Nothing matches “{q}”.</p></Card>}
    </div>
  )
}
