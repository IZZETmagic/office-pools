// =============================================================
// The duel's point values must match the engine that writes them
// =============================================================
// `lib/league/duelPoints.ts` does not compute anything — SQL does. It names the
// values a duel pays, and it turns the STORED result (migration 237) into "won"
// / "tied" / "lost" for one side.
//
// Until 237 the front end worked the result out from the points, and getting it
// wrong was silent: a member who WON was shown a defeat while the leaderboard
// had them going up. With Double Stakes it cannot be done at all — a draw can
// pay 0. So the second half of this file keeps every screen off the points.
//
// The values are read out of the migration itself rather than restated here.

import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { resolve } from 'path'

import { DUEL_WIN, DUEL_TIE, DUEL_BYE, DUEL_LOSS, DUEL_STAKES_WIN, resultOf } from '../duelPoints'

// ⚠ TWO FILES, because the authority MOVED. 121 set the values and the ranker's
// ORDER BY; 238 last redefined `league_score_duels`, to pay a Double Stakes. Pointing the whole file at 121 would leave this guard
// green while pinning a definition production no longer runs — the same stale-
// invariant trap the soft-delete guard fell into.
const MIGRATION = '121_a_duel_is_worth_half_a_perfect_week.sql'
const sql = readFileSync(resolve(process.cwd(), 'lib/migrations', MIGRATION), 'utf8')

/** Wherever `league_score_duels` is defined LAST. Update both if it moves again. */
const DUEL_ENGINE = '238_three_chips.sql'
const duelSql = readFileSync(resolve(process.cwd(), 'lib/migrations', DUEL_ENGINE), 'utf8')
/** Where the stored result, and the list of what it can be, came from. */
const resultSql = readFileSync(resolve(process.cwd(), 'lib/migrations', '237_a_duel_keeps_who_won.sql'), 'utf8')

/**
 * The `points_a` CASE from `league_score_duels`, which is the authority.
 *
 *     points_a = CASE WHEN acc.a_gone THEN 0
 *                     WHEN acc.b IS NULL OR acc.b_gone THEN 250
 *                     WHEN acc.a > acc.b THEN CASE WHEN acc.stakes_a THEN 1000 ELSE 500 END
 *                     WHEN acc.a = acc.b THEN CASE WHEN acc.stakes_a THEN 0 ELSE 250 END
 *                     ELSE 0 END,
 */
function pointsACase(): { bye: number; win: number; tie: number; loss: number; stakesWin: number; stakesTie: number } | null {
  // `acc.b IS NULL OR acc.b_gone` — no opponent, or an opponent who left. Both
  // are a bye, which is the whole point of 134.
  const m = duelSql.match(
    /points_a = CASE WHEN acc\.a_gone THEN \d+\s*\n\s*WHEN acc\.b IS NULL OR acc\.b_gone THEN (\d+)\s*\n\s*WHEN acc\.a > acc\.b THEN CASE WHEN acc\.stakes_a THEN (\d+) ELSE (\d+) END\s*\n\s*WHEN acc\.a = acc\.b THEN CASE WHEN acc\.stakes_a THEN (\d+) ELSE (\d+) END\s*\n\s*ELSE (\d+) END/,
  )
  return m ? { bye: +m[1], stakesWin: +m[2], win: +m[3], stakesTie: +m[4], tie: +m[5], loss: +m[6] } : null
}

describe('duel point values match league_score_duels', () => {
  const c = pointsACase()

  it('the CASE was found and parsed — a rewrite must fail here, not pass silently', () => {
    expect(c, `could not parse the points_a CASE out of ${DUEL_ENGINE}`).not.toBeNull()
  })

  it('a win is what the engine writes for a win', () => expect(DUEL_WIN).toBe(c!.win))
  it('a tie is what the engine writes for a tie', () => expect(DUEL_TIE).toBe(c!.tie))
  it('a bye is what the engine writes for a bye', () => expect(DUEL_BYE).toBe(c!.bye))
  it('a loss is what the engine writes for a loss', () => expect(DUEL_LOSS).toBe(c!.loss))
  it('a win with Double Stakes is what the engine writes for one', () => expect(DUEL_STAKES_WIN).toBe(c!.stakesWin))
  it('a draw with Double Stakes pays what a loss does', () => expect(c!.stakesTie).toBe(DUEL_LOSS))

  it('a bye is worth exactly a tie, so nothing may tell them apart by value', () => {
    // Migration 100: "no opponent, so no defeat". If these ever diverge, every
    // caller that separates a bye structurally becomes wrong instead of merely
    // redundant — so it is a deliberate assertion, not a coincidence.
    expect(DUEL_BYE).toBe(DUEL_TIE)
  })
})

describe('resultOf', () => {
  it('reads each side of a stored result', () => {
    expect(resultOf('a', 'a')).toBe('won')
    expect(resultOf('a', 'b')).toBe('lost')
    expect(resultOf('b', 'a')).toBe('lost')
    expect(resultOf('b', 'b')).toBe('won')
    expect(resultOf('draw', 'a')).toBe('tied')
    expect(resultOf('draw', 'b')).toBe('tied')
    expect(resultOf('none', 'a')).toBe('none')
    expect(resultOf('none', 'b')).toBe('none')
  })

  it('is null for a duel with no result yet, rather than guessing a loss', () => {
    expect(resultOf(null, 'a')).toBeNull()
    expect(resultOf(undefined, 'b')).toBeNull()
  })

  it('reads every value the engine stores', () => {
    const stored = resultSql.match(/duel_result_ck CHECK \(result IN \(([^)]*)\)\)/)
    expect(stored, 'the list of results was not found in the migration').not.toBeNull()
    expect(stored![1].match(/'(\w+)'/g)).toEqual(["'a'", "'b'", "'draw'", "'none'"])
  })
})

describe('the SQL and the ranker still agree about what duel points are for', () => {
  it('league_finalize_ranks ADDS duel points rather than ranking ahead of them', () => {
    // The whole point of raising 3 to 500. If someone restores the cascade, the
    // number stops meaning anything and this test says so.
    expect(sql).toMatch(/\(t\.total_points \+ t\.duel_points\)\s+DESC/)
    expect(sql, 'the old cascade rung is back').not.toMatch(/ORDER BY t\.rounds_won\s+DESC,\s*\n\s*t\.duel_points\s+DESC/)
  })

  it('total_points survives as the next rung, so the weekly score is still the tiebreak', () => {
    expect(sql).toMatch(/\(t\.total_points \+ t\.duel_points\)\s+DESC,\s*\n\s*t\.total_points\s+DESC/)
  })
})

describe('nothing works out who won from the points', () => {
  // Five surfaces did, each its own way, and three of them were wrong at some
  // point: `headToHead` and the Home card compared with 3 and 1 after a win
  // became 500, and the Duel tab's table counted a bye as a draw. The result is
  // stored now (237), so the rule is short: nobody asks the points.
  //
  // ⚠ COMMENTS ARE STRIPPED FIRST, or the guard fails on the note explaining
  // what the old code did, and the note is what gets deleted.
  const code = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, '')
       .split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

  const COL = String.raw`(?:[\w.?!\[\]]*\bpoints_[ab]\b(?:\s*\?\?\s*\w+)?)`
  const OP = String.raw`\)?\s*(?:===?|!==?|>=?|<=?)\s*\(?`
  const RULES: Array<[string, RegExp]> = [
    ['calls duelResult, which is gone', /\bduelResult\(/],
    ['compares one side\u2019s points with the other\u2019s', new RegExp(`${COL}${OP}${COL}`)],
    ['compares a side\u2019s points with a number', new RegExp(`${COL}${OP}\\d|\\d${OP}${COL}`)],
    ['compares with a payout', /(?:===?|!==?|>=?|<=?)\s*DUEL_(?:WIN|TIE|BYE|LOSS|STAKES_WIN)\b|\bDUEL_(?:WIN|TIE|BYE|LOSS|STAKES_WIN)\s*(?:===?|!==?|>=?|<=?)/],
  ]
  const broken = (src: string) => RULES.filter(([, re]) => re.test(code(src))).map(([why]) => why)

  it('catches each way it has been done, and lets the honest reads through', () => {
    expect(broken('const r = duelResult(d.points_a)')).not.toEqual([])
    expect(broken('const aWon = (d.points_a ?? 0) >= (d.points_b ?? 0)')).not.toEqual([])
    expect(broken('if (d.points_a === 500) won++')).not.toEqual([])
    expect(broken('if (0 < d.points_b) won++')).not.toEqual([])
    expect(broken('points >= DUEL_WIN ? 1 : 2')).not.toEqual([])
    expect(broken('if (d.points_a !== null) sum += d.points_a')).toEqual([])
    expect(broken('points_a: number | null\n  points_b: number | null')).toEqual([])
    expect(broken('points: (youIsA ? duel.points_a : duel.points_b) ?? 0')).toEqual([])
    expect(broken('// it used to be duelResult(d.points_a)')).toEqual([])
  })

  /**
   * ⚠ `mobile` IS NOT ON THIS LIST YET. The app's own screens move on the app's
   * branch, where the current app is; here only its two copies change. That
   * branch adds `mobile` to the list.
   */
  const ROOTS = ['app', 'components', 'lib', 'remotion']

  it('holds for every file', () => {
    const found: string[] = []
    const walk = (dir: string) => {
      for (const e of readdirSync(resolve(process.cwd(), dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`
        if (e.isDirectory()) {
          if (e.name !== '__tests__' && e.name !== 'node_modules') walk(p)
          continue
        }
        if (!/\.tsx?$/.test(e.name)) continue
        for (const why of broken(readFileSync(resolve(process.cwd(), p), 'utf8'))) found.push(`${p}: ${why}`)
      }
    }
    ROOTS.forEach(walk)
    expect(found).toEqual([])
  })

  it('every read of a duel\u2019s points brings the result with it', () => {
    // A row read without `result` says nothing about who won, and every record
    // built from it is quietly empty.
    const found: string[] = []
    const walk = (dir: string) => {
      for (const e of readdirSync(resolve(process.cwd(), dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`
        if (e.isDirectory()) { if (e.name !== '__tests__') walk(p); continue }
        if (!/\.tsx?$/.test(e.name)) continue
        const src = readFileSync(resolve(process.cwd(), p), 'utf8')
        for (const m of src.matchAll(/\.select\(\s*'([^']*\bpoints_a\b[^']*)'/g)) {
          if (!/\bresult\b/.test(m[1])) found.push(p)
        }
      }
    }
    ;['app', 'lib'].forEach(walk)
    expect(found).toEqual([])
  })
})

/**
 * ⚠ THE PHONE HOLDS A SECOND COPY, AND IT CANNOT IMPORT THE FIRST.
 *
 * `mobile/tsconfig.json` maps `@/*` to `mobile/` and nothing reaches outside
 * it, so React Native restates the values in `mobile/lib/duelPoints.ts`. That
 * copy is only safe while something reads both against the migration — which is
 * this, and it is the same arrangement `leagueDepthPolarity.guard.test.ts`
 * already uses to walk `mobile/`.
 *
 * A drift here is invisible in exactly the way the web drift was: the phone
 * reads a settled 500, classifies it with a retired `=== 3`, and shows a member
 * who won their duel a defeat — while the leaderboard on the same screen, whose
 * order comes from SQL, has them climbing.
 */
describe('the phone agrees with the engine about what a duel is worth', () => {
  const c = pointsACase()
  const mobileSrc = readFileSync(resolve(process.cwd(), 'mobile/lib/duelPoints.ts'), 'utf8')

  const code = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, '')
       .split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
  const LITERAL = /\b(points?|pts|mine|theirs|yours|them)\w*\s*===\s*[13]\b/i

  /** `export const NAME = 123` out of the mobile copy. */
  const constant = (name: string): number | null => {
    const m = mobileSrc.match(new RegExp(`export const ${name} = (\\d+)`))
    return m ? +m[1] : null
  }

  it.each([
    ['DUEL_WIN', 'win'],
    ['DUEL_TIE', 'tie'],
    ['DUEL_BYE', 'bye'],
    ['DUEL_LOSS', 'loss'],
    ['DUEL_STAKES_WIN', 'stakesWin'],
  ] as const)('mobile %s matches the engine', (name, key) => {
    expect(constant(name), `${name} is missing from the mobile copy`).not.toBeNull()
    expect(constant(name)).toBe(c![key])
  })

  it('mobile and web hold the same values, so neither can be updated alone', () => {
    expect(constant('DUEL_WIN')).toBe(DUEL_WIN)
    expect(constant('DUEL_TIE')).toBe(DUEL_TIE)
    expect(constant('DUEL_BYE')).toBe(DUEL_BYE)
    expect(constant('DUEL_LOSS')).toBe(DUEL_LOSS)
    expect(constant('DUEL_STAKES_WIN')).toBe(DUEL_STAKES_WIN)
  })

  it('the phone\u2019s resultOf is the website\u2019s, letter for letter', () => {
    const body = (src: string) => {
      const from = src.indexOf('export type StoredDuelResult')
      const to = src.indexOf('\n}\n', src.indexOf('export function resultOf'))
      expect(from, 'StoredDuelResult is missing').toBeGreaterThan(-1)
      expect(to, 'resultOf is missing').toBeGreaterThan(from)
      return src.slice(from, to)
    }
    expect(body(mobileSrc)).toBe(body(readFileSync(resolve(process.cwd(), 'lib/league/duelPoints.ts'), 'utf8')))
  })

  it('no mobile file classifies a duel with a literal', () => {
    // Same structural rule as the web arm: reading `points_a`/`points_b` IS
    // classifying a duel, so the file must ask `duelPoints` to do it.
    const found: string[] = []
    const walk = (dir: string) => {
      for (const e of readdirSync(resolve(process.cwd(), dir), { withFileTypes: true })) {
        const p = `${dir}/${e.name}`
        if (e.isDirectory()) {
          if (e.name !== '__tests__' && e.name !== 'node_modules') walk(p)
          continue
        }
        if (!/\.tsx?$/.test(e.name) || e.name === 'duelPoints.ts') continue
        const src = code(readFileSync(resolve(process.cwd(), p), 'utf8'))
        if (/points_[ab]/.test(src) && LITERAL.test(src)) found.push(p)
      }
    }
    ;['mobile/lib', 'mobile/components', 'mobile/app'].forEach(walk)
    expect(found, 'these read a duel points value and classify it with a literal').toEqual([])
  })
})

// =============================================================
// The SUM the engine performs must reach the screen
// =============================================================
// `league_finalize_ranks` ranks on `(total_points + duel_points)` and NO COLUMN
// STORES THAT SUM. So every surface printing a season total beside a rank has
// to add the two itself, and four of them did not: the web leaderboard rendered
// `#1 Alice 800` above `#2 Bob 900` (and the gap line then told Bob he was 100
// points AHEAD of the leader), the Duels tab ranked a second table on duel
// points alone under the heading "The season", the weekly recap email said
// "you're 1st with 800 points", and the phone's Home card read 3,200 where the
// pool's own Showdown board read 5,200.
//
// The tests above pin the SQL. These pin the path from that SQL to the screen —
// the half that was actually broken, and that a green SQL guard said nothing
// about.

describe('duel points reach the display layer', () => {
  const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

  it('the league arm of readEntryScoring SELECTS duel_points', () => {
    // It did not. `total_points` is picks only, so the column simply never left
    // the database and every consumer below was summing an absent number.
    //
    // ⚠ ANCHORED ON THE TABLE, NOT ON THE COLUMN ORDER. This used to match the
    // select by its opening columns — `'entry_id, match_points, …'` — so adding
    // `pool_id` to the front on 5 Sep failed it with "the select changed shape"
    // rather than with anything about duel points. A guard that breaks when an
    // unrelated column is added teaches people to edit the guard.
    const src = read('lib/scoring/readSource.ts')
    const select = src.match(/'league_entry_totals',\s*'([^']*)'/)
    expect(select, 'the league_entry_totals select could not be found at all').not.toBeNull()
    expect(select![1]).toContain('duel_points')
  })

  it('the same select carries pool_id, which is what withholds the LMS rank', () => {
    // `league_finalize_ranks` leaves Last Man Standing ranked by entry_id — every
    // rung of its cascade is zero in that mode — so readSource nulls the rank
    // there. It can only tell which rows are LMS because `pool_id` comes back on
    // them. Drop the column and the guard above still passes while entry_id
    // order starts reaching leaderboards again.
    const src = read('lib/scoring/readSource.ts')
    const select = src.match(/'league_entry_totals',\s*'([^']*)'/)
    expect(select![1]).toContain('pool_id')
    expect(src).toContain("eq('league_mode', 'last_man_standing')")
  })

  it('EntryScoring carries duel_points, so a consumer cannot silently omit it', () => {
    expect(read('lib/scoring/readSource.ts')).toMatch(/duel_points: number\b/)
  })

  it('seasonTotalPoints adds the two currencies', async () => {
    const { seasonTotalPoints } = await import('../../scoring/readSource')
    expect(seasonTotalPoints({ scored_total_points: 800, duel_points: 1000 })).toBe(1800)
    // Every non-Showdown mode leaves duel_points at 0 — the helper must be a
    // no-op there rather than something callers branch on.
    expect(seasonTotalPoints({ scored_total_points: 900, duel_points: 0 })).toBe(900)
    // A stale API / missing column must degrade to the picking total, not NaN.
    expect(seasonTotalPoints({ scored_total_points: 900 })).toBe(900)
    expect(seasonTotalPoints(null)).toBe(0)
  })

  it('the weekly recap email adds duel points to the total it prints', () => {
    const src = read('lib/league/notify.ts')
    expect(src, 'notify.ts stopped selecting duel_points').toMatch(/duel_points/)
    expect(
      src,
      'the recap is printing the picking half beside a combined rank again',
    ).toMatch(/totalPoints: \(t\?\.total_points \?\? 0\) \+ \(t\?\.duel_points \?\? 0\)/)
  })

  it('the Duels tab does not present its duel-points board as the pool standing', () => {
    // The board itself is legitimate — it is the mode's own record, and the
    // phone shows the same one. Titling it "The season" beside a # column is
    // what made two tabs crown different winners of the same pool.
    const src = read('app/pools/[pool_id]/DuelsTab.tsx')
    const withoutComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(withoutComments).not.toMatch(/>\s*The season\s*</)
  })

})

describe('a duel against a member who left is a bye, not a win', () => {
  it('the settle engine knows who has retired', () => {
    // Before 134 the CTE looked only at accuracy. A retiree filed no picks, so
    // they scored 0 and whoever was drawn against them collected 500 — an
    // advantage handed out by an admin action rather than by football.
    expect(duelSql).toMatch(/a_gone/)
    expect(duelSql).toMatch(/b_gone/)
    expect(duelSql).toMatch(/pe\.retired_at IS NOT NULL/)
  })

  it('pays the bye rate, not the win rate, when the opponent has gone', () => {
    const c = pointsACase()
    expect(c, 'the points_a CASE changed shape — re-read it before editing this').not.toBeNull()
    expect(c!.bye).toBe(DUEL_TIE)
    expect(c!.bye).not.toBe(DUEL_WIN)
  })

  it('does not pay a retiree the win rate either', () => {
    // They are off every leaderboard, so their number is bookkeeping — but a
    // restore (Decision 15) can bring the row back into view, and 500 sitting
    // there would be wrong when it did.
    expect(duelSql).toMatch(/points_a = CASE WHEN acc\.a_gone THEN 0/)
    expect(duelSql).toMatch(/WHEN acc\.b_gone THEN 0/)
  })
})

describe('Last Man Standing cannot crown a member who left', () => {
  const lms = readFileSync(
    resolve(process.cwd(), 'lib/migrations', '134_a_member_who_left_is_not_an_opponent.sql'),
    'utf8',
  )

  it('filters retired entries out of standing, the count, and both crownings', () => {
    // Four sites. Miss any one and the round still closes on the wrong field:
    // the standing CTE, v_left, and the two is_winner branches.
    const hits = lms.match(/pe\.entry_id = s\.entry_id AND pe\.retired_at IS NULL/g) ?? []
    expect(hits.length).toBe(4)
  })

  it('does NOT mark a retired entry eliminated', () => {
    // Leaving and being knocked out are different facts, and Decision 15
    // restores a season in full — the survivor row has to keep saying which one
    // happened, so the filter is at read time.
    expect(lms).not.toMatch(/SET eliminated_matchweek = p_matchweek\s*\n\s*FROM pool_entries/)
    expect(lms).toMatch(/is not standing/)
  })
})
