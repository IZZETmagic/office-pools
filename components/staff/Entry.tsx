'use client'

import { useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import type { EntryData, PickRow } from '@/lib/staff/types'
import { count, numberWords, placeWords, whenWords } from '@/lib/staff/words'
import { StaffLink, useLoad } from './data'
import { EntryActions } from './EntryActions'
import { Columns, Crumbs, Empty, Face, Fact, Facts, link, Load, ModeTag, Panel, Pills, Row, Rows, Stat, Stats, Table, type Head } from './parts'
import { closesWords, picksWords } from './Person'

const HEADS: Record<EntryData['rowsAre'], Head[]> = {
  matches: [{ label: 'Match' }, { label: 'Pick' }, { label: 'Score' }, { label: 'Result' }, { label: 'Points', right: true }],
  rounds: [{ label: 'Matchweek' }, { label: 'Pick' }, { label: 'Round' }, { label: 'Result' }],
  table: [{ label: 'Club' }, { label: 'Predicted' }, { label: 'Now' }, { label: 'Result' }, { label: 'Points', right: true }],
  knockout: [{ label: 'Match' }, { label: 'Pick' }, { label: 'Winner' }, { label: 'Result' }],
}
const TONE = { exact: 'blue', good: 'green', miss: 'gray', none: 'gray' } as const

export function Entry({ id }: { id: string }) {
  const [week, setWeek] = useState<string | null>(null)
  const entry = useLoad<EntryData>(`/entry/${id}${week ? `?week=${encodeURIComponent(week)}` : ''}`)
  // Changing week keeps the page up while the next one loads
  const [last, setLast] = useState<EntryData | null>(null)
  if (entry.data && entry.data !== last) setLast(entry.data)
  const d = entry.data ?? (entry.error ? null : last)
  return (
    <Load of={{ ...entry, data: d }} what="This entry">
      {(e) => <Shown e={e} week={week ?? e.week} onWeek={setWeek} waiting={!entry.data} />}
    </Load>
  )
}

function Shown({ e, week, onWeek, waiting }: { e: EntryData; week: string | null; onWeek: (w: string) => void; waiting: boolean }) {
  const lms = e.pool.mode.leagueMode === 'last_man_standing'
  const played = e.rows.filter((r) => /\d–\d/.test(r.score)).length
  const scored = e.rows.reduce((n, r) => n + (r.points ?? 0), 0)
  const label = e.weeks.find((w) => w.key === e.week)?.label
  const parts = [
    e.pool.mode.leagueMode !== 'table' && `Matches ${numberWords(e.points.matches)}`,
    e.points.duels !== null && `Duels ${numberWords(e.points.duels)}`,
    e.points.bonus !== 0 && `Bonus ${numberWords(e.points.bonus)}`,
    e.points.adjusted !== 0 && `Adjusted ${numberWords(e.points.adjusted)}`,
  ].filter(Boolean)
  return (
    <>
      <Crumbs items={[{ label: 'Home', to: '' }, { label: e.person.name, to: `/person/${e.person.id}` }, { label: 'Pools', to: `/person/${e.person.id}/pools` }, { label: e.pool.name }]} />
      <div className="flex flex-wrap items-center gap-4">
        <Face person={e.person} size={56} />
        <div className="min-w-0 flex-[1_1_15rem]">
          <h1 className="t-page-title text-ink [overflow-wrap:anywhere]">{e.person.name}</h1>
          <p className="flex flex-wrap items-center gap-x-2 text-13 text-muted">
            <span className="font-bold text-ink [overflow-wrap:anywhere]">{e.entryName ? `${e.pool.name} · ${e.entryName}` : e.pool.name}</span>
            <StaffLink to={`/pool/${e.pool.id}`} className={link}>Open the pool</StaffLink>
            {e.others.map((o) => <StaffLink key={o.entryId} to={`/entry/${o.entryId}`} className={link}>{o.entryName}</StaffLink>)}
          </p>
        </div>
        <ModeTag mode={e.pool.mode} />
        {e.runs && <Badge>Runs it</Badge>}
      </div>
      {e.retired && <Alert variant="warning" className="">This entry was removed from the pool.</Alert>}
      <Stats>
        <Stat label={lms ? 'Standing' : 'Place'} value={placeWords(e.place)} sub={e.place?.kind === 'lms' && e.place.roundsWon ? `Won ${count(e.place.roundsWon, 'round')}` : undefined} />
        {!lms && <Stat label="Points" number value={numberWords(e.points.total)} sub={parts.join(' · ')} />}
        {e.rowsAre === 'matches' && e.shown && label && <Stat label={label} number value={numberWords(scored)} sub={`${played} of ${e.rows.length} played`} />}
        {e.picks && <Stat label={e.picks.label} value={picksWords(e.picks)} sub={closesWords(e.picks)} warn={e.picks.owed} />}
      </Stats>
      {e.weeks.length > 0 && <Pills label="Matchweek" options={e.weeks} value={week} onPick={onWeek} />}
      <Columns
        main={
          <div aria-busy={waiting} className={waiting ? 'opacity-60' : undefined}>
            <Panel title={lms ? 'Picks' : 'Picks and points'} aside={!e.shown && e.rowsAre !== 'rounds' && <Badge variant="gray">Hidden until the deadline</Badge>}>
              {e.rows.length ? <Table heads={HEADS[e.rowsAre]} rows={e.rows.map((r) => ({ key: r.key, cells: cells(r, e.rowsAre) }))} /> : <Empty>{e.shown ? 'No picks' : e.picks ? picksWords(e.picks) : 'Nothing to show yet'}</Empty>}
            </Panel>
          </div>
        }
        side={
          <>
            {e.bonuses.length > 0 && (
              <Panel title="Bonus points">
                <Facts>{e.bonuses.map((b) => <Fact key={b.label} label={`${b.label} · ${b.count}`}><span className="t-num">{numberWords(b.points)}</span></Fact>)}</Facts>
              </Panel>
            )}
            {!lms && (
              <Panel title="Adjustments">
                {e.adjustments.length ? (
                  <Rows>{e.adjustments.map((a) => <Row key={a.at} title={`${a.amount > 0 ? '+' : a.amount < 0 ? '−' : ''}${count(Math.abs(a.amount), 'point')}`} sub={[a.by, whenWords(a.at), a.reason].filter(Boolean).join(' · ')} />)}</Rows>
                ) : (
                  <Empty>None</Empty>
                )}
              </Panel>
            )}
            <EntryActions e={e} />
          </>
        }
      />
    </>
  )
}

function cells(r: PickRow, as: EntryData['rowsAre']) {
  const missing = r.pick === 'Missing' || r.pick === 'No pick'
  const all = [
    <span key="m" className="font-bold">{r.match}</span>,
    <span key="p" className={missing ? 'text-warning-700' : /^\d/.test(r.pick) ? 't-num' : undefined}>{r.pick}</span>,
    r.score && <span key="s" className={/^\d/.test(r.score) ? 't-num' : 'text-muted'}>{r.score}</span>,
    r.result ? <Badge key="r" variant={TONE[r.result.tone]}>{r.result.label}</Badge> : '',
    r.points === null ? '' : <span key="n" className="t-num">{numberWords(r.points)}</span>,
  ]
  return all.slice(0, HEADS[as].length)
}
