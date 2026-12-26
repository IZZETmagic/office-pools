// The league trophies' names, rules and lists (lib/league/trophies.ts). Migration 225 decides who wins;
// this holds the words to it, so no pool is shown a trophy it cannot win or a number that is not the one
// it is judged by. It also holds the pictures: one per trophy, the same file on the website and in the app.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  formTrophies,
  roomTrophies,
  seasonTarget,
  TOP_DOG,
  topDogOf,
  TROPHIES,
  whenLine,
  type RoomTrophyRow,
  type TrophyPool,
  type TrophyRow,
} from '../trophies'

const ROOT = join(__dirname, '..', '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

/** 225's rules, without its comments. */
const SQL = (() => {
  const file = read('lib', 'migrations', '225_a_trophy_is_kept.sql')
  const from = file.indexOf('CREATE OR REPLACE FUNCTION public.league_trophies_won(')
  return file.slice(from, file.indexOf('$fn$;', from)).replace(/--.*$/gm, '').replace(/\s+/g, ' ')
})()

const pool = (over: Partial<TrophyPool> = {}): TrophyPool => ({
  mode: 'showdown', depth: 'scores', members: 12, entries: 12, clubs: 20, matches: 380, league: 39, ...over,
})
const shown = (p: TrophyPool, rows: TrophyRow[] = []) => formTrophies(p, rows).map((t) => t.id)
const row = (trophy: string, matchweek: number, over: Partial<TrophyRow> = {}): TrophyRow => ({
  trophy, matchweek, occasion: String(matchweek), match: null, ...over,
})
const ruleIn = (id: string, p: TrophyPool) => formTrophies(p, []).find((t) => t.id === id)?.rule

describe('the list is the one 225 judges', () => {
  it('every trophy it can award has a name here, and none here is one it never awards', () => {
    const awards = SQL.slice(SQL.indexOf(' won AS ('))
    const awarded = new Set([
      ...[...awards.matchAll(/\('([a-z_]+)', /g)].map((m) => m[1]),
      ...[...awards.matchAll(/SELECT \w+\.\w+, '([a-z_]+)',/g)].map((m) => m[1]),
    ])
    expect([...awarded].sort()).toEqual(Object.keys(TROPHIES).sort())
    expect(awarded.size).toBe(28)
  })

  // [trophy, what 225 says, a pool that just makes it, the same pool just short]
  it.each<[string, string, Partial<TrophyPool>, Partial<TrophyPool>]>([
    ['matchweek_winner', "four AS ( SELECT 1 FROM size WHERE size.members >= 4", { members: 4 }, { members: 3 }],
    ['lone_voice', "('lone_voice', size.members >= 4 ", { members: 4 }, { members: 3 }],
    ['dark_horse', "('dark_horse', size.members >= 12 ", { members: 12 }, { members: 11 }],
    ['comeback', 'now_.back = 1 AND size.members >= 8 ', { members: 8 }, { members: 7 }],
    ['manager_of_the_month', "WHERE c.call <> 'none' AND size.members >= 4", { members: 4 }, { members: 3 }],
    ['long_reign', 'WHERE p.rank = 1 AND p.contested AND EXISTS (SELECT 1 FROM four)', { members: 4 }, { members: 3 }],
    ['giant_slayer', 'WHERE p.back = 2) WHERE EXISTS (SELECT 1 FROM four)', { members: 4 }, { members: 3 }],
    ['golden_boot', "('golden_boot', pool.has_scores AND p_matchweek = pool.last_week AND EXISTS (SELECT 1 FROM four)", { members: 4 }, { members: 3 }],
    ['clean_sweep', 'WHERE size.entries BETWEEN 6 AND 18', { entries: 6 }, { entries: 5 }],
    ['clean_sweep', 'WHERE size.entries BETWEEN 6 AND 18', { entries: 18 }, { entries: 19 }],
    ['century', "('century', s.were_right >= 100)", { matches: 100 }, { matches: 99 }],
    ['double_century', "('double_century', s.were_right >= 200 AND pool.clubs = 20)", { matches: 200 }, { matches: 199 }],
    ['double_century', "('double_century', s.were_right >= 200 AND pool.clubs = 20)", { clubs: 20 }, { clubs: 18 }],
    ['hat_trick', "('hat_trick', pool.has_scores ", { depth: 'scores' }, { depth: 'results' }],
    ['sharpshooter', "('sharpshooter', pool.has_scores ", { depth: 'scores' }, { depth: 'results' }],
    ['marksman', "('marksman', pool.has_scores ", { depth: 'scores' }, { depth: 'results' }],
    ['deadeye', "('deadeye', pool.has_scores ", { depth: 'scores' }, { depth: 'results' }],
    ['golden_boot', "('golden_boot', pool.has_scores ", { depth: 'scores' }, { depth: 'results' }],
  ])('%s: %s', (id, sql, enough, short) => {
    expect(SQL).toContain(sql)
    expect(shown(pool(enough))).toContain(id)
    expect(shown(pool(short))).not.toContain(id)
  })

  it('the duel trophies, and only those, are a Showdown pool’s own', () => {
    const only = shown(pool()).filter((id) => !shown(pool({ mode: 'pickem' })).includes(id))
    expect(only).toEqual(['payback', 'giant_slayer', 'won_ugly', 'unbeaten', 'knockout', 'invincible', 'clean_sweep'])
    expect(SQL).toContain('JOIN league_duels d ON pool.has_duels')
  })

  it('the counts in the rules are the counts it uses', () => {
    for (const [id, sql, words] of [
      ['on_fire', "('on_fire', s.run = 5)", '5 matches in a row'],
      ['inferno', "('inferno', s.run = 10)", '10 matches in a row'],
      ['ice_breaker', 's.run_before >= 5)', '5 or more misses'],
      ['matchweek_winner', 'b.sharing <= 3', 'Up to three'],
      ['hat_trick', 'w.exacts >= 3)', '3 exact scores'],
      ['dark_horse', 'k.were_right * 4 < k.picked', 'fewer than a quarter'],
      ['comeback', 'was.place - now_.place >= 3 AND (was.place - now_.place) * 4 >= size.entries', 'at least 3 places and a quarter'],
      ['long_reign', 'FILTER (WHERE p.back <= 5) = 5', '5 matchweeks in a row'],
      ['unbeaten', "('unbeaten', r.run = 5)", '5 duels in a row'],
      ['invincible', "('invincible', r.run = 10)", '10 duels in a row'],
      ['knockout', 'FILTER (WHERE s.entry_id = d.foe) >= 4', '4 or more right calls'],
      ['century', 's.were_right >= 100', '100 matches'],
      ['double_century', 's.were_right >= 200', '200 matches'],
    ] as const) {
      expect(SQL, id).toContain(sql)
      expect(ruleIn(id, pool()), id).toContain(words)
    }
  })

  it('season targets are the ones it asks for, scaled to the matches a pool has', () => {
    for (const [id, t] of Object.entries(TROPHIES)) {
      const asked = new RegExp(`\\('${id}',[^']*league_trophy_target\\(p_pool_id, (\\d+)\\)`).exec(SQL)?.[1]
      expect(t.target, id).toBe(asked ? Number(asked) : undefined)
    }
    const targets = (matches: number) => [20, 10, 30, 40].map((n) => seasonTarget(n, matches))
    expect(targets(380)).toEqual([20, 10, 30, 40])
    expect(targets(306)).toEqual([16, 8, 24, 32]) // an 18-club league
    expect(targets(190)).toEqual([10, 5, 15, 20])
    expect(targets(9)).toEqual([1, 1, 1, 1])
    expect(ruleIn('draw_specialist', pool({ matches: 306, clubs: 18 }))).toBe('16 draws called right in a season')
  })

  it('names each league’s big match, and leaves it out where there is none', () => {
    // 225 knows the pairs by club id, and says beside each whose they are.
    expect(SQL).toContain('IN ( (33, 40), (529, 541), (489, 505), (157, 165), (81, 85))')
    const named = [39, 140, 135, 78, 61].map((league) => ruleIn('big_match', pool({ league })))
    expect(named).toEqual([
      'Called Liverpool v Manchester United right',
      'Called Barcelona v Real Madrid right',
      'Called Inter v AC Milan right',
      'Called Bayern München v Borussia Dortmund right',
      'Called Paris Saint Germain v Marseille right',
    ])
    expect(shown(pool({ league: 88 }))).not.toContain('big_match')
    expect(shown(pool({ league: null }))).not.toContain('big_match')
  })
})

describe('the Form tab', () => {
  it('puts what was won first, newest first, then what is left in the list’s order', () => {
    const rows = [row('stadium_regular', 9, { occasion: '2026-10' }), row('on_fire', 14, { occasion: 'fx1' }), row('ice_breaker', 9, { occasion: 'fx2' })]
    const ids = shown(pool(), rows)
    expect(ids.slice(0, 3)).toEqual(['on_fire', 'ice_breaker', 'stadium_regular'])
    expect(ids.slice(3)).toEqual(Object.keys(TROPHIES).filter((id) => !ids.slice(0, 3).includes(id)))
  })

  it('keeps a trophy already won, even where it can no longer be', () => {
    const small = pool({ members: 3 })
    expect(shown(small)).not.toContain('matchweek_winner')
    expect(formTrophies(small, [row('matchweek_winner', 8)])[0]).toMatchObject({ id: 'matchweek_winner', count: 1, when: 'MW 8' })
  })

  it('counts every win and names the match, or who the duel was against', () => {
    const rows = [
      row('on_fire', 9, { occasion: 'fx1', match: 'Arsenal 2–1 Chelsea' }),
      row('on_fire', 14, { occasion: 'fx2', match: 'Everton 0–0 Fulham' }),
      row('payback', 14),
      row('unbeaten', 14),
    ]
    const won = formTrophies(pool(), rows, (mw) => `Beat Jo in ${mw}`).filter((t) => t.count > 0)
    expect(won.find((t) => t.id === 'on_fire')).toMatchObject({
      count: 2,
      when: 'MW 9, 14',
      wins: [{ when: 'MW 14', detail: 'Everton 0–0 Fulham' }, { when: 'MW 9', detail: 'Arsenal 2–1 Chelsea' }],
    })
    expect(won.find((t) => t.id === 'payback')!.wins).toEqual([{ when: 'MW 14', detail: 'Beat Jo in 14' }])
    // Five duels, not one: no single opponent to name.
    expect(won.find((t) => t.id === 'unbeaten')!.wins).toEqual([{ when: 'MW 14', detail: null }])
  })

  it('writes the weeks once each, oldest first, and only the newest when there is no room', () => {
    const weeks = [14, 9, 14, 3, 11].map((mw, i) => row('on_fire', mw, { occasion: `fx${i}` }))
    expect(whenLine(weeks)).toBe('MW 3, 9, 11, 14')
    expect(whenLine(weeks, 3)).toBe('MW 9, 11, 14')
    const months = ['2026-12', '2026-10', '2027-01'].map((m, i) => row('stadium_regular', [18, 10, 22][i], { occasion: m }))
    expect(whenLine(months)).toBe('Oct, Dec, Jan')
    expect(formTrophies(pool(), [row('century', 20, { occasion: 'season' })])[0].when).toBe('MW 20')
  })
})

describe('Top Dog', () => {
  const first = (matchweek: number, entryId: string, left = false) => ({ matchweek, entryId, left, name: entryId.toUpperCase() })

  it('is whoever is first now, since the start of this spell and not an earlier one', () => {
    const firsts = [first(5, 'jo'), first(6, 'bea'), first(7, 'jo'), first(8, 'jo')]
    expect(topDogOf(pool(), firsts, 'bea')).toMatchObject({ holder: 'JO', you: false, since: 7 })
    expect(topDogOf(pool(), firsts, 'jo')).toMatchObject({ you: true, since: 7 })
  })

  it('has no holder before a week settles, in a pool under four, or once the holder has left', () => {
    expect(topDogOf(pool(), [], 'jo')).toBeNull()
    expect(topDogOf(pool({ members: 3 }), [first(8, 'jo')], 'jo')).toBeNull()
    expect(topDogOf(pool(), [first(7, 'jo'), first(8, 'bea', true)], 'jo')).toBeNull()
  })

  it('is not in the list of trophies to win', () => {
    expect(TROPHIES).not.toHaveProperty('top_dog')
    expect(TOP_DOG.name).toBe('Top Dog')
  })
})

describe('the Trophy Room', () => {
  const win = (trophy: string, poolId: string, matchweek: number, over: Partial<RoomTrophyRow> = {}): RoomTrophyRow => ({
    ...row(trophy, matchweek), poolId, poolName: `Pool ${poolId}`, league: 39, matches: null, entryName: 'Mia', canOpen: true, ...over,
  })

  it('is one tile per trophy, the most won first, with its leagues and pools in the same order', () => {
    const room = roomTrophies([
      win('on_fire', 'a', 9), win('on_fire', 'b', 4, { league: 140 }), win('on_fire', 'b', 6, { league: 140 }), win('knockout', 'a', 9),
    ])
    expect(room.map((t) => [t.id, t.count])).toEqual([['on_fire', 3], ['knockout', 1]])
    expect(room[0].leagues).toEqual([140, 39])
    expect(room[0].pools.map((p) => [p.poolName, p.count, p.when])).toEqual([['Pool b', 2, 'MW 4, 6'], ['Pool a', 1, 'MW 9']])
  })

  it('names your entries only when two of them won it', () => {
    const entries = (...names: string[]) => roomTrophies(names.map((entryName, i) => win('on_fire', 'a', i + 1, { entryName })))[0].pools[0].entryNames
    expect(entries('Mia', 'Mia')).toEqual([])
    expect(entries('Mia Two', 'Mia')).toEqual(['Mia', 'Mia Two'])
  })

  it('has no way into a pool you have left, and keeps what you won there', () => {
    expect(roomTrophies([win('on_fire', 'a', 3, { canOpen: false })])[0]).toMatchObject({ count: 1, pools: [{ canOpen: false }] })
  })

  it('words a target or a big match so it is true of every pool it came from', () => {
    const rule = (rows: RoomTrophyRow[]) => roomTrophies(rows)[0].rule
    expect(rule([win('marksman', 'a', 30, { matches: 380 }), win('marksman', 'b', 30, { matches: 306 })])).toBe('24 exact scores in a season')
    expect(rule([win('big_match', 'a', 8), win('big_match', 'b', 9)])).toBe('Called Liverpool v Manchester United right')
    expect(rule([win('big_match', 'a', 8), win('big_match', 'b', 9, { league: 140 })])).toBe('Called the league’s biggest fixture right')
  })

  it('leaves out a trophy it has no name for', () => {
    expect(roomTrophies([win('not_yet_named', 'a', 1)])).toEqual([])
  })
})

describe('the pictures', () => {
  const ids = [...Object.keys(TROPHIES), 'top_dog'].sort()
  const files = (...dir: string[]) => readdirSync(join(ROOT, ...dir)).filter((f) => !f.startsWith('.')).sort()

  it('there is one for every trophy, and the app has the website’s own files', () => {
    expect(files('public', 'trophies')).toEqual(ids.map((id) => `${id}.webp`))
    expect(files('mobile', 'assets', 'trophies')).toEqual(files('public', 'trophies'))
    for (const f of files('public', 'trophies')) {
      expect(readFileSync(join(ROOT, 'public', 'trophies', f)).equals(readFileSync(join(ROOT, 'mobile', 'assets', 'trophies', f))), f).toBe(true)
    }
  })

  it('the app looks each one up under its own name', () => {
    const lines = [...read('mobile', 'lib', 'leagueTrophies.ts').matchAll(/^ {2}(\w+): require\('\.\.\/assets\/trophies\/(\w+)\.webp'\)/gm)]
    expect(lines.map((m) => m[1]).sort()).toEqual(ids)
    expect(lines.filter((m) => m[1] !== m[2])).toEqual([])
  })

  it('the metals are the same colours in both', () => {
    const app = read('mobile', 'lib', 'leagueTrophies.ts')
    const web = read('lib', 'design', 'badges.ts')
    for (const hex of ['#A7B0C4', '#8FD3FF']) {
      expect(app).toContain(hex)
      expect(web).toContain(hex)
    }
  })
})
