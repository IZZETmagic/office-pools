// The card's headline is a function of two numbers, so it is worth testing
// harder than anything else in the recap. A wrong verdict term is not a visual
// bug — it is the product asserting something untrue about somebody's week.

import { describe, it, expect } from 'vitest'

import {
  duelScoreline, duelVerdict, decisiveFixture, bestCall, duelForm, duelStreak, withCalls, ONE_FIXTURE,
} from '../duelVerdict'
import type { DuelResult, StoredDuelResult } from '../duelPoints'

/** Results depth: every fixture is 100 or 0. */
const results = (...hits: (0 | 1)[]) =>
  new Map(hits.map((h, i) => [i + 1, h * 100]))
/** Scores depth: 100 exact, 75 right margin, 50 right winner, 0 miss. */
const scores = (...pts: number[]) => new Map(pts.map((p, i) => [i + 1, p]))

describe('the scoreline counts fixtures, not points', () => {
  it('one point per fixture outscored', () => {
    const s = duelScoreline(results(1, 1, 1, 0, 0), results(1, 0, 0, 1, 0))
    expect(s.yourFixtures).toBe(2)   // 2 and 3
    expect(s.theirFixtures).toBe(1)  // 4
    expect(s.levelFixtures).toBe(2)  // 1 (both hit) and 5 (both missed)
    expect(s.yourPoints).toBe(300)
    expect(s.theirPoints).toBe(200)
  })

  it('⚠ counts the UNION, so a fixture only the opponent played still counts', () => {
    // An entry with no pick has no `league_match_scores` row at all. Iterating
    // one member's keys would hand the other fewer fixtures than they won.
    const you = new Map([[1, 100]])
    const them = new Map([[1, 0], [2, 100], [3, 100]])
    const s = duelScoreline(you, them)
    expect(s.theirFixtures, 'fixtures 2 and 3 must not vanish').toBe(2)
    expect(s.yourFixtures).toBe(1)
    expect(s.theirPoints).toBe(200)
  })

  it('survives a member with no rows at all', () => {
    const s = duelScoreline(undefined, results(1, 1))
    expect(s).toMatchObject({ yourFixtures: 0, theirFixtures: 2, yourPoints: 0, theirPoints: 200 })
  })
})

describe('the verdict term', () => {
  const v = (you: Map<number, number>, them: Map<number, number>, result: DuelResult) =>
    duelVerdict(duelScoreline(you, them), result)

  it('one fixture in it is a SPLIT DECISION', () => {
    expect(v(results(1, 1, 1, 1), results(1, 1, 1, 0), 'won').term).toBe('SPLIT DECISION')
  })

  it('three fixtures is a DECISION', () => {
    expect(v(results(1, 1, 1, 1), results(1, 0, 0, 0), 'won').term).toBe('DECISION')
  })

  it('four or more is UNANIMOUS', () => {
    expect(v(results(1, 1, 1, 1, 1), results(1, 0, 0, 0, 0), 'won').term)
      .toBe('UNANIMOUS DECISION')
  })

  it('level is a DRAW whatever the fixtures did', () => {
    expect(v(results(1, 0, 1, 0), results(0, 1, 0, 1), 'tied').term).toBe('DRAW')
  })

  it('a SHUTOUT is the opponent scoring NOTHING, not merely losing badly', () => {
    expect(v(results(1, 1), results(0, 0), 'won').term).toBe('SHUTOUT')
    // Losing 500-100 is wide, but they scored. That is a decision, not a shutout.
    expect(v(scores(100, 100, 100, 100, 100), scores(100, 0, 0, 0, 0), 'won').term)
      .not.toBe('SHUTOUT')
  })

  it('nobody to beat is its own thing, never a draw', () => {
    const bye = duelVerdict(duelScoreline(results(1, 1), undefined), 'none')
    expect(bye.term).toBe('BYE')
    expect(bye.outcome).toBe('bye')
  })

  it('the outcome comes from the engine, not from the scoreline', () => {
    // Even where the fixtures look level, what the engine stored decides.
    expect(v(results(1, 1), results(1, 1), 'lost').outcome).toBe('lost')
    expect(v(results(1, 1), results(1, 1), 'won').outcome).toBe('won')
  })

  it('band edges land on the fixture, since a fixture caps at 100 in both depths', () => {
    const at = (margin: number) =>
      duelVerdict(
        { yourFixtures: 1, theirFixtures: 0, levelFixtures: 0,
          yourPoints: 400 + margin, theirPoints: 400 },
        'won',
      ).term
    expect(at(ONE_FIXTURE)).toBe('SPLIT DECISION')
    expect(at(ONE_FIXTURE + 1)).toBe('DECISION')
    expect(at(ONE_FIXTURE * 3)).toBe('DECISION')
    expect(at(ONE_FIXTURE * 3 + 1)).toBe('UNANIMOUS DECISION')
  })
})

describe('⚠ the scoreline can disagree with the result, and it must be flagged', () => {
  it('Scores depth: more fixtures, fewer points, duel lost', () => {
    // Six fixtures at 50 (right winner) = 300, against four at 100 = 400.
    const you = scores(50, 50, 50, 50, 50, 50, 0, 0, 0, 0)
    const them = scores(0, 0, 0, 0, 0, 0, 100, 100, 100, 100)
    const s = duelScoreline(you, them)
    expect(s.yourFixtures).toBe(6)
    expect(s.theirFixtures).toBe(4)
    expect(s.yourPoints).toBeLessThan(s.theirPoints)

    const verdict = duelVerdict(s, 'lost')
    expect(verdict.outcome).toBe('lost')
    expect(verdict.scorelineDisagrees, 'the card would show 6-4 over "they beat you"').toBe(true)
  })

  it('Results depth: it can never disagree, since every fixture is 100 or 0', () => {
    for (const [a, b] of [[4, 2], [1, 5], [3, 3]] as const) {
      const you = results(...Array.from({ length: 10 }, (_, i) => (i < a ? 1 : 0) as 0 | 1))
      const them = results(...Array.from({ length: 10 }, (_, i) => (i >= 10 - b ? 1 : 0) as 0 | 1))
      const s = duelScoreline(you, them)
      const result = s.yourPoints > s.theirPoints ? 'won'
        : s.yourPoints === s.theirPoints ? 'tied' : 'lost'
      expect(duelVerdict(s, result).scorelineDisagrees, `${a} v ${b}`).toBe(false)
    }
  })
})

describe('the decisive fixture', () => {
  it('is the tightest game that would have flipped the result', () => {
    // Margin 100. Fixture 4 (diff 100, swing 200) flips it; fixture 1 is level.
    const n = decisiveFixture(results(1, 1, 1, 1, 0), results(1, 1, 1, 0, 0))
    expect(n).toBe(4)
  })

  it('⚠ is NULL when no single fixture decided it, rather than naming one anyway', () => {
    // Won by three fixtures: flipping any one still leaves a lead.
    expect(decisiveFixture(results(1, 1, 1, 1), results(1, 0, 0, 0))).toBeNull()
  })

  it('is null on a draw — nothing was decided', () => {
    expect(decisiveFixture(results(1, 0), results(0, 1))).toBeNull()
  })

  it('prefers the CLOSEST qualifying fixture when several would flip it', () => {
    // Margin 50. Both fixture 1 (diff 50, swing 100) and fixture 2 (diff 100,
    // swing 200) would flip it; the tightest is the truer story.
    const you = scores(100, 100)
    const them = scores(50, 0)
    // you 200, them 50 -> margin 150; swing must exceed 150.
    // f1 swing 100 (no), f2 swing 200 (yes) -> f2.
    expect(decisiveFixture(you, them)).toBe(2)
  })
})

describe('the best call', () => {
  it('is where you gained most, which is not always the decisive fixture', () => {
    // Won by three fixtures, so nothing is decisive; the best call still is.
    const you = scores(100, 50, 100, 100)
    const them = scores(0, 50, 75, 0)
    expect(decisiveFixture(you, them)).toBeNull()
    // Gains: f1 +100, f2 0, f3 +25, f4 +100. First maximum wins.
    expect(bestCall(you, them)).toBe(1)
  })

  it('⚠ is null when you gained on nothing — a shutout defeat has no best call', () => {
    expect(bestCall(results(0, 0, 0), results(1, 1, 1))).toBeNull()
  })

  it('ignores fixtures you merely drew', () => {
    expect(bestCall(results(1, 1), results(1, 0))).toBe(2)
  })
})

describe('the streak', () => {
  const d = (at: string, a: string, b: string | null, result: StoredDuelResult | null) =>
    ({ entry_a: a, entry_b: b, result, settled_at: at })
  const ME = 'me'

  it('counts consecutive results back from the most recent', () => {
    const duels = [
      d('2026-08-01', ME, 'x', 'a'),
      d('2026-08-08', ME, 'y', 'a'),
      d('2026-08-15', 'z', ME, 'b'),
    ]
    expect(duelStreak(duels, ME)).toEqual({ outcome: 'won', run: 3 })
  })

  it('stops at the first different result', () => {
    const duels = [
      d('2026-08-01', ME, 'x', 'a'),
      d('2026-08-08', ME, 'y', 'b'),
      d('2026-08-15', ME, 'z', 'a'),
    ]
    expect(duelStreak(duels, ME)).toEqual({ outcome: 'won', run: 1 })
  })

  it('⚠ orders by settled_at, not by array order or matchweek number', () => {
    // Rounds are played out of numerical order (101), so the sequence must come
    // from when they were DECIDED.
    const duels = [
      d('2026-08-15', ME, 'x', 'b'),  // most recent, listed first
      d('2026-08-01', ME, 'y', 'a'),
    ]
    expect(duelStreak(duels, ME)).toEqual({ outcome: 'lost', run: 1 })
  })

  it('⚠ a bye neither counts nor breaks the run — the draw hands those out', () => {
    const duels = [
      d('2026-08-01', ME, 'x', 'a'),
      d('2026-08-08', ME, null, 'none'),
      d('2026-08-15', ME, 'y', 'a'),
    ]
    expect(duelStreak(duels, ME)).toEqual({ outcome: 'won', run: 2 })
  })

  it('an opponent who left neither counts nor breaks the run', () => {
    const duels = [
      d('2026-08-01', ME, 'x', 'a'),
      d('2026-08-08', 'gone', ME, 'none'),
      d('2026-08-15', ME, 'y', 'a'),
    ]
    expect(duelStreak(duels, ME)).toEqual({ outcome: 'won', run: 2 })
    expect(duelForm(duels, ME)).toEqual(['won', 'bye', 'won'])
  })

  it('is null when nothing has settled', () => {
    expect(duelStreak([d('', ME, 'x', null)].map(x => ({ ...x, settled_at: null })), ME)).toBeNull()
  })
})

describe('a called-out match counts twice', () => {
  // You called match 2 and were right on it; they were not.
  const picks = new Map([['you', results(1, 1, 0)], ['them', results(1, 0, 1)]])
  const call = { chip: 'call' as const, fixture: 2, effect: 100, effectEntryId: 'you' }

  it('for whoever scored more on it, so the points are the duel’s', () => {
    const w = withCalls(picks, [call])
    expect(w.get('you')!.get(2)).toBe(200)
    const s = duelScoreline(w.get('you'), w.get('them'))
    expect([s.yourPoints, s.theirPoints]).toEqual([300, 200])
    expect([s.yourFixtures, s.theirFixtures]).toEqual([1, 1])
  })
  it('and it is the match the duel turned on', () => {
    const w = withCalls(picks, [call])
    const lone = withCalls(new Map([['you', results(1, 1)], ['them', results(1, 0)]]), [call])
    expect(decisiveFixture(lone.get('you'), lone.get('them'))).toBe(2)
    expect(bestCall(w.get('you'), w.get('them'))).toBe(2)
  })
  it('one that changed nothing changes nothing here, and the season’s points are left alone', () => {
    const w = withCalls(picks, [{ ...call, effect: 0, effectEntryId: null }, { chip: 'stakes', fixture: null, effect: 1000, effectEntryId: null }])
    expect(w.get('you')).toEqual(picks.get('you'))
    withCalls(picks, [call])
    expect(picks.get('you')!.get(2)).toBe(100)
  })
})
