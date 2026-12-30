'use client'

// =============================================================
// HARNESS: Showdown's three chips, with made-up people
// =============================================================
// Gated off production by `app/dev-harness/layout.tsx`. Nothing here reaches a pool: every request the page
// would make is answered below, in this file.
//
// ⚠ IT DRIVES THE REAL SCREENS. A scene is only who is in the pool, what has been played and how far the
// matches have got. Every word and every state on the screen comes from the shipped code, so a scene that
// looks wrong is a bug and not a stale picture.
//
//   ?s=<scene>       which one
//   &refuse=<reason> the database turns the next chip down: closed, already_played, match_taken, needs_four, error
//   &lock=<seconds>  picks lock that soon
//   &light           light mode
//   &bare            no scene picker and no movement, for screenshots
// =============================================================

import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useMemo, useState } from 'react'

import DuelsTab from '@/app/pools/[pool_id]/DuelsTab'
import { useDuelChips } from '@/app/pools/[pool_id]/useDuelChips'
import { AppHeader } from '@/components/ui/AppHeader'
import { Icon } from '@/components/ui/Icon'
import { halfOf, NO_CHIPS, type ChipKey, type PlayedChip, type PoolChips } from '@/lib/league/duelChips'
import { DUEL_PTS, FORM, HISTORY, NAMES, PEOPLE, SERIES, STORY, TOTALS, done, fixtures, perFixture, scores, week, type Picks } from './data'

const LAST = 38
/** Finished matches in the scenes with one being played. */
const PLAYED = 4

type Scene = {
  group: string
  label: string
  /** The matchweek the screen is about. */
  mw?: number
  startsAt?: number | null
  members?: number
  /** Its matches are on. */
  live?: boolean
  /** The draw is still sealed. */
  sealed?: boolean
  /** Drawn, but the walk-out has not been watched. */
  unwatched?: boolean
  bye?: boolean
  opp?: string
  story?: keyof typeof STORY
  played?: PlayedChip[]
  /** Settled duels of yours this season, on top of HISTORY. */
  settled?: ReturnType<typeof done>[]
}

const MATCH: Record<number, string> = { 192: 'BRI v BOU', 194: 'EVE v AST', 196: 'IPS v COV' }
const chip = (entryId: string, key: ChipKey, over: Partial<PlayedChip> = {}): PlayedChip => {
  const matchweek = over.matchweek ?? 20
  return {
    chipId: `${entryId}-${key}-${matchweek}`, duelId: 'd1', matchweek, half: halfOf(matchweek, LAST), entryId, chip: key,
    fixture: null, fixtureLabel: over.fixture ? MATCH[over.fixture] : null, returned: null, effect: null, effectEntryId: null, ...over,
  }
}
/** Two chips used earlier in the half, with the duels they were used on. */
const usedIn = (a: number, b: number) => ({
  played: [chip('you', 'stakes', { matchweek: a, duelId: `u${a}`, effect: 1000 }), chip('you', 'room', { matchweek: b, duelId: `u${b}`, effect: 250 })],
  settled: [
    { ...done(`u${a}`, a, 'you', 'joe', 500, 300, '2026-10-10'), points_a: 1000 },
    done(`u${b}`, b, 'elena', 'you', 400, 250, '2026-10-31'),
  ],
})

const BEFORE = 'Before picks close'
const SCENES: Record<string, Scene> = {
  before: { group: BEFORE, label: 'Three to use' },
  played: { group: BEFORE, label: 'You activated one', played: [chip('you', 'stakes')] },
  'played-call': { group: BEFORE, label: 'You called a match', played: [chip('you', 'call', { fixture: 194 })] },
  theirs: { group: BEFORE, label: 'They played one', played: [chip('them', 'stakes')] },
  'theirs-call': { group: BEFORE, label: 'They called a match', played: [chip('them', 'call', { fixture: 192 })] },
  used: { group: BEFORE, label: 'Some used', mw: 27, ...usedIn(22, 25) },
  last: { group: BEFORE, label: 'Last week of the half', mw: 19, opp: 'tommy', ...usedIn(4, 11) },
  sealed: { group: BEFORE, label: 'Opponent still sealed', sealed: true },
  unwatched: { group: BEFORE, label: 'Walk-out not watched, they played one', unwatched: true, played: [chip('them', 'stakes')] },
  bye: { group: BEFORE, label: 'No opponent', bye: true },
  starts: { group: BEFORE, label: 'Not started yet', startsAt: 21 },
  small: { group: BEFORE, label: 'Three members', members: 3 },
  off: { group: BEFORE, label: 'A pool without chips', startsAt: null },
}

/** What the pretend server holds. The page's own requests read and change it. */
const server: { chips: PoolChips; refuse: string | null } = { chips: NO_CHIPS, refuse: null }

function answer(url: string, init?: RequestInit): unknown {
  if (!url.includes('/duel-chips')) return url.includes('/api/') ? {} : []
  if (init?.method !== 'POST') return server.chips
  const p = JSON.parse(String(init.body)) as { chip: ChipKey; duelId: string; fixtureNumber: number | null }
  const { refuse, chips } = server
  const add = (c: PlayedChip) => { server.chips = { ...chips, played: [...chips.played, c] } }
  const matchweek = chips.open!.matchweek
  if (!refuse) {
    add(chip('you', p.chip, { matchweek, duelId: p.duelId, fixture: p.fixtureNumber, fixtureLabel: label(p.fixtureNumber, matchweek) }))
    return { ok: true, chips: server.chips }
  }
  server.refuse = null
  if (refuse === 'closed') server.chips = { ...chips, open: { matchweek: matchweek + 1, lockAt: new Date(Date.now() + 6e8).toISOString() } }
  if (refuse === 'already_played') add(chip('you', p.chip === 'stakes' ? 'room' : 'stakes', { matchweek }))
  if (refuse === 'match_taken') add(chip('them', 'call', { matchweek, fixture: p.fixtureNumber, fixtureLabel: label(p.fixtureNumber, matchweek) }))
  if (refuse === 'needs_four') server.chips = { ...chips, memberCount: 3 }
  return { ok: false, reason: refuse, chips: refuse === 'error' ? null : server.chips }
}
const label = (n: number | null, mw: number) => {
  const f = fixtures(0, false, mw).find((x) => x.number === n)
  return f ? `${f.homeAbbr} v ${f.awayAbbr}` : null
}

if (typeof window !== 'undefined' && !(window as { __chips?: boolean }).__chips) {
  ;(window as { __chips?: boolean }).__chips = true
  const real = window.fetch.bind(window)
  window.fetch = (async (i: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof i === 'string' ? i : i instanceof URL ? i.href : i.url
    const outside = /^https?:/.test(url) && !url.startsWith(location.origin)
    if (!url.includes('/api/') && !outside) return real(i, init)
    await new Promise((r) => setTimeout(r, 400))
    return new Response(JSON.stringify(answer(url, init)), { headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
}

const TABS = [
  ['Duel', 'flame.fill'], ['Leaderboard', 'trophy.fill'], ['The Room', 'figure.boxing'], ['Banter', 'bubble.left.and.bubble.right.fill'],
  ['Form', 'chart.bar.xaxis'], ['Predictions', 'pencil.line'], ['Results', 'sportscourt.fill'], ['Pool Info', 'info.circle.fill'],
] as const

function TabRow({ on }: { on: string }) {
  return (
    <div className="sd-tabrow scrollbar-hide relative flex items-center gap-2 overflow-x-auto py-2">
      {TABS.map(([name, icon]) => (
        <button key={name} type="button" className={`shrink-0 whitespace-nowrap rounded-pill font-bold sd-tab ${name === on ? 'sd-tab-on' : ''}`}>
          <span className="inline-flex items-center gap-1.5"><Icon name={icon} size={14} weight="semibold" />{name}</span>
        </button>
      ))}
    </div>
  )
}

function Duel({ s, lockSeconds }: { s: Scene; lockSeconds: number | null }) {
  const mw = s.mw ?? 20
  const picks: Picks = STORY[s.story ?? 'stakes']
  const n = s.live ? PLAYED : 0
  const [first] = useState<PoolChips>(() => {
    const lockAt = new Date(Date.now() + (lockSeconds ?? 4.9 * 86_400) * 1000).toISOString()
    return s.startsAt === null ? NO_CHIPS : {
      startsAt: s.startsAt ?? 1, lastMatchweek: LAST, memberCount: s.members ?? 8,
      open: { matchweek: s.live ? mw + 1 : mw, lockAt }, played: s.played ?? [],
    }
  })
  useEffect(() => { server.chips = first }, [first])
  const duelChips = useDuelChips('mock', first)

  const drawn = week(mw, s.bye, s.opp)
  const f = fixtures(n, !!s.live, mw)
  const own = new Map([
    ...picks.you.map((o, i) => [f[i].id, o] as const),
    ...Array.from({ length: 108 }, (_, i) => [`old${i}`, (['home', 'home', 'away', 'home', 'draw', 'away'] as const)[i % 6]] as const),
  ])
  return (
    <div className="mx-auto max-w-[940px]">
      <DuelsTab
        poolId="mock" duels={[...HISTORY.filter((h) => h.matchweek_number < mw && !s.settled), ...(s.settled ?? []), ...(s.sealed ? [] : drawn)]}
        entryNames={NAMES} ownEntryIds={['you']}
        openMatchweek={s.live ? mw + 1 : mw} inPlayMatchweek={s.live ? mw : null} sealedMatchweek={s.sealed ? mw : mw + 1}
        sealedOpensAtLatest={s.sealed ? '2027-01-04T18:30:00Z' : null} openFirstKickoff={first.open ? new Date(Date.parse(first.open.lockAt) + 3_600_000).toISOString() : null}
        entryPeople={PEOPLE} livePoints={s.live ? scores(PLAYED, picks) : new Map()} perFixture={s.live ? perFixture(n, picks) : new Map()} fixtures={f as never}
        ownOutcomes={own} ownPredictions={[]} totals={TOTALS} form={FORM as never} duelPoints={DUEL_PTS} onGoToPicks={() => {}}
        layout="onepage" showContent
        bandHeader={<AppHeader band={{ title: 'Monday Grief', onShare: () => {} }} />} bandTabs={<TabRow on="Duel" />}
        series={SERIES} revealSeen={new Map([['you', s.unwatched ? 'h19' : 'd1']])} revealColumnMissing={false} recapSeenAt="2027-01-04T00:00:00Z"
        duelChips={duelChips}
      />
    </div>
  )
}

function Harness() {
  const q = useSearchParams(), router = useRouter()
  const id = q.get('s') ?? 'before', light = q.has('light'), bare = q.has('bare')
  const s = SCENES[id] ?? SCENES.before
  const refuse = q.get('refuse'), lock = q.get('lock')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    localStorage.setItem('sport-pool-color-mode', light ? 'light' : 'dark')
    document.documentElement.classList.toggle('dark', !light)
    server.refuse = refuse
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the scenes read the clock, so they are drawn in the browser only
    setReady(true)
  }, [light, refuse])
  const groups = useMemo(() => [...new Set(Object.values(SCENES).map((x) => x.group))], [])
  if (!ready) return null
  return (
    <div className="min-h-screen bg-snow">
      {bare && <style>{'nextjs-portal{display:none}*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important}'}</style>}
      {!bare && (
        <div className="bg-midnight text-white px-3 py-2">
          <select aria-label="Scene" value={id} onChange={(e) => router.push(`?s=${e.target.value}${light ? '&light' : ''}`)} className="bg-white/10 rounded-chip px-2 py-1.5 w-full max-w-sm">
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {Object.entries(SCENES).filter(([, x]) => x.group === g).map(([k, x]) => <option key={k} value={k}>{x.label}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      )}
      <Duel key={`${id}-${refuse}-${lock}`} s={s} lockSeconds={lock ? Number(lock) : null} />
    </div>
  )
}

export default function Page() {
  return <Suspense><Harness /></Suspense>
}
