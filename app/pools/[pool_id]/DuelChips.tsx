'use client'

// Showdown's three chips on the Duel tab: the card, the sheet each one opens, and who played what.
//
// ⚠ THIS DECIDES NOTHING. What a chip says and whether it can be activated come from
// `lib/league/duelChips.ts`, which the app shares, and the database has the last word on every activation.

import { useState } from 'react'

import { PersonFace, type FacePerson } from '@/components/avatar/PersonFace'
import { Card } from '@/components/ui/Card'
import { Countdown } from '@/components/ui/Countdown'
import { DetailRow } from '@/components/ui/DetailCard'
import { Icon } from '@/components/ui/Icon'
import { Modal } from '@/components/ui/Modal'
import { ChipArt } from '@/components/showdown/ChipArt'
import {
  CHIP_EFFECTS, CHIP_NAMES, chipButton, chipMarkLabel, type ChipKey, type ChipMark, type ChipTile, type chipCard,
  type opponentsCard, type playedLines,
} from '@/lib/league/duelChips'
import type { MatchweekFixture } from './PoolDetail'
import { Crest } from './TeamSheet'

type Match = Pick<MatchweekFixture,
  'number' | 'homeName' | 'awayName' | 'homeAbbr' | 'awayAbbr' | 'homeCrest' | 'awayCrest'>
type Taken = { fixture: number; by: string } | null

/** `EVE v AST` reads as figures do; `Came back` and a name read as words. */
const isFigure = (value: string) => /\d| v /.test(value)

/** The chips on this duel, first in the tab: theirs before the matches, both once picks have closed. */
export function PlayedChips({ lines }: { lines: ReturnType<typeof playedLines> }) {
  if (lines.length === 0) return null
  return (
    <Card padding="none" className="overflow-hidden">
      {lines.map(({ who, chip, value }, i) => (
        <div key={i} className={`flex items-center gap-3 px-4 sm:px-5 py-3 ${i > 0 ? 'border-t border-border-default' : ''}`}>
          <ChipArt chip={chip} size={40} />
          <p className="t-body text-ink min-w-0 flex-1">
            <b className="font-bold">{who}</b> played {CHIP_NAMES[chip]}
          </p>
          {value && (
            <span className={`text-ink shrink-0 ${isFigure(value) ? 't-num t-num-extrabold text-xs sm:text-sm' : 't-body font-bold'}`}>
              {value}
            </span>
          )}
        </div>
      ))}
    </Card>
  )
}

const STATE_WORDS: Record<ChipTile['state'], string> = {
  ready: '', active: ', active', used: ', used', idle: ', not available',
}
const TILE_LOOK: Record<ChipTile['state'], string> = {
  ready: 'bg-surface-tertiary border-border-default hover:border-primary-500 active:border-primary-500',
  active: 'bg-accent-50 border-gold',
  used: 'border-transparent',
  idle: 'border-transparent',
}

/**
 * *Your chips*: the three side by side. Nothing is activated here; each one opens its sheet.
 *
 * ⚠ THE SHEET OUTLIVES THE CARD. The card leaves the page when picks lock, and somebody may have a sheet open
 * at that moment. It stays, and says so.
 */
export function YourChips({ card, lockAt, fixtures, taken, onOpen, onActivate }: {
  card: ReturnType<typeof chipCard>
  /** When picks lock, for the sheet's clock. */
  lockAt: string | null
  fixtures: Match[]
  taken: Taken
  /** A sheet has been opened: the moment to check nothing has moved. */
  onOpen: () => void
  /** Resolves to null when the chip was activated, or to the line saying why not. */
  onActivate: (chip: ChipKey, fixtureNumber: number | null) => Promise<string | null>
}) {
  const [opened, setOpened] = useState<ChipTile | null>(null)
  if (!card && !opened) return null
  const tile = opened && (card?.tiles.find((t) => t.chip === opened.chip) ?? opened)

  return (
    <div>
      {card && (
        <Card padding="none" className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-5 pb-4">
            <p className="t-card-title text-ink">Your chips</p>
            <span className={`t-caption ${card.warn ? 'text-amber-text' : 'text-muted'}`}>{card.meta}</span>
          </div>
          <ul className="grid grid-cols-3 gap-2 sm:gap-3 px-3 sm:px-5 pb-4 sm:pb-5">
            {card.tiles.map((t) => {
              const lit = t.state === 'ready' || t.state === 'active'
              const badge = t.state === 'active' ? 'Active' : t.state === 'used' ? 'Used' : null
              return (
                <li key={t.chip} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => { setOpened(t); onOpen() }}
                    aria-haspopup="dialog"
                    aria-label={`${CHIP_NAMES[t.chip]}${STATE_WORDS[t.state]}`}
                    className={`w-full h-full rounded-2xl border px-1 pt-3.5 pb-3 flex flex-col items-center gap-2.5
                                transition-colors focus-visible:outline-none focus-visible:ring-2
                                focus-visible:ring-primary-600/40 ${TILE_LOOK[t.state]}`}
                  >
                    <span className="relative">
                      <span className={lit ? '' : 'block opacity-45 grayscale'}><ChipArt chip={t.chip} size={76} /></span>
                      {badge && (
                        <span className={`absolute left-1/2 -translate-x-1/2 -bottom-1.5 t-caption rounded-pill px-2.5 py-1
                                          ${t.state === 'active' ? 'bg-gold text-midnight' : 'bg-silver text-ink'}`}>
                          {badge}
                        </span>
                      )}
                    </span>
                    <span className={`font-bold text-xs sm:text-sm leading-4 sm:leading-5 text-center ${lit ? 'text-ink' : 'text-muted'}`}>
                      {CHIP_NAMES[t.chip]}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      {tile && (
        <ChipSheet
          tile={tile} fixtures={fixtures} taken={taken}
          // No card means picks have closed, whatever this device's clock says.
          lockAt={card ? lockAt : null}
          onActivate={(n) => onActivate(tile.chip, n)}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  )
}

/**
 * *Opponents' chips*: each player's own three in their row. Lit is theirs to play, grey with its matchweek is used,
 * and gold is on this week's duel. Nothing here is pressed.
 */
export function OpponentsChips({ card, names, people }: {
  card: NonNullable<ReturnType<typeof opponentsCard>>
  names: Map<string, string>
  people: Map<string, FacePerson>
}) {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-5 pb-3.5">
        <p className="t-card-title text-ink">Opponents’ chips</p>
        <span className={`t-caption ${card.warn ? 'text-amber-text' : 'text-muted'}`}>{card.meta}</span>
      </div>
      <ul>
        {card.rows.map(({ entryId, thisWeek, marks }) => {
          const person = people.get(entryId)
          const name = names.get(entryId) ?? 'Unknown'
          // A tag needs room under its badge. Without one the three sit level with the name.
          const tagged = marks.some((m) => m.state !== 'left')
          return (
            <li key={entryId} className="flex items-center gap-2.5 h-[47px] pl-4 sm:pl-5 pr-2.5 sm:pr-3 border-t border-border-default">
              {person && <PersonFace person={{ ...person, full_name: name }} size={28} />}
              <span className="min-w-0 flex-1">
                <span className="t-body font-bold text-ink block truncate">{name}</span>
                {thisWeek && <span className="t-detail text-muted block -mt-0.5">This week</span>}
              </span>
              <span className="flex shrink-0">
                {marks.map((m) => <Mark key={m.chip} mark={m} tagged={tagged} />)}
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function Mark({ mark, tagged }: { mark: ChipMark; tagged: boolean }) {
  const active = mark.state === 'active'
  return (
    <span role="img" aria-label={chipMarkLabel(mark)} className="relative block w-[46px] h-[46px]">
      <span
        className={`block w-[30px] mx-auto ${tagged ? 'mt-1' : 'mt-2'} ${mark.state === 'used' ? 'opacity-45 grayscale' : ''}`}
        style={active ? { filter: 'drop-shadow(0 0 2px var(--sp-accent)) drop-shadow(0 0 6px var(--sp-accent))' } : undefined}
      >
        <ChipArt chip={mark.chip} size={30} />
      </span>
      {mark.state !== 'left' && (
        <span className={`absolute left-1/2 -translate-x-1/2 bottom-[3px] rounded-pill px-1.5 py-[2px] whitespace-nowrap text-11 leading-none
                          ${active ? 'bg-gold text-midnight font-extrabold' : 'bg-silver text-ink t-num t-num-extrabold'}`}>
          {active ? 'Active' : `MW${mark.matchweek}`}
        </span>
      )}
    </span>
  )
}

/** One chip: what it does, and either the button to activate it or the reason there isn't one. */
export function ChipSheet({ tile, fixtures, taken, lockAt, onActivate, onClose }: {
  tile: ChipTile
  fixtures: Match[]
  taken: Taken
  /** Null once picks have locked. */
  lockAt: string | null
  onActivate: (fixtureNumber: number | null) => Promise<string | null>
  onClose: () => void
}) {
  const { chip, why } = tile
  const [picked, setPicked] = useState<number | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)

  const locked = lockAt === null
  const choosing = why === null && chip === 'call' && !locked
  // The opponent can call the match you have just chosen.
  const match = fixtures.find((f) => f.number === picked && f.number !== taken?.fixture)
  const button = chipButton(chip, { locked, match: match ? `${match.homeAbbr} v ${match.awayAbbr}` : null })

  const activate = async () => {
    setWaiting(true)
    setRefused(null)
    const line = await onActivate(chip === 'call' ? match?.number ?? null : null)
    setWaiting(false)
    if (line === null) onClose()
    else setRefused(line)
  }

  return (
    <Modal isOpen onClose={onClose} size="sm" titleId="chip-title">
      <div className={`relative px-6 sm:px-8 pt-6 flex flex-col items-center shrink-0 ${choosing ? 'pb-4' : 'pb-6'}`}>
        <span className={why === null || tile.state === 'active' ? '' : 'opacity-60 grayscale'}>
          <ChipArt chip={chip} size={choosing ? 84 : 120} />
        </span>
        <h2 id="chip-title" className="t-section-header text-ink text-center mt-3">{CHIP_NAMES[chip]}</h2>
        <p className="t-body text-muted text-center mt-2 text-pretty max-w-[20rem]">{CHIP_EFFECTS[chip]}</p>
        <button type="button" onClick={onClose} aria-label="Close"
          className="absolute top-4 right-4 p-1.5 text-muted hover:text-ink hover:bg-mist rounded-pill transition-colors
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40">
          <Icon name="xmark" size={18} weight="semibold" />
        </button>
      </div>

      {choosing && (
        <ul role="radiogroup" aria-label="Match" className="overflow-y-auto min-h-0">
          {fixtures.map((f) => {
            const gone = taken?.fixture === f.number
            const on = match?.number === f.number
            return (
              <li key={f.number} role="presentation" className="border-t border-border-default">
                <button
                  type="button" role="radio" aria-checked={on} disabled={gone}
                  onClick={() => { setPicked(f.number); setRefused(null) }}
                  className={`w-full flex items-center gap-3 px-5 sm:px-6 py-2.5 text-left transition-colors
                              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset
                              focus-visible:ring-primary-600/40
                              ${on ? 'bg-primary-500/12' : gone ? '' : 'hover:bg-mist/50'}`}
                >
                  <span className={`flex items-center gap-2 min-w-0 flex-1 ${gone ? 'opacity-45' : ''}`}>
                    <Crest url={f.homeCrest} name={f.homeName} />
                    <span className="t-body font-bold text-ink">{f.homeAbbr}</span>
                    <span className="t-detail text-muted">v</span>
                    <span className="t-body font-bold text-ink">{f.awayAbbr}</span>
                    <Crest url={f.awayCrest} name={f.awayName} />
                  </span>
                  {gone ? <span className="t-body text-muted">{taken.by} called it</span> : (
                    <span aria-hidden="true"
                      className={`w-5 h-5 rounded-pill grid place-items-center ${on ? 'bg-primary-fill text-on-primary' : 'border-2 border-silver'}`}>
                      {on && <Icon name="checkmark" size={11} weight="bold" />}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="px-5 sm:px-6 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-border-default shrink-0">
        {why ? (
          <DetailRow label={why.label}>
            {why.value && (
              <span className={`text-ink ${tile.state === 'active' ? 't-num t-num-extrabold text-sm' : 't-body font-bold'}`}>
                {why.value}
              </span>
            )}
          </DetailRow>
        ) : (
          <>
            <DetailRow label={locked ? 'Picks are locked' : 'Picks lock in'}>
              {!locked && <span className="t-num t-num-extrabold text-sm text-gold-text"><Countdown to={lockAt} /></span>}
            </DetailRow>
            <button type="button" disabled={!button.ready || waiting} aria-busy={waiting} onClick={activate}
              className="w-full rounded-pill bg-primary-fill text-on-primary t-caption px-6 py-3.5 mt-1.5 disabled:opacity-40">
              {button.label}
            </button>
            {!locked && (
              <p role={refused ? 'alert' : undefined} className={`t-body text-center mt-3 ${refused ? 'text-ink font-bold' : 'text-muted'}`}>
                {refused ?? 'One chip per matchweek. Can’t be taken back.'}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
