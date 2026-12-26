'use client'

// =============================================================
// FORM — a league pool's season, for one member (Pick'em and Showdown)
// =============================================================
// The four cards Ryan picked on 5 Oct 2026, plus the pool's picks (25 Dec 2026). Order on a phone, and
// down then across on desktop: Last 5 · Season · Weekly points · Where you've sat · Every pick ·
// You and the pool · Trophies.
//
// ⚠ LABELS AND VALUES, NO SENTENCES (Ryan, 2026-12-20). The October mockup explained each chart in words;
// these say what a number is and stop.
//
// ⚠ A MISS IS GREY HERE, NOT RED. The form dots elsewhere show five results; this shows a season, and
// most of anybody's season is misses. A wall of red is the one thing this card must not be.
// =============================================================

import { useState } from 'react'

import { AwardSheet, MetalTag } from '@/components/trophies/AwardSheet'
import { TrophyArt } from '@/components/trophies/TrophyArt'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import { ordinal } from '@/lib/crews/words'
import { tierChipClass } from '@/lib/design/formDots'
import {
  pct,
  tally,
  type DuelResult,
  type FormFixture,
  type FormWeek,
  type LeagueForm,
  type PickResult,
  type PickSide,
  type SideFilter,
} from '@/lib/league/formTab'
import type { FormTopDog, FormTrophies, FormTrophy } from '@/lib/league/trophies'
import { formatNumber } from '@/lib/format'

/** How many weeks "Every pick" opens with. A full season is 38 rows. */
const RECENT_WEEKS = 5

// ---------------------------------------------------------------- pieces

/** "MW 17", with the live dot while that week is still being played. */
function WeekName({ week }: { week: FormWeek }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      MW {week.matchweek}
      {week.live ? (
        <>
          <span className="h-1.5 w-1.5 shrink-0 rounded-pill bg-danger-500 motion-safe:animate-pulse" aria-hidden />
          <span className="sr-only">, in play</span>
        </>
      ) : null}
    </span>
  )
}

/** Nobody to finish ahead of, or to be compared with. */
const alone = (form: LeagueForm) => form.field < 2

function FormCard({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
        <h2 className="t-card-title text-ink">{title}</h2>
        {aside ? <div className="shrink-0 text-13 font-semibold text-muted">{aside}</div> : null}
      </div>
      <div className="px-4 pb-4 sm:px-5 sm:pb-5">{children}</div>
    </Card>
  )
}

function Tile({ value, label, gold }: { value: string; label: string; gold?: boolean }) {
  return (
    <div className="min-w-0 rounded-chip bg-surface-tertiary px-3 py-3">
      <p className={`t-num t-num-extrabold truncate text-18 ${gold ? 'text-gold-text' : 'text-ink'}`}>{value}</p>
      <p className="mt-0.5 text-12 font-medium leading-tight text-muted">{label}</p>
    </div>
  )
}

const DUEL_COLOUR: Record<DuelResult, string> = {
  won: 'var(--sp-duel-won)',
  tied: 'var(--sp-duel-tied)',
  lost: 'var(--danger-600)',
  bye: 'var(--sp-tier-none)',
  live: 'var(--sp-tier-none)',
}
const DUEL_TEXT: Record<DuelResult, string> = {
  won: 'text-green-text',
  tied: 'text-amber-text',
  lost: 'text-red-text',
  bye: 'text-muted',
  live: 'text-muted',
}
const DUEL_LETTER: Record<DuelResult, string> = { won: 'W', tied: 'D', lost: 'L', bye: 'Bye', live: 'Live' }
const DUEL_WORD: Record<DuelResult, string> = { won: 'Beat', tied: 'Drew with', lost: 'Lost to', bye: 'Bye', live: 'Playing' }

const duelTint = (r: DuelResult) => `color-mix(in srgb, ${DUEL_COLOUR[r]} 14%, transparent)`

// ---------------------------------------------------------------- 1. Last 5

function LastFiveCard({ form }: { form: LeagueForm }) {
  const weeks = form.weeks.slice(-5)
  const points = weeks.reduce((sum, w) => sum + w.points, 0)
  return (
    <FormCard title="Last 5" aside={form.rank && !alone(form) ? `${ordinal(form.rank)} of ${form.field}` : null}>
      <p className="flex items-baseline gap-2">
        <span className="t-num t-num-black text-4xl text-ink">{formatNumber(points)}</span>
        <span className="text-13 font-semibold text-muted">points</span>
      </p>
      <ol className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-2">
        {weeks.map((w) => {
          const duel = form.mode === 'showdown' ? w.duel : null
          const placed = !duel && !alone(form)
          // Gold is for a week won, so not while it is still being played.
          const top = placed && w.finish === 1 && !w.live
          const one = tally([w])
          return (
            <li
              key={w.matchweek}
              className={`flex flex-col items-center gap-1 rounded-chip px-1 py-2.5 ${duel || top ? '' : 'bg-surface-tertiary'}`}
              style={
                duel
                  ? { background: duelTint(duel.result) }
                  : top
                    ? { background: 'color-mix(in srgb, var(--sp-accent) 16%, transparent)' }
                    : undefined
              }
            >
              <span className={`t-num t-num-extrabold text-16 ${top ? 'text-gold-text' : 'text-ink'}`}>
                {placed ? (w.finish ? ordinal(w.finish) : '–') : formatNumber(w.points)}
              </span>
              {duel ? (
                <span className={`text-12 font-bold ${DUEL_TEXT[duel.result]}`}>{DUEL_LETTER[duel.result]}</span>
              ) : (
                <span className="t-num t-num-medium text-12 text-muted">{placed ? formatNumber(w.points) : one.made ? `${one.right}/${one.made}` : '–'}</span>
              )}
              <span className="text-11 font-semibold text-muted"><WeekName week={w} /></span>
            </li>
          )
        })}
      </ol>
    </FormCard>
  )
}

// ---------------------------------------------------------------- 2. Season

function SeasonCard({ form }: { form: LeagueForm }) {
  const all = tally(form.weeks)
  const rate = pct(all.right, all.made)
  // Three each, and nothing the cards below already say: "Every pick" carries the count for Showdown.
  const tiles =
    form.mode === 'showdown'
      ? [
          { value: formatNumber(form.season.total), label: 'Total' },
          { value: formatNumber(form.season.picks), label: 'Picks' },
          { value: formatNumber(form.season.duels), label: `Duels ${duelRecord(form.weeks)}` },
        ]
      : [
          { value: formatNumber(form.season.total), label: 'Total' },
          form.depth === 'results'
            ? { value: `${all.right}/${all.made}`, label: 'Right' }
            : { value: String(all.exact), label: 'Exact scores' },
          { value: rate == null ? '–' : `${rate}%`, label: 'Hit rate' },
        ]
  return (
    <FormCard title="Season" aside={`${form.weeks.length} of ${form.totalWeeks} weeks`}>
      <div className="grid grid-cols-3 gap-2">
        {tiles.map((t) => (
          <Tile key={t.label} {...t} />
        ))}
      </div>
    </FormCard>
  )
}

function duelRecord(weeks: FormWeek[]): string {
  const n = (r: DuelResult) => weeks.filter((w) => w.duel?.result === r).length
  // Word joiners, so a narrow tile breaks before the record and never inside it.
  return [n('won'), n('tied'), n('lost')].join('\u2060–\u2060')
}

// ---------------------------------------------------------------- 3. Weekly points

function PointsCard({ form }: { form: LeagueForm }) {
  const last = form.weeks.length - 1
  const [picked, setPicked] = useState<number | null>(null)
  const at = picked ?? last
  const week = form.weeks[at]
  if (!week) return null
  const top = Math.max(1, ...form.weeks.flatMap((w) => [w.points, w.poolPoints]))
  const roomy = form.weeks.length <= 14
  const showdown = form.mode === 'showdown'
  const solo = alone(form)
  return (
    <FormCard
      title="Weekly points"
      aside={
        <span className="flex items-baseline gap-2.5">
          <span className="text-ink"><WeekName week={week} /></span>
          <span className="text-primary-text">You {formatNumber(week.points)}</span>
          {solo ? null : <span className="text-gold-text">Pool {formatNumber(week.poolPoints)}</span>}
        </span>
      }
    >
      <div className="flex items-stretch gap-[3px] sm:gap-1.5">
        {form.weeks.map((w, i) => (
          <button
            key={w.matchweek}
            type="button"
            onClick={() => setPicked(i)}
            onMouseEnter={() => setPicked(i)}
            aria-pressed={i === at}
            aria-label={`Matchweek ${w.matchweek}: you ${w.points}${solo ? '' : `, pool ${w.poolPoints}`}`}
            className="flex min-w-0 max-w-[44px] flex-1 flex-col items-center gap-1.5"
          >
            <span className="relative block h-28 w-full">
              <span
                className="absolute inset-x-0 bottom-0 rounded-t-tiny bg-primary-fill transition-opacity"
                style={{ height: `${Math.max(2, (w.points / top) * 100)}%`, opacity: i === at ? 1 : 0.45 }}
              />
              {solo ? null : (
                <span
                  className="absolute -inset-x-px h-[3px] rounded-pill bg-gold"
                  style={{ bottom: `calc(${(w.poolPoints / top) * 100}% - 1.5px)` }}
                />
              )}
            </span>
            {showdown && w.duel ? (
              roomy ? (
                <span
                  className={`flex h-5 w-full items-center justify-center rounded-inset text-11 font-bold ${DUEL_TEXT[w.duel.result]}`}
                  style={{ background: duelTint(w.duel.result) }}
                >
                  {w.duel.result === 'bye' || w.duel.result === 'live' ? '–' : DUEL_LETTER[w.duel.result]}
                </span>
              ) : (
                <span className="h-1.5 w-1.5 rounded-pill" style={{ background: DUEL_COLOUR[w.duel.result] }} />
              )
            ) : null}
            <span className={`t-num t-num-medium text-10 ${i === at ? 'text-ink' : 'text-muted'}`}>
              {roomy || i === 0 || i === last || w.matchweek % 5 === 0 ? w.matchweek : ' '}
            </span>
          </button>
        ))}
      </div>
    </FormCard>
  )
}

// ---------------------------------------------------------------- 4. Where you've sat

function RankCard({ form }: { form: LeagueForm }) {
  const weeks = form.weeks.filter((w): w is FormWeek & { rank: number } => w.rank != null)
  if (weeks.length < 2) return null
  const best = Math.min(...weeks.map((w) => w.rank))
  const now = weeks[weeks.length - 1]
  // Somebody can leave, so an old place can be lower than today's last.
  const last = Math.max(form.field, ...weeks.map((w) => w.rank))
  if (last < 2) return null
  const x = (i: number) => (i / (weeks.length - 1)) * 100
  const y = (r: number) => ((r - 1) / (last - 1)) * 100
  return (
    <FormCard
      title="Where you’ve sat"
      aside={
        <span className="flex items-baseline gap-2.5">
          <span>Best {ordinal(best)}</span>
          <span className="text-primary-text">Now {ordinal(now.rank)}</span>
        </span>
      }
    >
      <div className="flex gap-3">
        <div className="flex w-7 shrink-0 flex-col justify-between py-0.5 text-11 font-semibold text-muted">
          <span>1st</span>
          <span>{ordinal(last)}</span>
        </div>
        <div className="relative my-2 h-24 min-w-0 flex-1">
          <span className="absolute inset-x-0 top-0 h-px bg-border-subtle" />
          <span className="absolute inset-x-0 bottom-0 h-px bg-border-subtle" />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <polyline
              points={weeks.map((w, i) => `${x(i)},${y(w.rank)}`).join(' ')}
              fill="none"
              stroke="var(--sp-primary)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 border-surface bg-primary-fill"
            style={{ left: '100%', top: `${y(now.rank)}%` }}
          />
          <span className="sr-only">
            {weeks.map((w) => `Matchweek ${w.matchweek}: ${ordinal(w.rank)}`).join('. ')}
          </span>
        </div>
      </div>
      <div className="flex justify-between pl-10 pt-1">
        <span className="text-11 font-semibold text-muted">MW {weeks[0].matchweek}</span>
        <span className="text-11 font-semibold text-muted">MW {now.matchweek}</span>
      </div>
    </FormCard>
  )
}

// ---------------------------------------------------------------- 5. Every pick

const SQUARE: Record<PickResult, string> = {
  exact: 'bg-tier-exact',
  winner_gd: 'bg-tier-winner-gd',
  winner: 'bg-tier-winner',
  miss: 'bg-muted/30',
  no_pick: 'border border-dashed border-muted/60',
  pending: 'border border-muted/60',
}

const SIDES: { key: SideFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'home', label: 'Home' },
  { key: 'draw', label: 'Draw' },
  { key: 'away', label: 'Away' },
]

/** The week that is open, and its matches once they have loaded. Read only when somebody opens it. */
export type FormOpenWeek = {
  matchweek: number | null
  fixtures: FormFixture[] | null
  failed: boolean
  onOpen: (matchweek: number | null) => void
  onRetry: () => void
}

function EveryPickCard({ form, open }: { form: LeagueForm; open: FormOpenWeek }) {
  const [side, setSide] = useState<SideFilter>('all')
  const [all, setAll] = useState(false)
  const newest = [...form.weeks].reverse()
  const shown = all ? newest : newest.slice(0, RECENT_WEEKS)
  // The same squares across on every row, so they line up and shrink to fit. Ten, or a longer week's own
  // number up to twelve; a week with more than that (18 has happened) runs onto a second line.
  const across = Math.max(10, ...form.weeks.map((w) => w.squares.length).filter((n) => n <= 12))
  const count = tally(form.weeks, side)
  const rate = pct(count.right, count.made)
  const legend: [PickResult, string][] =
    form.depth === 'results'
      ? [['winner', 'Right'], ['miss', 'Miss'], ['no_pick', 'No pick']]
      : [['exact', 'Exact'], ['winner_gd', 'W+GD'], ['winner', 'Winner'], ['miss', 'Miss'], ['no_pick', 'No pick']]
  if (form.weeks.some((w) => w.squares.some((s) => s.result === 'pending'))) legend.push(['pending', 'To play'])
  return (
    <FormCard
      title="Every pick"
      aside={
        <span className="flex items-baseline gap-2.5">
          <span>{count.right} of {count.made} right</span>
          {rate == null ? null : <span className="text-primary-text">{rate}%</span>}
        </span>
      }
    >
      <div className="flex gap-2" role="group" aria-label="Which picks">
        {SIDES.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={side === s.key}
            onClick={() => setSide(s.key)}
            className={`rounded-pill px-3.5 py-2 text-13 font-bold transition-colors ${
              side === s.key ? 'bg-primary-fill text-on-primary' : 'bg-surface-tertiary text-muted hover:text-ink'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <ul className="mt-3">
        {shown.map((w) => {
          const isOpen = open.matchweek === w.matchweek
          return (
            <li key={w.matchweek} className="border-t border-border-subtle first:border-t-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => open.onOpen(isOpen ? null : w.matchweek)}
                className="flex w-full items-center gap-2 py-2.5 text-left"
              >
                <span className="w-13 shrink-0 text-12 font-bold text-muted"><WeekName week={w} /></span>
                <span className="grid min-w-0 flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 24px))` }}>
                  {w.squares.map((s) => (
                    <span
                      key={s.fixture}
                      className={`aspect-square w-full rounded-tiny transition-opacity ${SQUARE[s.result]}`}
                      style={side !== 'all' && s.side !== side ? { opacity: 0.18 } : undefined}
                    />
                  ))}
                </span>
                <span className="t-num t-num-extrabold w-11 shrink-0 text-right text-14 text-ink">{formatNumber(w.points)}</span>
                <Icon name={isOpen ? 'chevron.up' : 'chevron.down'} size={12} weight="semibold" className="shrink-0 text-muted" />
              </button>
              {isOpen ? <WeekPanel week={w} open={open} solo={alone(form)} /> : null}
            </li>
          )
        })}
      </ul>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {legend.map(([r, label]) => (
          <span key={r} className="flex items-center gap-1.5 text-12 font-medium text-muted">
            <span className={`h-2.5 w-2.5 rounded-tiny ${SQUARE[r]}`} />
            {label}
          </span>
        ))}
      </div>

      {newest.length > RECENT_WEEKS ? (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="mt-4 w-full rounded-control bg-surface-tertiary py-3 text-13 font-bold text-ink transition-opacity hover:opacity-80"
        >
          {all ? 'Show fewer' : `Show all ${newest.length} weeks`}
        </button>
      ) : null}
    </FormCard>
  )
}

function Crest({ url }: { url: string | null }) {
  if (!url) return <span className="h-5 w-5 shrink-0" aria-hidden />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" width={20} height={20} className="h-5 w-5 shrink-0 object-contain" />
}

/** An opened week: the duel, then each match over how the pool split on it (home, draw, away). */
function WeekPanel({ week, open, solo }: { week: FormWeek; open: FormOpenWeek; solo: boolean }) {
  const d = week.duel
  const fixtures = open.fixtures ?? []
  // One width for every row, so the pool's bars line up down the week.
  const chip = fixtures.some((f) => f.pick?.score) ? 'w-18' : 'w-13'
  return (
    <div className="mb-3 rounded-chip bg-surface-tertiary px-3 py-3 sm:px-4">
      <div className="flex items-baseline justify-between gap-3">
        {d ? (
          <p className="min-w-0 truncate text-13 font-bold text-ink">
            {DUEL_WORD[d.result]} {d.opponent}
            {d.theirs == null ? null : (
              <span className="t-num t-num-medium ml-2 text-muted">
                {formatNumber(d.yours)}–{formatNumber(d.theirs)}
              </span>
            )}
          </p>
        ) : (
          <p className="text-13 font-bold text-ink">{week.finish ? `${ordinal(week.finish)} that week` : ''}</p>
        )}
        {solo ? null : <p className="shrink-0 text-12 font-semibold text-muted">The pool’s picks</p>}
      </div>
      {open.failed ? (
        <p className="flex items-center justify-between gap-3 py-4 text-13 font-medium text-muted">
          Couldn’t load these matches.
          <button type="button" onClick={open.onRetry} className="shrink-0 font-bold text-primary-text">Try again</button>
        </p>
      ) : null}
      {/* Rows of the real height while they load, so the page below does not jump. */}
      {!open.fixtures && !open.failed ? (
        <ul className="mt-1" aria-busy="true" aria-label="Loading">
          {week.squares.map((s) => (
            <li key={s.fixture} className="border-t border-border-subtle py-2.5 first:border-t-0">
              <span className="block h-5 rounded-inset bg-muted/10 motion-safe:animate-pulse" />
              <span className="mt-2 block h-5 rounded-inset bg-muted/10 motion-safe:animate-pulse" />
            </li>
          ))}
        </ul>
      ) : null}
      <ul className="mt-1">
        {fixtures.map((f) => (
          <li key={f.fixture} className="border-t border-border-subtle py-2.5 first:border-t-0">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-13 font-semibold text-ink">
              <span className="flex min-w-0 items-center gap-1.5">
                <Crest url={f.home.crestUrl} />
                <span className="truncate">{f.home.name}</span>
              </span>
              <span className="t-num t-num-extrabold text-14">
                {f.homeScore == null || f.awayScore == null ? <span className="text-muted">v</span> : `${f.homeScore}–${f.awayScore}`}
              </span>
              <span className="flex min-w-0 items-center justify-end gap-1.5">
                <span className="truncate">{f.away.name}</span>
                <Crest url={f.away.crestUrl} />
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2.5">
              <PoolSplit fixture={f} />
              <span className={`t-num t-num-extrabold ${chip} shrink-0 rounded-pill py-1 text-center text-11 leading-none ${tierChipClass(f.result)}`}>
                {chipText(f)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function chipText(f: FormFixture): string {
  if (!f.pick) return 'No pick'
  if (f.result === 'pending') return f.pick.score ?? '–'
  const points = f.points > 0 ? `+${f.points}` : '0'
  return f.pick.score ? `${f.pick.score}  ${points}` : points
}

const SPLIT: PickSide[] = ['home', 'draw', 'away']

function PoolSplit({ fixture }: { fixture: FormFixture }) {
  const label = SPLIT.map((s) => `${fixture.pool[s]} ${s}`).join(', ')
  return (
    <div
      role="img"
      aria-label={`The pool: ${label}${fixture.pick ? `. You: ${fixture.pick.side}` : ''}`}
      className="flex h-5 min-w-0 flex-1 gap-0.5 overflow-hidden rounded-inset"
    >
      {SPLIT.filter((s) => fixture.pool[s] > 0).map((s) => {
        const yours = fixture.pick?.side === s
        return (
          <span
            key={s}
            className={`t-num t-num-extrabold flex min-w-[18px] items-center justify-center text-11 leading-none ${
              yours ? 'bg-primary-fill text-on-primary' : 'bg-muted/20 text-ink'
            }`}
            style={{ flexGrow: fixture.pool[s], flexBasis: 0 }}
          >
            {fixture.pool[s]}
          </span>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- 6. You and the pool

function CrowdCard({ crowd }: { crowd: NonNullable<LeagueForm['crowd']> }) {
  const total = crowd.agreed + crowd.against
  const share = pct(crowd.agreed, total)
  if (share == null) return null
  return (
    <FormCard title="You and the pool">
      <div className="grid grid-cols-3 gap-2">
        <Tile value={`${share}%`} label="Same as the pool" />
        <Tile value={`${crowd.agreedRight}/${crowd.agreed}`} label="Right when you agree" />
        <Tile value={`${crowd.againstRight}/${crowd.against}`} label="Right when you don’t" gold />
      </div>
    </FormCard>
  )
}

// ---------------------------------------------------------------- 7. Trophies

/** How many tiles the card opens with: all you have won, two rows at least, and no gap in the last one. */
const firstTrophies = (won: number, across: number) => Math.max(2, Math.ceil(won / across)) * across

function TopDogRow({ topDog, onOpen }: { topDog: FormTopDog; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="mb-3 flex w-full items-center gap-3 rounded-chip px-3 py-2.5 text-left transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
      style={{ background: 'color-mix(in srgb, var(--sp-accent) 14%, transparent)' }}
    >
      <TrophyArt id={topDog.id} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block text-14 font-bold text-ink">{topDog.name}</span>
        <span className="block truncate text-13 font-medium text-muted">{topDog.you ? 'You' : topDog.holder}</span>
      </span>
      <span className="shrink-0 text-12 font-semibold text-gold-text">Since MW {topDog.since}</span>
    </button>
  )
}

function TrophyTile({ trophy, className = '', onOpen }: { trophy: FormTrophy; className?: string; onOpen: () => void }) {
  const won = trophy.count > 0
  return (
    <li className={className}>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-label={won ? `${trophy.name}, won ${trophy.count} ${trophy.count === 1 ? 'time' : 'times'}` : `${trophy.name}, not won yet`}
        className="flex w-full min-w-0 flex-col items-center gap-1.5 rounded-inset text-center transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
      >
        <span className="relative">
          <TrophyArt id={trophy.id} size={64} won={won} />
          {trophy.count > 1 ? (
            <span className="t-num t-num-extrabold absolute -right-1.5 top-0 rounded-pill bg-gold px-1.5 py-0.5 text-11 leading-tight text-on-accent">
              ×{trophy.count}
            </span>
          ) : null}
        </span>
        <span className={`text-12 font-bold leading-tight ${won ? 'text-ink' : 'text-muted'}`}>{trophy.name}</span>
        {trophy.when ? <span className="text-11 font-medium leading-tight text-muted">{trophy.when}</span> : null}
      </button>
    </li>
  )
}

/** What you have won here, newest first, then what this pool can still give. Tap one for its rule. */
function TrophiesCard({ trophies, topDog }: FormTrophies) {
  const [all, setAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const won = trophies.filter((t) => t.count > 0).length
  // Four across on desktop, three on a phone, so each has its own first few.
  const desktop = firstTrophies(won, 4)
  const phone = firstTrophies(won, 3)
  const past = (n: number) => `${n >= desktop ? 'sm:hidden' : ''} ${n >= phone ? 'max-sm:hidden' : ''}`
  const shown = all ? trophies : trophies.slice(0, Math.max(desktop, phone))
  const open = trophies.find((t) => t.id === openId) ?? null
  return (
    <FormCard title="Trophies" aside={`${won} of ${trophies.length}`}>
      {topDog ? <TopDogRow topDog={topDog} onOpen={() => setOpenId(topDog.id)} /> : null}
      <ul className="grid grid-cols-3 gap-x-2 gap-y-4 pt-1 sm:grid-cols-4">
        {shown.map((t, i) => (
          <TrophyTile
            key={t.id}
            trophy={t}
            className={all ? '' : past(i)}
            onOpen={() => setOpenId(t.id)}
          />
        ))}
      </ul>
      {trophies.length > Math.min(desktop, phone) ? (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className={`mt-4 w-full rounded-control bg-surface-tertiary py-3 text-13 font-bold text-ink transition-opacity hover:opacity-80 ${trophies.length <= desktop ? 'sm:hidden' : ''} ${trophies.length <= phone ? 'max-sm:hidden' : ''}`}
        >
          {all ? 'Show fewer' : `Show all ${trophies.length} trophies`}
        </button>
      ) : null}
      {open ? (
        <AwardSheet
          art={<TrophyArt id={open.id} size={128} won={open.count > 0} />}
          name={open.name}
          tag={<MetalTag metal={open.metal} />}
          count={open.count}
          rule={open.rule}
          rows={open.wins.map((w, i) => ({ key: String(i), title: w.when, aside: w.detail ?? undefined }))}
          onClose={() => setOpenId(null)}
        />
      ) : null}
      {topDog && openId === topDog.id ? (
        <AwardSheet
          art={<TrophyArt id={topDog.id} size={128} />}
          name={topDog.name}
          tag={<MetalTag metal={topDog.metal} />}
          count={0}
          rule={topDog.rule}
          rows={[{ key: 'holder', title: topDog.you ? 'You' : topDog.holder, aside: `Since MW ${topDog.since}` }]}
          rowsTitle="Held by"
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </FormCard>
  )
}

// ---------------------------------------------------------------- the tab

export function LeagueFormTab({
  form,
  open,
  trophies,
}: {
  form: LeagueForm
  open: FormOpenWeek
  /** Null when they could not be read: the rest of the tab still shows. */
  trophies: FormTrophies | null
}) {
  if (form.weeks.length === 0) {
    return (
      <Card>
        <p className="py-6 text-center text-14 font-medium text-muted">No matchweeks yet</p>
      </Card>
    )
  }
  return (
    // Two columns on desktop, one on a phone, where the wrappers dissolve and `order` puts the pool's
    // card back after "Every pick". On desktop it sits left: an opened week makes the right column long.
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <div className="contents lg:grid lg:grid-cols-1 lg:gap-5">
        <LastFiveCard form={form} />
        <SeasonCard form={form} />
        <PointsCard form={form} />
        <RankCard form={form} />
        {form.crowd ? (
          <div className="order-1">
            <CrowdCard crowd={form.crowd} />
          </div>
        ) : null}
      </div>
      <div className="contents lg:grid lg:grid-cols-1 lg:gap-5">
        <EveryPickCard form={form} open={open} />
        <div className="order-2">
          {trophies ? (
            <TrophiesCard {...trophies} />
          ) : (
            <FormCard title="Trophies">
              <p className="text-13 font-medium text-muted">Couldn’t load your trophies.</p>
            </FormCard>
          )}
        </div>
      </div>
    </div>
  )
}
