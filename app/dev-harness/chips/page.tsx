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
//                    or the admin's next change: started, untold (it worked, members not told), error
//   &lock=<seconds>  picks lock that soon
//   &light           light mode
//   &bare            no scene picker and no movement, for screenshots
// =============================================================

import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useMemo, useState } from 'react'

import { ActivityRow } from '@/app/activity/cards'
import { DuelRecapSheet } from '@/app/pools/[pool_id]/DuelRecapSheet'
import DuelsTab from '@/app/pools/[pool_id]/DuelsTab'
import { LeagueScoringRulesTab } from '@/app/pools/[pool_id]/LeagueScoringRulesTab'
import { ShowdownRoom } from '@/app/pools/[pool_id]/ShowdownRoom'
import { SettingsTab } from '@/app/pools/[pool_id]/admin/SettingsTab'
import { DuelDecision } from '@/app/pools/[pool_id]/duel/[matchweek]/DuelDecision'
import { useDuelChips } from '@/app/pools/[pool_id]/useDuelChips'
import { AppHeader } from '@/components/ui/AppHeader'
import { Icon } from '@/components/ui/Icon'
import { buildChipStories, type ChipStoryChip, type ChipStoryDuel } from '@/lib/activity/chipStories'
import { chipResults, halfOf, NO_CHIPS, tookRoom, type ChipKey, type ChipsSwitch, type PlayedChip, type PoolChips } from '@/lib/league/duelChips'
import type { SeasonMatch } from '@/lib/league/matchweekFixtures'
import {
  DUEL_PTS, FORM, HISTORY, NAMES, PEOPLE, SERIES, STORY, TOTALS, TWELVE, done, duelScores, fixtures, perFixture, scores, week, type Picks,
} from './data'

const LAST = 38
/** Finished matches in the scenes with one being played. */
const PLAYED = 4
/** Finished matches in the week before a postponed one's: all but it. */
const WAITED = 9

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
  /** The matchweek before it has one match left, postponed, so it has not settled. */
  waiting?: boolean
  /** Drawn, but the walk-out has not been watched. */
  unwatched?: boolean
  bye?: boolean
  opp?: string
  story?: keyof typeof STORY
  played?: PlayedChip[]
  /** Twelve in the pool, not eight. */
  twelve?: boolean
  /** Settled duels of yours this season, on top of HISTORY. */
  settled?: ReturnType<typeof done>[]
  /** The Room, or a finished duel: the sheet that opens once, and its page. */
  view?: 'room' | 'recap' | 'page' | 'activity' | 'settings' | 'rules'
  /** The admin's switch. */
  admin?: ChipsSwitch
  /** The finished duel. */
  end?: { you: number; them: number; paid: number }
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

const BEFORE = 'Before picks close', POOL = 'Opponents’ chips', WAITING = 'After a postponed match', DURING = 'During the matches', AFTER = 'Afterwards', ADMIN = 'The admin, and the rules'
/** The pool's other duels, so *Elsewhere on the card* and The Room have chips on them too. */
const OTHERS = [chip('mia', 'stakes', { duelId: 'd2' }), chip('quark', 'room', { duelId: 'd3' })]
const YOUR_CALL = chip('you', 'call', { fixture: 194 })
const LAST_WEEK = [YOUR_CALL, chip('them', 'room'), ...OTHERS]
/** A pool well into the second half, with two chips on this week's duels. */
const at = (entryId: string, key: ChipKey, matchweek: number, duelId = `x-${entryId}-${matchweek}`) => chip(entryId, key, { matchweek, duelId })
const BUSY = [
  at('you', 'call', 24), at('them', 'stakes', 21), at('them', 'room', 27, 'd1'), at('mia', 'stakes', 20), at('mia', 'room', 23),
  at('mia', 'call', 26), at('tommy', 'room', 25), at('quark', 'call', 22), at('quark', 'stakes', 27, 'd3'), at('joe', 'call', 20),
  at('nina', 'room', 22), at('lou', 'stakes', 24), at('lou', 'call', 26), at('ade', 'stakes', 12),
]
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
  rivals: { group: POOL, label: 'Some used, two active', mw: 27, twelve: true, played: BUSY },
  'rivals-unwatched': { group: POOL, label: 'Walk-out not watched', mw: 27, twelve: true, unwatched: true, played: BUSY },
  'rivals-sealed': { group: POOL, label: 'Opponent still sealed', mw: 27, twelve: true, sealed: true, played: BUSY.filter((c) => c.matchweek < 27) },
  'rivals-live': { group: POOL, label: 'Being played', mw: 27, twelve: true, live: true, played: BUSY },
  'rivals-last': { group: POOL, label: 'Last week of the half', mw: 19, twelve: true, opp: 'tommy', played: [at('mia', 'room', 7), at('tommy', 'stakes', 14)] },
  'wait-sealed': { group: WAITING, label: 'Next opponent still sealed', mw: 21, waiting: true, sealed: true, unwatched: true, played: LAST_WEEK },
  'wait-drawn': { group: WAITING, label: 'Drawn, walk-out not watched', mw: 21, waiting: true, unwatched: true, opp: 'tommy', played: LAST_WEEK },
  'wait-met': { group: WAITING, label: 'Opponent met', mw: 21, waiting: true, opp: 'tommy', played: LAST_WEEK },
  'wait-room': { group: WAITING, label: 'The Room', mw: 21, waiting: true, opp: 'tommy', view: 'room', played: LAST_WEEK },
  'wait-room-drawn': { group: WAITING, label: 'The Room, walk-out not watched', mw: 21, waiting: true, unwatched: true, opp: 'tommy', view: 'room', played: LAST_WEEK },
  'wait-live': { group: WAITING, label: 'Next duel being played, the old one still waiting', mw: 21, waiting: true, live: true, opp: 'tommy', played: LAST_WEEK },
  'wait-live-room': { group: WAITING, label: 'The Room, the old one still waiting', mw: 21, waiting: true, live: true, opp: 'tommy', view: 'room', played: LAST_WEEK },
  'live-call': { group: DURING, label: 'You called a match', live: true, played: [YOUR_CALL, ...OTHERS] },
  'live-lost': { group: DURING, label: 'You called one they did better on', live: true, played: [chip('you', 'call', { fixture: 192 }), ...OTHERS] },
  'live-early': { group: DURING, label: 'You called one not played yet', live: true, played: [chip('you', 'call', { fixture: 196 }), ...OTHERS] },
  'live-room': { group: DURING, label: 'You took the room', live: true, played: [chip('you', 'room'), ...OTHERS] },
  'live-both': { group: DURING, label: 'Both played one', live: true, played: [YOUR_CALL, chip('them', 'room'), ...OTHERS] },
  'live-answer': { group: DURING, label: 'Both called a match', live: true, played: [YOUR_CALL, chip('them', 'call', { fixture: 192 }), ...OTHERS] },
  'live-stakes': { group: DURING, label: 'Double Stakes', live: true, played: [chip('you', 'stakes'), ...OTHERS] },
  'live-back': { group: DURING, label: 'It came back', live: true, story: 'back', played: [chip('you', 'stakes', { returned: 'opponent_no_picks' }), ...OTHERS] },
  'live-none': { group: DURING, label: 'Nobody on your duel played one', live: true, played: OTHERS },
  'live-off': { group: DURING, label: 'A pool without chips', live: true, startsAt: null },
  'the-room': { group: DURING, label: 'The Room', live: true, view: 'room', played: [YOUR_CALL, chip('them', 'room'), ...OTHERS] },
  'the-room-off': { group: DURING, label: 'The Room, a pool without chips', live: true, view: 'room', startsAt: null },
  'the-room-unwatched': { group: DURING, label: 'The Room, walk-out not watched', view: 'room', unwatched: true, played: [YOUR_CALL, chip('them', 'room'), ...OTHERS] },
  'recap-win': { group: AFTER, label: 'Won', view: 'recap', end: { you: 500, them: 400, paid: 1000 }, played: [chip('you', 'stakes', { effect: 1000 })] },
  'recap-draw': { group: AFTER, label: 'Drew', view: 'recap', end: { you: 300, them: 300, paid: 0 }, played: [chip('you', 'stakes', { effect: 0 }), chip('them', 'call', { fixture: 194, effect: 0 })] },
  'recap-loss': { group: AFTER, label: 'Lost', view: 'recap', end: { you: 250, them: 400, paid: 0 }, played: [chip('you', 'room', { effect: 250 })] },
  'recap-call': { group: AFTER, label: 'Both called a match', view: 'recap', end: { you: 600, them: 500, paid: 500 }, played: [chip('you', 'call', { fixture: 194, effect: 100, effectEntryId: 'you' }), chip('them', 'call', { fixture: 192, effect: 100, effectEntryId: 'them' })] },
  'recap-back': { group: AFTER, label: 'A chip came back', view: 'recap', end: { you: 500, them: 0, paid: 500 }, played: [chip('you', 'stakes', { returned: 'opponent_no_picks' })] },
  'recap-off': { group: AFTER, label: 'A pool without chips', view: 'recap', startsAt: null, end: { you: 500, them: 400, paid: 500 } },
  duelpage: { group: AFTER, label: 'Duel page', view: 'page', end: { you: 500, them: 400, paid: 1000 }, played: [chip('you', 'stakes', { effect: 1000 }), chip('them', 'call', { fixture: 196, effect: 0 })] },
  'duelpage-room': { group: AFTER, label: 'Duel page, took the room', view: 'page', end: { you: 250, them: 400, paid: 0 }, played: [chip('you', 'room', { effect: 250 })] },
  'duelpage-off': { group: AFTER, label: 'Duel page, a pool without chips', view: 'page', startsAt: null, end: { you: 500, them: 400, paid: 500 } },
  activity: { group: AFTER, label: 'Activity', view: 'activity' },
  'admin-off': { group: ADMIN, label: 'Settings, off', view: 'settings', admin: { from: null, locked: false, next: 21 } },
  'admin-on': { group: ADMIN, label: 'Settings, on', view: 'settings', admin: { from: 21, locked: false, next: 21 } },
  'admin-season': { group: ADMIN, label: 'Settings, on for the season', view: 'settings', admin: { from: 1, locked: true, next: 21 } },
  'admin-none': { group: ADMIN, label: 'Settings, no matchweek left', view: 'settings', admin: { from: null, locked: false, next: null } },
  rules: { group: ADMIN, label: 'Scoring Rules', view: 'rules' },
  'rules-late': { group: ADMIN, label: 'Scoring Rules, from Matchweek 21', view: 'rules', startsAt: 21 },
  'rules-off': { group: ADMIN, label: 'Scoring Rules, a pool without chips', view: 'rules', startsAt: null },
}

/** What the pretend server holds. The page's own requests read and change it. */
const server: { chips: PoolChips; refuse: string | null; picks: Picks; admin: ChipsSwitch; week: unknown } = {
  week: {}, chips: NO_CHIPS, refuse: null, picks: STORY.stakes, admin: { from: null, locked: false, next: 21 },
}

function answer(url: string, init?: RequestInit): unknown {
  if (url.endsWith('/chips')) {
    if (init?.method !== 'PATCH') return server.admin
    const { refuse } = server
    server.refuse = null
    if (refuse === 'started') server.admin = { from: 21, locked: true, next: 22 }
    if (refuse && refuse !== 'untold') return { ok: false, reason: refuse, chips: refuse === 'error' ? null : server.admin }
    server.admin = { ...server.admin, from: (JSON.parse(String(init.body)) as { on: boolean }).on ? server.admin.next : null }
    return { ok: true, told: refuse !== 'untold', chips: server.admin }
  }
  if (url.includes('/matchweek-picks')) {
    const f = fixtures(0)
    return { matchweek: 20, locked: true, predictions: [], outcomes: Object.entries(server.picks).flatMap(([e, p]) => p.map((outcome, i) => ({ entry_id: e, match_id: f[i].id, outcome }))) }
  }
  if (url.includes('/duel-live?matchweek=20')) return server.week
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
  const room = s.view === 'room'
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
  // eslint-disable-next-line react-hooks/immutability -- the pretend server is filled before the screen asks it anything
  if (typeof window !== 'undefined') server.picks = picks
  useEffect(() => { server.chips = first }, [first])
  const duelChips = useDuelChips('mock', first)

  const waiting = s.waiting ? mw - 1 : null
  const before = waiting === null ? [] : week(waiting)
  const drawn = week(mw, s.bye, s.opp).map((d) => (waiting === null ? d : { ...d, duel_id: `n${d.duel_id}` }))
  const f = fixtures(n, !!s.live, mw)
  const duels = [...HISTORY.filter((h) => h.matchweek_number < mw && !s.settled), ...(s.settled ?? []), ...before, ...(s.sealed ? [] : drawn)]
  const live = s.live && s.startsAt !== null ? duelScores(drawn, n, picks, duelChips.chips.played) : new Map()
  const points = s.live ? scores(PLAYED, picks) : new Map<string, number>()
  for (const d of drawn) {
    const got = live.get(d.duel_id)
    if (got) { points.set(d.entry_a, got.a.score); points.set(d.entry_b!, got.b.score) }
  }
  const old = duelScores(before, WAITED, picks, duelChips.chips.played)
  // eslint-disable-next-line react-hooks/immutability -- as above
  if (typeof window !== 'undefined') server.week = {
    points: Object.fromEntries(before.flatMap((d) => [[d.entry_a, old.get(d.duel_id)!.a.score], [d.entry_b!, old.get(d.duel_id)!.b!.score]])),
    perFixture: Object.fromEntries([...perFixture(WAITED, picks)].map(([e, m]) => [e, Object.fromEntries(m)])), duels: Object.fromEntries(old),
  }
  const seen = waiting === null ? ['h19', 'd1'] : ['d1', 'nd1']
  const revealSeen = new Map([['you', s.unwatched ? seen[0] : seen[1]]])
  const { names, people } = s.twelve ? TWELVE : { names: NAMES, people: PEOPLE }
  const own = new Map([
    ...picks.you.map((o, i) => [f[i].id, o] as const),
    ...Array.from({ length: 108 }, (_, i) => [`old${i}`, (['home', 'home', 'away', 'home', 'draw', 'away'] as const)[i % 6]] as const),
  ])
  return (
    <div className="mx-auto max-w-[940px]">
      <DuelsTab
        poolId="mock" duels={duels}
        entryNames={names} ownEntryIds={['you']}
        openMatchweek={s.live ? mw + 1 : mw} inPlayMatchweek={s.live ? mw : null} waitingMatchweeks={waiting === null ? [] : [waiting]} sealedMatchweek={s.sealed ? mw : mw + 1}
        sealedOpensAtLatest={s.sealed ? '2027-01-04T18:30:00Z' : null} openFirstKickoff={first.open ? new Date(Date.parse(first.open.lockAt) + 3_600_000).toISOString() : null}
        entryPeople={people} livePoints={points} perFixture={s.live ? perFixture(n, picks) : new Map()} fixtures={f as never}
        ownOutcomes={own} ownPredictions={[]} totals={TOTALS} form={FORM as never} duelPoints={DUEL_PTS} onGoToPicks={() => {}}
        layout="onepage" showContent={!room}
        bandHeader={<AppHeader band={{ title: 'Monday Grief', onShare: () => {} }} />} bandTabs={<TabRow on={room ? 'The Room' : 'Duel'} />}
        series={SERIES} revealSeen={revealSeen} revealColumnMissing={false} recapSeenAt="2027-01-04T00:00:00Z"
        duelChips={duelChips} duelScores={live}
      />
      {room && (
        <div className="px-4 sm:px-6 pt-5 pb-10">
          <ShowdownRoom
            poolId="mock" duels={duels} entryNames={NAMES} entryPeople={PEOPLE} ownEntryIds={['you']} matches={seasonMatches(waiting !== null)}
            inPlayMatchweek={s.live ? mw : null} waitingMatchweeks={waiting === null ? [] : [waiting]} openMatchweek={s.live ? mw + 1 : mw} unwatchedMatchweek={waiting !== null && s.unwatched ? mw : null} livePerFixture={perFixture(n, picks)}
            chips={duelChips.chips} revealSeen={revealSeen} liveDuelScores={live}
          />
        </div>
      )}
    </div>
  )
}

function seasonMatches(waited: boolean): SeasonMatch[] {
  const list = waited ? fixtures(WAITED).map((f, i) => (i < WAITED ? f : { ...f, status: 'postponed' })) : fixtures(PLAYED, true)
  return list.map((f) => ({
    match_id: f.id, match_number: f.number, round_number: 20, match_date: f.kickoffAt,
    home_team: { country_name: f.homeName, country_code: f.homeAbbr, flag_url: f.homeCrest },
    away_team: { country_name: f.awayName, country_code: f.awayAbbr, flag_url: f.awayCrest },
    home_score_ft: f.homeScore, away_score_ft: f.awayScore, is_completed: f.isCompleted, status: f.status,
    live_minute: f.liveMinute, live_period: f.livePeriod, live_added: null,
  })) as unknown as SeasonMatch[]
}

/** A finished duel: the sheet that opens once, or its page. */
function Finished({ s }: { s: Scene }) {
  const { you, them, paid } = s.end!
  const result = you > them ? 'won' as const : you < them ? 'lost' as const : 'tied' as const
  const onDuel = {
    chips: { ...NO_CHIPS, startsAt: s.startsAt === null ? null : 1, lastMatchweek: LAST, played: s.played ?? [] },
    duelId: 'd1', youEntry: 'you', themEntry: 'them', themName: 'Sarah',
  }
  const chips = chipResults(onDuel)
  const priya = { name: 'Priya', person: PEOPLE.get('you')! }, sarah = { name: 'Sarah', person: PEOPLE.get('them')! }
  if (s.view === 'recap') return (
    <DuelRecapSheet reviewHref="#" onDismiss={() => {}} recap={{
      entryId: 'you', matchweek: 20, settledAt: '2027-01-07T22:30:00Z', points: paid, result, chips,
      you: { ...priya, score: you }, them: { ...sarah, score: them },
    }} />
  )
  const room = tookRoom(onDuel), f = fixtures(10)[2]
  return (
    <DuelDecision
      poolId="mock" poolName="Monday Grief" matchweek={20} paid={paid} chips={chips} roomTaken={room.you || room.them}
      verdict={{ term: 'DECISION', outcome: result, margin: Math.abs(you - them), scorelineDisagrees: false }}
      scoreline={{ yourFixtures: 3, theirFixtures: 2, levelFixtures: 5, yourPoints: you, theirPoints: them }}
      decisiveFixture={null} bestCall={room.you || room.them ? null : { home: { name: f.homeName, crest: f.homeCrest }, away: { name: f.awayName, crest: f.awayCrest } }}
      you={{ entryId: 'you', ...priya }} them={{ entryId: 'them', ...sarah }}
      record={result === 'won' ? { won: 1, drawn: 0, lost: 1 } : { won: 0, drawn: 0, lost: 2 }} quote={null}
      position={result === 'won' ? { now: 2, before: 3 } : { now: 3, before: 3 }} shareUrl="#" topOfWeek={{ name: 'Joe D', points: 700 }}
      streak={{ outcome: result, run: result === 'won' ? 2 : 1 }} form={(result === 'won' ? ['lost', 'won', 'lost', 'won', 'won'] : ['lost', 'won', 'lost', 'won', 'lost'])}
    />
  )
}

/** The admin's Settings tab, whole. Only its Chips card does anything here. */
function Settings({ s }: { s: Scene }) {
  const [pool, setPool] = useState(() => ({
    pool_id: 'mock', pool_code: 'GRIEF1', pool_name: 'Monday Grief', description: null, status: 'open', accepting_members: true,
    is_private: true, max_participants: 0, max_entries_per_user: 1, entry_fee: null, entry_fee_currency: 'GBP', archived_at: null,
    prediction_mode: 'league_pickem', prediction_deadline: '2027-05-23T15:00:00Z', league_season_id: 'season', league_mode: 'showdown',
    league_depth: 'results', league_table_lock_at: null, league_start_matchweek: 1, league_chips_from: s.admin!.from,
    created_at: '2026-08-01T12:00:00Z', member_count: 8,
  }) as never)
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <SettingsTab pool={pool} setPool={setPool as never} members={[]} currentUserId="you" />
    </main>
  )
}

function Rules({ s }: { s: Scene }) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <LeagueScoringRulesTab
        mode="showdown" depth="results" prices={{ exact: 100, goalDifference: 75, result: 50 }}
        chips={s.startsAt === null ? null : { startsAt: s.startsAt ?? 1, lastMatchweek: LAST }}
      />
    </main>
  )
}

/** Every row Activity can say about chips, from the code that says it. */
function Feed() {
  const [now] = useState(() => Date.now()), ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString()
  const theirs = (n: number, key: ChipKey, matchLabel: string | null): ChipStoryChip =>
    ({ chipId: `t${n}`, entryId: 'them', chip: key, matchLabel, playedAt: ago(n), returnedAt: null, returned: null })
  const back = (n: number, key: ChipKey, returned: PlayedChip['returned'], matchLabel: string | null): ChipStoryChip =>
    ({ chipId: `y${n}`, entryId: 'you', chip: key, matchLabel, playedAt: ago(90), returnedAt: ago(n), returned })
  const duel = (matchweek: number, ...chips: ChipStoryChip[]): ChipStoryDuel =>
    ({ duelId: `d${matchweek}`, poolId: 'mock', matchweek, entryA: 'you', entryB: 'them', settled: true, lockAt: null, chips })
  const rows = buildChipStories({
    viewerId: 'you', now, revealSeen: new Map([['you', null]]), nameByEntry: new Map([['them', 'Sarah']]),
    pools: [{ poolId: 'mock', poolName: 'Monday Grief', joinedAt: ago(999), chipsFrom: 21, chipsSetAt: ago(120), chipsSetBy: null }],
    duels: [
      duel(20, theirs(1, 'call', 'ARS v BRE'), back(26, 'stakes', 'opponent_no_picks', null)),
      duel(21, theirs(30, 'room', null), back(40, 'call', 'match_moved', 'EVE v AST')),
      duel(22, theirs(50, 'stakes', null), back(60, 'room', 'opponent_left', null), back(70, 'call', 'no_result', 'EVE v AST')),
    ],
  }).sort((a, b) => b.created_at.localeCompare(a.created_at))
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="grid gap-2.5 md:grid-cols-2 md:items-start md:gap-4 lg:grid-cols-3">
        {rows.map((r, i) => <ActivityRow key={r.activity_id} item={{ ...r, is_read: i > 1 }} href="#" />)}
      </div>
    </main>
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
    if (s.admin) server.admin = s.admin
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the scenes read the clock, so they are drawn in the browser only
    setReady(true)
  }, [light, refuse, s.admin])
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
      {s.view === 'activity' ? <Feed /> : s.view === 'settings' ? <Settings key={`${id}-${refuse}`} s={s} /> : s.view === 'rules' ? <Rules s={s} /> : s.end ? <Finished key={id} s={s} /> : <Duel key={`${id}-${refuse}-${lock}`} s={s} lockSeconds={lock ? Number(lock) : null} />}
    </div>
  )
}

export default function Page() {
  return <Suspense><Harness /></Suspense>
}
