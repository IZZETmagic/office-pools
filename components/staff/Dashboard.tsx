'use client'

import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { getModeName } from '@/lib/design/poolMode'
import { change, linePoints, PERIODS, share, type DashboardData, type Period, type Tile } from '@/lib/staff/dashboard'
import { numberWords } from '@/lib/staff/words'
import { useLoad } from './data'
import { Empty, Load, PageHead, Panel, Pills } from './parts'

export function Dashboard() {
  const [period, setPeriod] = useState<Period>('30')
  const data = useLoad<DashboardData>(`/dashboard?period=${period}`)
  return (
    <>
      <PageHead title="Dashboard" />
      <Pills<Period> label="Period" options={[...PERIODS]} value={period} onPick={setPeriod} />
      <Load of={data}>{(d) => <Numbers d={d} period={period} />}</Load>
    </>
  )
}

function Numbers({ d, period }: { d: DashboardData; period: Period }) {
  const { tiles, start, admins, seen, picked } = d
  const open = d.games.reduce((sum, g) => sum + g.n, 0)
  const all = seen.web + seen.app
  const pct = share(picked.made, picked.of)
  return (
    <>
      <div className="grid grid-cols-2 gap-3 min-[1000px]:grid-cols-4">
        <Kpi label="Playing" of={tiles.playing} sub="Made a pick" />
        <Kpi label="New" of={tiles.people} sub="Accounts" />
        <Kpi label="New pools" of={tiles.pools} sub={`${numberWords(open)} open now`} />
        <Kpi label="Picks in" value={pct === null ? '—' : `${pct}%`} sub={picked.of ? `${numberWords(picked.made)} of ${numberWords(picked.of)}, last matchweeks` : 'No matchweek yet'} />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 min-[1000px]:grid-cols-2">
        <Bars title="Sign-up to playing" rows={[
          ['Signed up', start.signed, start.signed],
          ['Joined or made a pool', start.joined, start.signed],
          ['Made a pick', start.picked, start.signed],
          // Only those who've had a week to come back
          ...(period === '7' ? [] : [['Back after a week', start.back, start.week] as Bar]),
        ]} />
        <Bars title="Open pools by game" rows={d.games.map((g) => [getModeName(g.predictionMode, g.leagueMode), g.n, open])} />
        <Bars title="World Cup pool admins" rows={[['Ran a World Cup pool', admins.ran, admins.ran], ['Back since the final', admins.seen, admins.ran], ['Run a league pool', admins.league, admins.ran]]} />
        <Bars title="Where people were last" rows={[['Website', seen.web, all], ['App', seen.app, all]]} />
      </div>
    </>
  )
}

function Kpi({ label, of, value, sub }: { label: string; of?: Tile; value?: ReactNode; sub: string }) {
  const c = of && change(of)
  return (
    <Card padding="sm" className="flex h-full flex-col gap-1.5">
      <span className="flex min-h-6 items-center justify-between gap-2">
        <span className="t-caption text-muted">{label}</span>
        {c && <Badge variant={c.words === 'Same' ? 'gray' : c.up ? 'green' : 'red'}>{c.words}<span className="sr-only"> than the period before</span></Badge>}
      </span>
      <span className="t-num t-num-extrabold text-[1.375rem] leading-7 text-ink">{of ? numberWords(of.n) : value}</span>
      {of && (
        <svg viewBox="0 0 120 28" preserveAspectRatio="none" aria-hidden="true" className="h-7 w-full">
          <polyline fill="none" className="stroke-primary-600" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" points={linePoints(of.line)} />
        </svg>
      )}
      <span className="text-13 leading-[1.125rem] text-muted">{sub}</span>
    </Card>
  )
}

/** What it is, how many, and out of how many. */
type Bar = [string, number, number]
function Bars({ title, rows }: { title: string; rows: Bar[] }) {
  if (!rows.some(([, , of]) => of > 0)) return <Panel title={title}><Empty>Nobody yet</Empty></Panel>
  return (
    <Panel title={title}>
      <ul className="flex flex-col gap-3.5 px-4 pb-5 sm:px-6">
        {rows.map(([what, n, of]) => (
          <li key={what} className="flex flex-col gap-1.5">
            <span className="flex justify-between gap-3">
              <span className="font-bold text-ink">{what}</span>
              <span className="t-num shrink-0 text-muted"><span className="font-bold text-ink">{numberWords(n)}</span>{share(n, of) !== null && ` · ${share(n, of)}%`}</span>
            </span>
            <span aria-hidden="true" className="h-2 overflow-hidden rounded-pill bg-mist"><span className="block h-full rounded-pill bg-primary-600" style={{ width: `${share(n, of) ?? 0}%` }} /></span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
