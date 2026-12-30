// =============================================================
// verify-league-trophies — every trophy held was earned, and every one earned is held
// =============================================================
// Migration 225 awards the Pick'em and Showdown trophies in SQL. This works them out again another
// way, one match at a time from the predictions and the results, and compares the two. Read-only.
//
// Run: npx tsx scripts/verify-league-trophies.ts            (the live tables)
//      npx tsx scripts/verify-league-trophies.ts <folder>   (a copy: one <table>.json per table)
// Exit code is 1 if they differ.
//
// ⚠ A trophy is kept when a result is corrected later, so after a correction this can rightly list
// one that is "held, not earned": the sum is done on the results as they stand now.
// =============================================================

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const folder = process.argv[2]
let db: SupabaseClient | null = null
if (!folder) {
  for (const line of readFileSync(resolve(process.cwd(), '.env.local'), 'utf8').split('\n')) {
    const i = line.indexOf('=')
    if (i < 0 || line.trim().startsWith('#')) continue
    const k = line.slice(0, i).trim()
    if (!process.env[k]) process.env[k] = line.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, '$2')
  }
  db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
}

/** A whole table, a thousand rows at a time (PostgREST stops there without saying so). */
async function read(table: string, columns: string, order: string[]): Promise<Row[]> {
  if (!db) return JSON.parse(readFileSync(resolve(folder, `${table}.json`), 'utf8'))
  const rows: Row[] = []
  for (;;) {
    let q = db.from(table).select(columns)
    for (const o of order) q = q.order(o)
    const { data, error } = await q.range(rows.length, rows.length + 999)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...(data as unknown as Row[]))
    if (data.length < 1000) return rows
  }
}

const by = (rows: Row[], key: string) => {
  const out = new Map<string, Row[]>()
  for (const r of rows) {
    const list = out.get(r[key])
    if (list) list.push(r)
    else out.set(r[key], [r])
  }
  return out
}
const side = (h: number, a: number) => (h > a ? 'home' : h < a ? 'away' : 'draw')

/** The biggest fixture in each league, by the provider's club ids. */
const BIG = ['33-40', '529-541', '489-505', '157-165', '81-85']

async function main() {
  const [pools, seasons, entries, weeks, fixtures, clubs, picks, scores, duels, history, held, judged, chips] = await Promise.all([
    read('pools', 'pool_id, league_mode, league_depth, league_start_matchweek, league_season_id, created_at', ['pool_id']),
    read('league_seasons', 'season_id, club_count, matchweek_count', ['season_id']),
    read('pool_entries', 'entry_id, pool_id, member_id, retired_at', ['entry_id']),
    read('league_matchweeks', 'matchweek_id, season_id, matchweek_number, lock_at, ranks_snapshot_at', ['matchweek_id']),
    read('league_fixtures', 'fixture_id, season_id, matchweek_id, fixture_number, home_club_id, away_club_id, kickoff_at, home_goals, away_goals, status, is_completed', ['fixture_id']),
    read('league_clubs', 'club_id, external_club_id', ['club_id']),
    read('league_predictions', 'entry_id, fixture_id, predicted_home_score, predicted_away_score, predicted_outcome', ['entry_id', 'fixture_id']),
    read('league_match_scores', 'entry_id, fixture_id, pool_id, matchweek_number, total_points', ['entry_id', 'fixture_id']),
    read('league_duels', 'pool_id, matchweek_number, entry_a, entry_b, result, settled_at', ['duel_id']),
    read('league_entry_rank_history', 'entry_id, pool_id, matchweek_number, rank', ['entry_id', 'matchweek_number']),
    read('league_trophies', 'entry_id, pool_id, trophy, occasion, matchweek_number', ['entry_id', 'trophy', 'occasion']),
    read('league_trophy_weeks', 'pool_id, matchweek_number, judged_at', ['pool_id', 'matchweek_number']),
    read('league_duel_chips', 'chip_id, entry_id, matchweek_number, chip, returned_at', ['chip_id']),
  ])
  // Won Ugly is for winning with your own picks (238).
  const tookTheRoom = new Set(chips.filter((c) => c.chip === 'room' && !c.returned_at).map((c) => `${c.entry_id}|${c.matchweek_number}`))

  const clubNo = new Map(clubs.map((c) => [c.club_id, c.external_club_id as number]))
  const pickOf = new Map(picks.map((p) => [`${p.entry_id}|${p.fixture_id}`, p]))
  const pointsOf = new Map(scores.map((s) => [`${s.entry_id}|${s.fixture_id}`, s.total_points as number]))
  const entriesIn = by(entries, 'pool_id'), scoresIn = by(scores, 'pool_id'), duelsIn = by(duels, 'pool_id')
  const historyIn = by(history, 'pool_id'), judgedIn = by(judged, 'pool_id')
  const weeksIn = by(weeks, 'season_id'), fixturesIn = by(fixtures, 'matchweek_id')

  const earned = new Map<string, string>()
  let weeksChecked = 0

  for (const pool of pools) {
    if (pool.league_mode !== 'pickem' && pool.league_mode !== 'showdown') continue
    const done = new Set((judgedIn.get(pool.pool_id) ?? []).filter((w) => w.judged_at).map((w) => w.matchweek_number))
    if (!done.size) continue
    weeksChecked += done.size

    const season = seasons.find((s) => s.season_id === pool.league_season_id)!
    const calendar = [...(weeksIn.get(pool.league_season_id) ?? [])].sort((a, b) => a.matchweek_number - b.matchweek_number)
    const exactPool = pool.league_depth !== 'results'
    const field = (entriesIn.get(pool.pool_id) ?? []).filter((e) => e.member_id && !e.retired_at)
    const ids = field.map((e) => e.entry_id as string)
    const memberOf = new Map(field.map((e) => [e.entry_id as string, e.member_id as string]))
    const members = new Set(memberOf.values()).size

    const nextToLock = calendar
      .filter((w) => w.lock_at && new Date(w.lock_at) > new Date(pool.created_at))
      .sort((a, b) => +new Date(a.lock_at) - +new Date(b.lock_at))[0]?.matchweek_number ?? Infinity
    const first: number = pool.league_start_matchweek
      ?? Math.min(nextToLock, ...(scoresIn.get(pool.pool_id) ?? []).map((s) => s.matchweek_number as number))
    // 380 matches is a full 20-club season; a pool gets targets for the share of it that it plays.
    const share = ((season.matchweek_count - first + 1) * season.club_count) / 2 / 380
    const target = (n: number) => Math.max(1, Math.round(n * share))

    // The months, over every match the pool will play in them.
    const months = new Map<string, { weeks: Set<number>; over: boolean }>()
    for (const w of calendar) {
      if (w.matchweek_number < first) continue
      for (const f of fixturesIn.get(w.matchweek_id) ?? []) {
        if (f.status === 'postponed' || f.status === 'cancelled') continue
        const key = new Date(f.kickoff_at).toISOString().slice(0, 7)
        const m = months.get(key) ?? { weeks: new Set<number>(), over: true }
        m.weeks.add(w.matchweek_number)
        m.over &&= f.is_completed
        months.set(key, m)
      }
    }

    const me = new Map(ids.map((id) => [id, {
      rightRun: 0, missRun: 0, right: 0, draws: 0, exacts: 0, before: [] as number[], unbeaten: 0,
      lastTime: new Map<string, string>(), beaten: new Set<string>(),
      month: new Map<string, { pts: number; picked: number; games: number }>(),
    }]))
    const pickedIn = new Map<string, Set<string>>() // who picked anything in a month
    let before: { first: string; place: Map<string, number> } | null = null
    let reign = { who: '', weeks: 0 }

    for (const week of calendar) {
      const n: number = week.matchweek_number
      if (n < first) continue
      const settled = done.has(n)
      const give = (id: string, trophy: string, occasion: string | number = n) => {
        const key = `${pool.pool_id}|${id}|${trophy}|${occasion}`
        if (settled && !earned.has(key)) earned.set(key, String(n))
      }
      const games = (fixturesIn.get(week.matchweek_id) ?? [])
        .filter((f) => f.is_completed)
        .sort((a, b) => +new Date(a.kickoff_at) - +new Date(b.kickoff_at) || a.fixture_number - b.fixture_number)

      const tally = new Map<string, { pts: number; right: number; picked: number; exact: number }>()
      const of = (id: string) => tally.get(id) ?? tally.set(id, { pts: 0, right: 0, picked: 0, exact: 0 }).get(id)!
      const active = new Set<string>()

      for (const g of games) {
        const result = side(g.home_goals, g.away_goals)
        const month = new Date(g.kickoff_at).toISOString().slice(0, 7)
        const said = new Map<string, string>()
        for (const e of entriesIn.get(pool.pool_id) ?? []) {
          const p = pickOf.get(`${e.entry_id}|${g.fixture_id}`)
          // Only a pick that was scored counts: one made in a week the pool did not play was not.
          if (!p || !pointsOf.has(`${e.entry_id}|${g.fixture_id}`)) continue
          const call = p.predicted_outcome ?? side(p.predicted_home_score, p.predicted_away_score)
          said.set(e.entry_id, call)
          const t = of(e.entry_id)
          t.picked++
          t.pts += pointsOf.get(`${e.entry_id}|${g.fixture_id}`)!
          if (call === result) t.right++
          if (exactPool && p.predicted_home_score === g.home_goals && p.predicted_away_score === g.away_goals) t.exact++
        }
        const calls = ids.filter((id) => said.has(id))
        const right = calls.filter((id) => said.get(id) === result)
        const voices = new Set(calls.map((id) => memberOf.get(id))).size
        const big = [clubNo.get(g.home_club_id)!, clubNo.get(g.away_club_id)!].sort((a, b) => a - b).join('-')

        for (const id of ids) {
          const s = me.get(id)!
          const m = s.month.get(month) ?? { pts: 0, picked: 0, games: 0 }
          m.games++
          s.month.set(month, m)
          if (!said.has(id)) { s.rightRun = 0; s.missRun = 0; continue }
          m.picked++
          m.pts += pointsOf.get(`${id}|${g.fixture_id}`)!
          active.add(memberOf.get(id)!)
          pickedIn.set(month, (pickedIn.get(month) ?? new Set()).add(memberOf.get(id)!))
          if (said.get(id) !== result) { s.missRun++; s.rightRun = 0; continue }
          if (s.missRun >= 5) give(id, 'ice_breaker', g.fixture_id)
          s.missRun = 0
          s.rightRun++
          s.right++
          if (result === 'draw') s.draws++
          if (s.rightRun === 5) give(id, 'on_fire', g.fixture_id)
          if (s.rightRun === 10) give(id, 'inferno', g.fixture_id)
          if (BIG.includes(big)) give(id, 'big_match', g.fixture_id)
          if (members >= 4 && voices >= 4 && right.length === 1) give(id, 'lone_voice', g.fixture_id)
          if (members >= 12 && voices >= 4 && right.length / calls.length < 0.25) give(id, 'dark_horse', g.fixture_id)
        }
      }

      const four = members >= 4 && active.size >= 4
      const best = Math.max(0, ...ids.map((id) => of(id).pts))
      const winners = ids.filter((id) => best > 0 && of(id).pts === best)
      if (four && winners.length <= 3) winners.forEach((id) => give(id, 'matchweek_winner'))

      for (const id of ids) {
        const t = of(id), s = me.get(id)!
        s.exacts += t.exact
        if (games.length >= 8 && t.right === games.length) give(id, 'perfect_week')
        if (games.length >= 8 && t.picked === games.length && t.right === games.length - 1) give(id, 'one_away')
        if (t.exact >= 3) give(id, 'hat_trick')
        if (s.right >= 100) give(id, 'century', 'season')
        if (s.right >= 200 && season.club_count === 20) give(id, 'double_century', 'season')
        if (s.draws >= target(20)) give(id, 'draw_specialist', 'season')
        if (s.exacts >= target(10)) give(id, 'sharpshooter', 'season')
        if (s.exacts >= target(30)) give(id, 'marksman', 'season')
        if (s.exacts >= target(40)) give(id, 'deadeye', 'season')
      }
      if (n === season.matchweek_count && four) {
        const most = Math.max(...ids.map((id) => me.get(id)!.exacts))
        for (const id of ids) if (most > 0 && me.get(id)!.exacts === most) give(id, 'golden_boot', 'season')
      }

      for (const [month, m] of months) {
        const last = Math.max(...m.weeks)
        if (!m.over || m.weeks.size < 2 || (last !== n && last !== n - 1)) continue
        const mine = ids.map((id) => ({ id, ...(me.get(id)!.month.get(month) ?? { pts: 0, picked: 0, games: 1 }) }))
        for (const x of mine) if (x.picked === x.games) give(x.id, 'stadium_regular', month)
        const top = Math.max(...mine.map((x) => x.pts))
        if (members >= 4 && (pickedIn.get(month)?.size ?? 0) >= 4 && top > 0) {
          for (const x of mine) if (x.pts === top) give(x.id, 'manager_of_the_month', month)
        }
      }

      // The duels, before this week's places are taken in: a Giant Slayer beat whoever WAS top.
      for (const d of duelsIn.get(pool.pool_id) ?? []) {
        if (d.matchweek_number !== n || !d.settled_at || d.result === 'none') continue
        for (const [id, foe, won, lost] of [
          [d.entry_a, d.entry_b, d.result === 'a', d.result === 'b'], [d.entry_b, d.entry_a, d.result === 'b', d.result === 'a'],
        ]) {
          const s = me.get(id)
          if (!s) continue
          const t = of(id)
          if (lost) s.unbeaten = 0
          else if (won || t.picked > 0) {
            s.unbeaten++
            if (s.unbeaten === 5) give(id, 'unbeaten')
            if (s.unbeaten === 10) give(id, 'invincible')
          }
          if (won) {
            s.beaten.add(foe)
            if (s.lastTime.get(foe) === 'lost') give(id, 'payback')
            if (s.before.length >= 3 && t.pts <= Math.min(...s.before) && !tookTheRoom.has(`${id}|${n}`)) give(id, 'won_ugly')
            if (four && before?.first === foe) give(id, 'giant_slayer')
            if (t.right - of(foe).right >= 4) give(id, 'knockout')
            if (ids.length >= 6 && ids.length <= 18 && ids.every((o) => o === id || s.beaten.has(o))) give(id, 'clean_sweep', 'season')
          }
          if (won || lost || t.picked > 0) s.lastTime.set(foe, lost ? 'lost' : won ? 'won' : 'level')
        }
      }
      for (const id of ids) if (of(id).picked) me.get(id)!.before.push(of(id).pts)

      const table = (historyIn.get(pool.pool_id) ?? []).filter((h) => h.matchweek_number === n).sort((a, b) => a.rank - b.rank)
      if (!games.length || !table.length) continue
      const place = new Map(table.filter((h) => me.has(h.entry_id)).map((h, i) => [h.entry_id as string, i + 1]))
      if (before && members >= 8 && four) {
        for (const [id, now] of place) {
          const up = (before.place.get(id) ?? now) - now
          if (up >= 3 && up >= ids.length / 4) give(id, 'comeback')
        }
      }
      const top = table[0].rank === 1 ? (table[0].entry_id as string) : ''
      reign = !four || !me.has(top) ? { who: '', weeks: 0 } : { who: top, weeks: reign.who === top ? reign.weeks + 1 : 1 }
      if (reign.weeks === 5) give(reign.who, 'long_reign')
      before = { first: top, place }
    }
  }

  const have = new Map(held.map((t) => [`${t.pool_id}|${t.entry_id}|${t.trophy}|${t.occasion}`, String(t.matchweek_number)]))
  const missing = [...earned.keys()].filter((k) => !have.has(k))
  const extra = [...have.keys()].filter((k) => !earned.has(k))
  const week = [...earned].filter(([k, n]) => have.has(k) && have.get(k) !== n).map(([k]) => k)
  console.log(`${weeksChecked} pool weeks: ${have.size} trophies held, ${earned.size} worked out here.`)
  for (const [what, keys] of [['earned, not held', missing], ['held, not earned', extra], ['a different matchweek', week]] as const) {
    console.log(`  ${what}: ${keys.length}`)
    for (const k of keys.slice(0, 20)) console.log(`    ${k}`)
  }
  if (missing.length || extra.length || week.length) process.exit(1)
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
