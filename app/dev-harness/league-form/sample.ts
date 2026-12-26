// Sample pools for the Form tab's test page: 12 made-up people, made-up results, and every number on the
// page worked out from the same picks, so the cards agree with each other. Seeded, so it never changes.

import { shortClubName } from '@/lib/league/clubName'
import { isRight, type FormFixture, type FormWeek, type LeagueForm, type PickResult, type PickSide } from '@/lib/league/formTab'
import { formTrophies, topDogOf, type FormTrophies, type TrophyPool } from '@/lib/league/trophies'

const NAMES = ['You', 'Tom West', 'Dana Aru', 'Ines Cole', 'Sam Bell', 'Priya Nair', 'Leo Marsh', 'Kit Doyle', 'Ada Finch', 'Omar Said', 'Bea Lund', 'Jo Park']
const CLUBS: [string, number][] = [
  ['Arsenal', 42], ['Aston Villa', 66], ['Bournemouth', 35], ['Brentford', 55], ['Brighton', 51], ['Burnley', 44], ['Chelsea', 49],
  ['Crystal Palace', 52], ['Everton', 45], ['Fulham', 36], ['Leeds', 63], ['Liverpool', 40], ['Manchester City', 50],
  ['Manchester United', 33], ['Newcastle', 34], ['Nottingham Forest', 65], ['Sunderland', 746], ['Tottenham', 47], ['West Ham', 48], ['Wolves', 39],
]
const club = (i: number) => ({ name: shortClubName(CLUBS[i][0]), crestUrl: `https://media.api-sports.io/football/teams/${CLUBS[i][1]}.png` })

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

type Options = { mode: 'pickem' | 'showdown'; depth: 'results' | 'scores'; from: number; to: number; people?: number; seed?: number }

/** Trophies won on one match, which the sheet names. */
const ON_A_MATCH = new Set(['on_fire', 'ice_breaker', 'lone_voice'])

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2)
}
const sideOf = (h: number, a: number): PickSide => (h > a ? 'home' : h < a ? 'away' : 'draw')

export type Sample = { form: LeagueForm; fixtures: Map<number, FormFixture[]>; trophies: FormTrophies }

export function makeSample({ mode, depth, from, to, people = 12, seed = 7 }: Options): Sample {
  const rnd = seeded(seed)
  const goals = () => { const r = rnd(); return r < 0.28 ? 0 : r < 0.62 ? 1 : r < 0.86 ? 2 : r < 0.96 ? 3 : 4 }
  const who = NAMES.slice(0, people)
  const totals = who.map(() => 0)
  const duelTotals = who.map(() => 0)
  const weeks: FormWeek[] = []
  const fixtures = new Map<number, FormFixture[]>()
  const crowd = { agreed: 0, agreedRight: 0, against: 0, againstRight: 0 }
  const mine: { mw: number; right: boolean }[] = []
  const lone: number[] = []
  const firsts: number[] = []
  const perfect: number[] = []
  const ugly: number[] = []
  const leaders: number[] = []
  const monthPoints = new Map<number, number[]>()
  let lowest = Infinity

  for (let mw = from; mw <= to; mw++) {
    const order = CLUBS.map((_, i) => i).sort((a, b) => ((a * 7 + mw * 13) % 20) - ((b * 7 + mw * 13) % 20))
    const pts = who.map(() => 0)
    const squares: FormWeek['squares'] = []
    const list: FormFixture[] = []
    for (let f = 0; f < 10; f++) {
      const hs = goals()
      const as = Math.max(0, goals() - (rnd() < 0.3 ? 1 : 0))
      const actual = sideOf(hs, as)
      const pool = { home: 0, draw: 0, away: 0 }
      const calls = who.map((_, p) => {
        if (p !== 0 && rnd() < 0.03) return null
        if (p === 0 && mw === from + 2 && f === 6) return null
        const knows = rnd() < (p === 0 ? 0.34 : 0.2)
        const r = rnd()
        let h = knows ? hs : r < 0.5 ? 2 : r < 0.68 ? 1 : 1
        let a = knows ? as : r < 0.5 ? 1 : r < 0.68 ? 1 : 2
        if (knows && rnd() < 0.7) { h = Math.min(h + 1, 4); a = actual === 'draw' ? h : Math.min(a + (rnd() < 0.5 ? 1 : 0), actual === 'home' ? h - 1 : 4); if (actual === 'away') { h = as > 0 ? Math.min(hs, as - 1) : 0; a = Math.max(as, h + 1) } }
        if (h < 0) h = 0
        if (a < 0) a = 0
        const side = sideOf(h, a)
        pool[side] += 1
        const res: PickResult = side !== actual ? 'miss' : depth === 'results' ? 'winner' : h === hs && a === as ? 'exact' : h - a === hs - as ? 'winner_gd' : 'winner'
        const points = res === 'miss' ? 0 : depth === 'results' ? 100 : res === 'exact' ? 100 : res === 'winner_gd' ? 75 : 50
        pts[p] += points
        return { h, a, side, res, points }
      })
      const me = calls[0]
      const hits = calls.filter((c) => c && c.res !== 'miss').length
      if (me && me.res !== 'miss' && hits === 1) lone.push(mw)
      if (me) {
        const right = isRight(me.res)
        mine.push({ mw, right })
        const most = (['home', 'draw', 'away'] as PickSide[]).reduce((b, s) => (pool[s] > pool[b] ? s : b), 'home' as PickSide)
        if (me.side === most) { crowd.agreed += 1; if (right) crowd.agreedRight += 1 } else { crowd.against += 1; if (right) crowd.againstRight += 1 }
      }
      squares.push({ fixture: f + 1, result: me ? me.res : 'no_pick', side: me ? me.side : null })
      list.push({
        fixture: f + 1, home: club(order[f * 2]), away: club(order[f * 2 + 1]), homeScore: hs, awayScore: as,
        result: me ? me.res : 'no_pick', points: me ? me.points : 0,
        pick: me ? { side: me.side, score: depth === 'results' ? null : `${me.h}–${me.a}` } : null, pool,
      })
    }
    fixtures.set(mw, list)

    let duel: FormWeek['duel'] = null
    if (mode === 'showdown') {
      const n = who.length
      const turn = (mw - from) % (n - 1)
      const rest = who.map((_, i) => i).slice(1)
      const ring = [...rest.slice(turn), ...rest.slice(0, turn)]
      const pairs: [number, number][] = [[0, ring[0]]]
      for (let i = 1; i < n / 2; i++) pairs.push([ring[i], ring[n - 1 - i]])
      for (const [a, b] of pairs) {
        const won = pts[a] === pts[b] ? 250 : pts[a] > pts[b] ? 500 : 0
        duelTotals[a] += won
        duelTotals[b] += 500 - won
      }
      const foe = ring[0]
      duel = { result: pts[0] > pts[foe] ? 'won' : pts[0] === pts[foe] ? 'tied' : 'lost', opponent: who[foe], yours: pts[0], theirs: pts[foe] }
    }
    pts.forEach((p, i) => { totals[i] += p })
    const sum = totals.map((t, i) => t + duelTotals[i])
    const rank = 1 + sum.filter((t) => t > sum[0]).length
    const finish = 1 + pts.filter((p) => p > pts[0]).length
    if (finish === 1) firsts.push(mw)
    if (squares.every((s) => isRight(s.result))) perfect.push(mw)
    if (duel?.result === 'won' && weeks.length >= 3 && pts[0] < lowest) ugly.push(mw)
    lowest = Math.min(lowest, pts[0])
    leaders.push(sum.indexOf(Math.max(...sum)))
    const month = Math.floor((mw - 1) / 4)
    const m = monthPoints.get(month) ?? who.map(() => 0)
    pts.forEach((p, i) => { m[i] += p })
    monthPoints.set(month, m)
    weeks.push({ matchweek: mw, live: false, points: pts[0], poolPoints: median(pts), finish, rank, duel, squares })
  }

  const fire: number[] = []
  const thaw: number[] = []
  let run = 0
  let cold = 0
  for (const p of mine) {
    if (p.right) { if (cold >= 5) thaw.push(p.mw); cold = 0; run += 1; if (run % 5 === 0) fire.push(p.mw) } else { run = 0; cold += 1 }
  }
  const months = [...monthPoints].filter(([, p]) => p[0] === Math.max(...p)).map(([m]) => m)
  const rows = Object.entries({
    matchweek_winner: firsts,
    on_fire: fire,
    ice_breaker: thaw,
    lone_voice: lone,
    perfect_week: perfect,
    ...(mode === 'showdown' ? { won_ugly: ugly } : {}),
  }).flatMap(([trophy, xs]) => xs.map((mw) => ({ trophy, occasion: String(mw), matchweek: mw, match: ON_A_MATCH.has(trophy) ? 'Arsenal 2–1 Chelsea' : null })))
  // The sample's months are four matchweeks each, from August.
  for (const m of months) {
    rows.push({ trophy: 'manager_of_the_month', occasion: `2026-${String(((m + 7) % 12) + 1).padStart(2, '0')}`, matchweek: (m + 1) * 4, match: null })
  }
  const pool: TrophyPool = { mode, depth, members: who.length, entries: who.length, clubs: 20, matches: (39 - from) * 10, league: 39 }
  const holders = leaders.map((l, i) => ({ entryId: String(l), name: who[l], matchweek: from + i, left: false }))

  return {
    form: {
      mode, depth, field: who.length, rank: weeks[weeks.length - 1]?.rank ?? null, totalWeeks: 38,
      season: { total: totals[0] + duelTotals[0], picks: totals[0], duels: duelTotals[0] }, weeks, crowd,
    },
    fixtures,
    trophies: {
      topDog: topDogOf(pool, holders, '0'),
      trophies: formTrophies(pool, rows, (mw) => {
        const d = weeks.find((w) => w.matchweek === mw)?.duel
        return d ? `Beat ${d.opponent} ${d.yours}–${d.theirs}` : null
      }),
    },
  }
}

/** The same sample part-way through its last week: four matches in, the rest still to play. */
export function midweek({ form, fixtures }: Pick<Sample, 'form' | 'fixtures'>): Pick<Sample, 'form' | 'fixtures'> {
  const week = form.weeks[form.weeks.length - 1]
  const matches = (fixtures.get(week.matchweek) ?? []).map((f, i) =>
    i < 4 ? f : { ...f, homeScore: null, awayScore: null, points: 0, result: f.pick ? ('pending' as const) : ('no_pick' as const) },
  )
  const points = matches.reduce((sum, f) => sum + f.points, 0)
  const live: FormWeek = {
    ...week,
    live: true,
    points,
    poolPoints: 150,
    rank: null,
    duel: week.duel && { ...week.duel, result: 'live', yours: points, theirs: 100 },
    squares: week.squares.map((s, i) => ({ ...s, result: matches[i].result })),
  }
  return {
    form: { ...form, weeks: [...form.weeks.slice(0, -1), live] },
    fixtures: new Map(fixtures).set(week.matchweek, matches),
  }
}
