'use client'

// The admin's switch for Showdown chips. It is not part of the page's Save: turning it tells every member, so
// it has its own confirm and its own route (/api/pools/:id/chips).
//
// ⚠ THIS DECIDES NOTHING. When chips start and when it is too late to undo come from the database (239), read
// when the card appears and again when the sheet opens. The words are lib/league/duelChips.ts's, shared with
// the app.

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { ChipArt } from '@/components/showdown/ChipArt'
import { Card } from '@/components/ui/Card'
import { DetailRow } from '@/components/ui/DetailCard'
import { Icon } from '@/components/ui/Icon'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { CHIP_ORDER, chipsSwitch, chipsTurned, type ChipsAnswer, type ChipsSwitch } from '@/lib/league/duelChips'

async function readSwitch(url: string): Promise<ChipsSwitch | null> {
  const res = await fetch(url, { cache: 'no-store' }).catch(() => null)
  return res?.ok ? await res.json().catch(() => null) as ChipsSwitch | null : null
}

export function ChipsSettingCard({ poolId, from, onChange }: {
  poolId: string
  /** The first matchweek with chips, as the page knows it. */
  from: number | null
  onChange: (from: number | null) => void
}) {
  const router = useRouter()
  const { showToast } = useToast()
  const [state, setState] = useState<ChipsSwitch | null>(null)
  const [failed, setFailed] = useState(false)
  const [asking, setAsking] = useState<'on' | 'off' | null>(null)
  const url = `/api/pools/${poolId}/chips`

  const take = (next: ChipsSwitch | null) => {
    if (next) setState(next)
    setFailed(!next)
  }
  useEffect(() => {
    let gone = false
    void readSwitch(url).then((next) => { if (!gone) take(next) })
    return () => { gone = true }
  }, [url])

  const turn = async (on: boolean): Promise<string | null> => {
    const res = await fetch(url, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ on }),
    }).catch(() => null)
    const answer = res ? await res.json().catch(() => null) as ChipsAnswer | null : null
    if (answer?.chips) {
      setState(answer.chips)
      onChange(answer.chips.from)
    } else {
      take(await readSwitch(url))
    }
    const { close, say } = chipsTurned(answer)
    if (!close) return say
    if (say) showToast(say, 'error')
    // The Duel tab and the rules read the pool's chips from the server.
    router.refresh()
    return null
  }

  const on = state ? chipsSwitch(state).on : from !== null
  // Read again as the sheet opened: if a draw has opened since, there is nothing left to ask.
  const askable = state !== null && !chipsSwitch(state).disabled
  const matchweek = asking === 'on' ? state?.next : state?.from
  return (
    <>
      <Card padding="sm">
        <h3 className="t-section-header text-ink pb-3 mb-4 border-b border-border-subtle">Chips</h3>
        <ChipsSwitchRow on={on} state={state} failed={failed} onPress={() => {
          setAsking(on ? 'off' : 'on')
          void readSwitch(url).then(take)
        }} />
      </Card>
      {asking && askable && matchweek != null && (
        <ChipsConfirmSheet
          turningOn={asking === 'on'} matchweek={matchweek}
          onConfirm={() => turn(asking === 'on')} onClose={() => setAsking(null)}
        />
      )}
    </>
  )
}

/** The three badges, where the switch stands, and the switch. */
export function ChipsSwitchRow({ on, state, failed, onPress }: {
  on: boolean
  /** Null until it has been read. */
  state: ChipsSwitch | null
  failed: boolean
  onPress: () => void
}) {
  const row = state && chipsSwitch(state)
  const disabled = row?.disabled ?? true
  return (
    <div className="flex items-center gap-3 py-1">
      <div className="flex -space-x-2 shrink-0">{CHIP_ORDER.map((chip) => <ChipArt key={chip} chip={chip} size={40} />)}</div>
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="t-card-title text-ink">Three chips each half</span>
        <span className="t-detail text-muted">{row?.line ?? (failed ? 'Could not load' : ' ')}</span>
      </div>
      <button
        type="button" role="switch" aria-checked={on} aria-label="Chips" disabled={disabled} onClick={onPress}
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-pill transition-colors after:absolute after:-inset-3
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40
                    ${on ? 'bg-primary-600' : 'bg-silver'} ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
      >
        <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-pill bg-white shadow-card transition-transform ${on ? 'translate-x-4' : ''}`} />
      </button>
    </div>
  )
}

/** Asked before either change, because both are told to every member. */
export function ChipsConfirmSheet({ turningOn, matchweek, onConfirm, onClose }: {
  turningOn: boolean
  matchweek: number
  /** Resolves to null when there is nothing left to ask, or to the line saying what went wrong. */
  onConfirm: () => Promise<string | null>
  onClose: () => void
}) {
  const [waiting, setWaiting] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const confirm = async () => {
    setWaiting(true)
    setWrong(null)
    const line = await onConfirm()
    setWaiting(false)
    if (line === null) onClose()
    else setWrong(line)
  }
  const rows: Array<[string, string]> = [
    ...(turningOn ? [
      ['Starts', `Matchweek ${matchweek}`],
      ['Can be turned off until', `Matchweek ${matchweek}’s draw opens`],
    ] as Array<[string, string]> : []),
    ['Members told by', 'Push and email'],
  ]
  return (
    <Modal isOpen onClose={onClose} size="sm" titleId="chips-switch">
      <div className="px-5 sm:px-6 pt-5 pb-4 flex items-center justify-between gap-3">
        <h2 id="chips-switch" className="t-section-header text-ink">{turningOn ? 'Turn on chips' : 'Turn off chips'}</h2>
        <button type="button" onClick={onClose} aria-label="Close"
          className="p-1.5 -mr-1.5 text-muted hover:text-ink hover:bg-mist rounded-pill transition-colors
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40">
          <Icon name="xmark" size={18} weight="semibold" />
        </button>
      </div>
      <div className="px-5 sm:px-6 divide-y divide-border-default border-t border-border-default">
        {rows.map(([label, value]) => (
          <DetailRow key={label} label={label}><b className="t-body font-bold text-ink">{value}</b></DetailRow>
        ))}
      </div>
      <div className="px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-border-default">
        <button type="button" disabled={waiting} aria-busy={waiting} onClick={confirm}
          className="w-full rounded-pill bg-primary-fill text-on-primary t-caption px-6 py-3.5 disabled:opacity-40">
          {turningOn ? 'Turn on and tell members' : 'Turn off and tell members'}
        </button>
        {wrong && <p role="alert" className="t-body text-ink font-bold text-center mt-3">{wrong}</p>}
      </div>
    </Modal>
  )
}
