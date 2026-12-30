// =============================================================
// The walk-out's announcer lines — the approved line bank, pinned
// =============================================================
// Every rule here is a sentence a member reads about another member, on a big
// screen, under a spotlight. A wrong one is not an error anybody sees in a log;
// it is "Fighting out of 3rd place" about somebody sitting 5th, or a reveal
// spoiled by the line that was meant to build up to it.
//
// The bank: drafts/2026-12-16_showdown_walkout_review/line-bank.md (approved by
// Ryan, 2026-12-19).

import { describe, it, expect } from 'vitest'

import { rate, type OpponentDossier, type ClubLean } from '@/lib/scouting/opponent'
import type { DuelRow } from '../duels'
import {
  walkoutLines,
  finishLine,
  WALKOUT_WORDINGS,
  type WalkoutLinesInput,
} from '../walkoutLines'

const NBSP = ' '
const WJ = '⁠'
/** What a reader sees: the invisible joiners removed, the no-break space as a space. */
const visible = (s: string) => s.replaceAll(WJ, '').replaceAll(NBSP, ' ')

// ---- fixtures ---------------------------------------------------------------

const club = (name: string) => ({
  clubId: `c-${name}`,
  externalClubId: 1,
  name,
  abbreviation: name.slice(0, 3).toUpperCase(),
  crestUrl: null,
})

const lean = (name: string, seen: number, backed: number): ClubLean => ({
  club: club(name),
  seen,
  backed,
  backedRight: 0,
  backedPlayed: 0,
  opposed: 0,
  backedHome: rate(0, 0),
  backedAway: rate(0, 0),
})

/**
 * A dossier with nothing unusual in it: 100 picks that call draws and home wins
 * exactly as often as the league produced them, and 2.7 goals a game against a
 * league that scored 2.7. No habit fires until a test pushes one.
 */
function dossier(over: Partial<OpponentDossier> = {}): OpponentDossier {
  return {
    entry: 'them',
    picks: 100,
    scored: 100,
    hitRate: rate(50, 100),
    exactCount: 0,
    pointsPerFixture: 1,
    form: [],
    mostBacked: null,
    mostOpposed: null,
    blindSpot: null,
    baseline: {
      played: 100,
      goalsPerGame: 2.7,
      drawRate: rate(25, 100),
      homeWinRate: rate(45, 100),
    },
    fingerprint: {
      signature: { score: '1–0', share: rate(10, 100) },
      goalsPerPrediction: 2.7,
      theirDrawRate: rate(25, 100),
      theirHomeWinRate: rate(45, 100),
      hasPredictedNil: true,
      hasScorelines: true,
    },
    reliability: null,
    contrarian: null,
    read: '',
    lifetime: null,
    ...over,
  }
}

/** The same dossier with only the fingerprint changed. */
const withPrint = (fp: Partial<OpponentDossier['fingerprint']>) =>
  dossier({ fingerprint: { ...dossier().fingerprint, ...fp } })

let duelSeq = 0
/** One duel, settled at `day` (an ISO date), scored on the 500 / 250 / 0 scale. */
function duel(
  mw: number,
  a: string,
  b: string | null,
  pa: number | null,
  pb: number | null,
  day: string | null,
): DuelRow {
  duelSeq++
  return {
    duel_id: `d${duelSeq}`,
    matchweek_number: mw,
    entry_a: a,
    entry_b: b,
    accuracy_a: null,
    accuracy_b: null,
    points_a: pa,
    points_b: pb,
    result: !day ? null : b === null ? 'none' : pa === W ? 'a' : pb === W ? 'b' : 'draw',
    settled_at: day ? `${day}T18:00:00Z` : null,
  }
}

const W = 500, T = 250, L = 0

function input(over: Partial<WalkoutLinesInput> = {}): WalkoutLinesInput {
  return {
    matchweek: 7,
    viewerEntry: 'you',
    opponentEntry: 'them',
    dossier: dossier(),
    duels: [],
    lastSettledTotals: null,
    rank: null,
    career: { otherPools: 3, otherLeaguePools: 2, showdownBefore: true },
    ...over,
  }
}

const line1 = (i: WalkoutLinesInput) => walkoutLines(i).kinds[0]
const line2 = (i: WalkoutLinesInput) => walkoutLines(i).kinds[1]
const text = (i: WalkoutLinesInput, n: 0 | 1 | 2) => visible(walkoutLines(i).lines[n])

// ---- the wording picker -------------------------------------------------------

describe('the matchweek picks the wording, nothing else does', () => {
  it('takes wording (matchweek mod count), so matchweek 7 of three takes the second', () => {
    const i = input({ dossier: withPrint({ theirDrawRate: rate(40, 100) }) })
    expect(text({ ...i, matchweek: 6 }, 0)).toBe('Sees draws everywhere')
    expect(text({ ...i, matchweek: 7 }, 0)).toBe('Never afraid to call a draw')
    expect(text({ ...i, matchweek: 8 }, 0)).toBe('Calls more draws than the league produces')
  })

  it('never uses the same words two weeks running for a type with two or more', () => {
    const i = input({ dossier: withPrint({ theirHomeWinRate: rate(60, 100) }) })
    for (let mw = 1; mw < 38; mw++) {
      expect(text({ ...i, matchweek: mw }, 0)).not.toBe(text({ ...i, matchweek: mw + 1 }, 0))
    }
  })

  it('gives the same lines for the same duel every time (no dice)', () => {
    const i = input({
      dossier: withPrint({ theirDrawRate: rate(40, 100) }),
      duels: [duel(1, 'them', 'x', W, L, '2026-08-16')],
      rank: 2,
    })
    expect(walkoutLines(i)).toEqual(walkoutLines(i))
  })
})

// ---- line 1 -------------------------------------------------------------------

describe('line 1: who they are', () => {
  it('fires "draws, often" at 12 points over the league and not at 11', () => {
    expect(line1(input({ dossier: withPrint({ theirDrawRate: rate(37, 100) }) }))).toBe('draws_often')
    expect(line1(input({ dossier: withPrint({ theirDrawRate: rate(36, 100) }) }))).toBe('no_clear_habit')
  })

  it('says "almost never" only at 10% or under, and the weaker line above it', () => {
    expect(line1(input({ dossier: withPrint({ theirDrawRate: rate(10, 100) }) }))).toBe('draws_rarely')
    expect(line1(input({ dossier: withPrint({ theirDrawRate: rate(13, 100) }) }))).toBe('draws_less')
    expect(line1(input({ dossier: withPrint({ theirDrawRate: rate(14, 100) }) }))).toBe('no_clear_habit')
  })

  it('reads goals against what the league actually scored, both ways', () => {
    expect(line1(input({ dossier: withPrint({ goalsPerPrediction: 3.2 }) }))).toBe('goals_lots')
    expect(line1(input({ dossier: withPrint({ goalsPerPrediction: 2.2 }) }))).toBe('goals_few')
    expect(line1(input({ dossier: withPrint({ goalsPerPrediction: 2.8 }) }))).toBe('no_clear_habit')
  })

  it('reads the home lean both ways at 10 points', () => {
    expect(line1(input({ dossier: withPrint({ theirHomeWinRate: rate(55, 100) }) }))).toBe('home_side')
    expect(line1(input({ dossier: withPrint({ theirHomeWinRate: rate(35, 100) }) }))).toBe('away_side')
    expect(line1(input({ dossier: withPrint({ theirHomeWinRate: rate(54, 100) }) }))).toBe('no_clear_habit')
  })

  it('names a favourite score at 20% of their scorelines', () => {
    const i = input({ dossier: withPrint({ signature: { score: '2–1', share: rate(20, 100) } }) })
    expect(line1(i)).toBe('favourite_score')
    expect(text({ ...i, matchweek: 6 }, 0)).toBe('Goes 2–1 more than any other score')
    expect(line1(input({ dossier: withPrint({ signature: { score: '2–1', share: rate(19, 100) } }) })))
      .toBe('no_clear_habit')
  })

  it('says "never a 0–0" only over 20+ scorelines, none of them 0–0', () => {
    const none = { hasPredictedNil: false }
    expect(line1(input({ dossier: withPrint({ ...none, signature: { score: '1–0', share: rate(2, 20) } }) })))
      .toBe('never_nil')
    expect(line1(input({ dossier: withPrint({ ...none, signature: { score: '1–0', share: rate(2, 19) } }) })))
      .toBe('no_clear_habit')
    expect(line1(input({ dossier: withPrint({ signature: { score: '1–0', share: rate(2, 40) } }) })))
      .toBe('no_clear_habit')
  })

  it('never gives a scoreline habit to a history with no scorelines in it', () => {
    // A Results-only member: the dossier withholds every scoreline figure.
    const results = withPrint({
      signature: null,
      goalsPerPrediction: null,
      hasPredictedNil: false,
      hasScorelines: false,
    })
    expect(line1(input({ dossier: results }))).toBe('no_clear_habit')
  })

  it('calls one club at 80% of its games over 5+, with figures in "x of y"', () => {
    const i = input({ dossier: dossier({ mostBacked: lean('Arsenal', 10, 9) }) })
    expect(line1(i)).toBe('one_club')
    expect(text({ ...i, matchweek: 6 }, 0)).toBe('Arsenal loyalist')
    expect(text({ ...i, matchweek: 7 }, 0)).toBe('Backed Arsenal in 9 of 10')
    expect(line1(input({ dossier: dossier({ mostBacked: lean('Arsenal', 10, 7) }) }))).toBe('no_clear_habit')
    expect(line1(input({ dossier: dossier({ mostBacked: lean('Arsenal', 4, 4) }) }))).toBe('no_clear_habit')
  })

  it('calls the contrarian only when they are right on half of it', () => {
    const c = (a: number, r: number) =>
      input({ dossier: dossier({ contrarian: { against: rate(a, 100), andRight: rate(r, a) } }) })
    expect(line1(c(25, 13))).toBe('against_crowd')
    expect(line1(c(25, 12))).toBe('no_clear_habit')
    expect(line1(c(24, 24))).toBe('no_clear_habit')
  })

  it('picks the habit furthest past its threshold', () => {
    // Draws: 24 points over a 12-point bar = 2.0. Home: 12 over a 10-point bar = 1.2.
    const i = input({
      dossier: withPrint({ theirDrawRate: rate(49, 100), theirHomeWinRate: rate(57, 100) }),
    })
    expect(line1(i)).toBe('draws_often')
  })

  it('never says anything about a weakness', () => {
    const i = input({ dossier: dossier({ blindSpot: lean('Arsenal', 10, 8) }) })
    for (let mw = 1; mw <= 6; mw++) {
      expect(walkoutLines({ ...i, matchweek: mw }).lines.join(' ')).not.toMatch(/problem/i)
    }
  })

  it('falls back by how new they are', () => {
    const few = dossier({ picks: 3 })
    expect(line1(input({ dossier: few, career: { otherPools: 0, otherLeaguePools: 0, showdownBefore: false } })))
      .toBe('new_to_sportpool')
    expect(line1(input({ dossier: few, career: { otherPools: 2, otherLeaguePools: 0, showdownBefore: false } })))
      .toBe('first_league_season')
    expect(line1(input({ dossier: few, career: { otherPools: 2, otherLeaguePools: 1, showdownBefore: false } })))
      .toBe('unknown_quantity')
  })

  it('counts the lifetime sample, not just this pool, before falling back', () => {
    // Three picks here, 300 across their league history: a known quantity.
    const d = dossier({
      picks: 3,
      lifetime: { picks: 300, pools: 3, competitions: 1, droppedConflicts: 0, thin: false },
    })
    expect(line1(input({ dossier: d }))).toBe('no_clear_habit')
  })
})

// ---- line 2 -------------------------------------------------------------------

describe('line 2: how they are going', () => {
  it('a week the opponent had left is not a meeting', () => {
    const left = { ...duel(3, 'you', 'them', T, L, '2026-09-06'), result: 'none' as const }
    expect(line2(input({ matchweek: 9, duels: [left] }))).not.toBe('rematch')
  })

  it('a draw that paid the viewer 0 is still a draw', () => {
    const drawn = (pa: number) => ({ ...duel(3, 'you', 'them', pa, T, '2026-09-06'), result: 'draw' as const })
    const at = (pa: number) => input({ matchweek: 9, duels: [drawn(pa)] })
    expect(line2(at(0))).toBe('rematch')
    expect(text(at(0), 1)).toBe(text(at(T), 1))
  })

  it('leads with a rematch, told from the VIEWER\'s side', () => {
    const met = (you: number, them: number) =>
      input({ duels: [duel(2, 'them', 'you', them, you, '2026-08-23')], matchweek: 6 })
    expect(text(met(W, L), 1)).toBe('Rematch — you took round one')
    expect(text(met(L, W), 1)).toBe('Rematch — they took round one')
    expect(text(met(T, T), 1)).toBe('Rematch — round one was a tie')
  })

  it('beats a winning run, because your own history comes first', () => {
    const i = input({
      duels: [
        duel(1, 'them', 'you', W, L, '2026-08-16'),
        duel(2, 'them', 'x', W, L, '2026-08-23'),
        duel(3, 'them', 'y', W, L, '2026-08-30'),
      ],
    })
    expect(line2(i)).toBe('rematch')
  })

  it('names the LAST meeting from round three on, by when it settled, not by number', () => {
    // Matchweek 9 was played before matchweek 2 here: the last meeting is mw 2.
    const i = input({
      matchweek: 7,
      duels: [
        duel(2, 'you', 'them', L, W, '2026-10-01'),
        duel(9, 'you', 'them', W, L, '2026-09-01'),
      ],
    })
    expect(text(i, 1)).toBe('Round three — they won the last one')
    expect(text({ ...i, matchweek: 6 }, 1)).toBe('Rematch — they took the last one')
  })

  it('counts a winning run past a bye but not past a tie', () => {
    const run = input({
      duels: [
        duel(1, 'them', 'x', W, L, '2026-08-16'),
        duel(2, 'them', null, T, null, '2026-08-23'),
        duel(3, 'them', 'y', W, L, '2026-08-30'),
        duel(4, 'them', 'z', W, L, '2026-09-13'),
      ],
      matchweek: 6,
    })
    expect(text(run, 1)).toBe('Three wins on the bounce')

    const broken = input({
      duels: [
        duel(1, 'them', 'x', W, L, '2026-08-16'),
        duel(2, 'them', 'w', T, T, '2026-08-23'),
        duel(3, 'them', 'y', W, L, '2026-08-30'),
        duel(4, 'them', 'z', W, L, '2026-09-13'),
      ],
      matchweek: 6,
    })
    expect(text(broken, 1)).toBe('Unbeaten in four')
  })

  it('finds the top score in the last settled matchweek, shared tops included, zero never', () => {
    const played = [duel(1, 'them', 'x', L, W, '2026-08-16')]
    const top = (totals: [string, number][]) =>
      line2(input({ duels: played, lastSettledTotals: new Map(totals) }))
    expect(top([['them', 9], ['x', 7]])).toBe('top_score')
    expect(top([['them', 9], ['x', 9]])).toBe('top_score')
    expect(top([['them', 7], ['x', 9]])).toBe('record')
    expect(top([['them', 0], ['x', 0]])).toBe('record')
  })

  it('counts exact scores in this pool at three or more', () => {
    const played = [duel(1, 'them', 'x', L, W, '2026-08-16')]
    expect(line2(input({ duels: played, dossier: dossier({ exactCount: 3 }) }))).toBe('exact_scores')
    expect(line2(input({ duels: played, dossier: dossier({ exactCount: 2 }) }))).toBe('record')
  })

  it('says the record in words, wins first, leaving out the zeros', () => {
    const rec = (...results: number[]) =>
      text(input({
        duels: results.map((p, k) => duel(k + 1, 'them', `o${k}`, p, 500 - p, `2026-08-${10 + k}`)),
      }), 1)
    expect(rec(W, L, T, L)).toBe('One win, one tie, two defeats')
    expect(rec(L, W, L, W)).toBe('Two wins, two defeats')
    expect(rec(T, L)).toBe('One tie, one defeat')
    expect(rec(W, W)).toBe('Perfect so far — two from two')
    // Decision 1 (Ryan, 2026-12-19): no wins and no ties still gets a line.
    expect(rec(L, L)).toBe('Chasing a first win')
  })

  it('tells a Showdown debut from a veteran\'s first fight', () => {
    const fresh = input({ matchweek: 6 })
    expect(text(fresh, 1)).toBe('First fight of the season')
    expect(text({ ...fresh, career: { otherPools: 0, otherLeaguePools: 0, showdownBefore: false } }, 1))
      .toBe('Making their Showdown debut')
  })

  it('treats a bye as no fight at all', () => {
    const byeOnly = input({ duels: [duel(1, 'them', null, T, null, '2026-08-16')], matchweek: 6 })
    expect(line2(byeOnly)).toBe('first_fight')
  })
})

// ---- line 3 -------------------------------------------------------------------

describe('line 3: where they stand', () => {
  const settled = [duel(1, 'them', 'x', W, L, '2026-08-16')]

  it('starts everyone level until a duel in the pool has settled', () => {
    expect(text(input({ rank: 1, matchweek: 6 }), 2)).toBe('Everyone starts level')
    expect(text(input({ rank: 1, matchweek: 6, duels: [duel(1, 'a', 'b', null, null, null)] }), 2))
      .toBe('Everyone starts level')
  })

  it('gives the leader their own lines', () => {
    expect(text(input({ duels: settled, rank: 1, matchweek: 6 }), 2)).toBe('Comes in top of the pool')
  })

  it('reads the place as an ordinal, the bottom one included', () => {
    const at = (rank: number) => text(input({ duels: settled, rank, matchweek: 6 }), 2)
    expect(at(2)).toBe('Fighting out of 2nd place')
    expect(at(3)).toBe('Fighting out of 3rd place')
    expect(at(11)).toBe('Fighting out of 11th place')
    expect(at(21)).toBe('Fighting out of 21st place')
    // Decision 2 (Ryan, 2026-12-19): the bottom place says its number, never "last".
    expect(at(10)).toBe('Fighting out of 10th place')
  })

  it('never says last or bottom in any wording', () => {
    // Nor "3rd of 10": no wording has a pool-size placeholder to fill, which
    // the placeholder test below pins.
    for (const ws of Object.values(WALKOUT_WORDINGS.line3)) {
      for (const w of ws) expect(w).not.toMatch(/\b(last|bottom)\b/i)
    }
  })

  it('has a line for someone with no place on the board yet', () => {
    expect(line3Kind(input({ duels: settled, rank: null }))).toBe('unranked')
  })
})

const line3Kind = (i: WalkoutLinesInput) => walkoutLines(i).kinds[2]

// ---- typography and length -----------------------------------------------------

describe('typography', () => {
  it('joins the last two words so no line ends on one word', () => {
    expect(finishLine('Has never predicted a 0–0')).toBe(`Has never predicted a${NBSP}0${'–'}${WJ}0`)
  })

  it('keeps a score and a hyphenated word whole (Rive breaks after a dash)', () => {
    // Measured 2026-12-19: Rive broke "10–10" as "10–" / "10", and "go-to" as
    // "go-" / "to". A word joiner after the dash stops both and draws nothing.
    expect(finishLine('Their go-to score is 4–3')).toBe(`Their go-${WJ}to score is${NBSP}4–${WJ}3`)
    expect(finishLine('Rematch — they took round one')).toBe(`Rematch — they took round${NBSP}one`)
  })

  it('capitalises a line that opens on a number', () => {
    expect(finishLine('three wins on the bounce')).toBe(`Three wins on the${NBSP}bounce`)
  })
})

describe('every wording fits the card with the longest real values', () => {
  // Measured in the Rive file at 30 pt in the 342 px box: about 21 characters a
  // line, so 42 is two lines. A long club name may push one line to three — the
  // longest in the database is "Borussia Mönchengladbach" (24), and "Backed
  // Borussia Mönchengladbach in 12 of 14" rendered on three — so a club line may
  // run to 44. Four lines would hit the progress ticks.
  const LONGEST: Record<string, string> = {
    '{club}': 'Borussia Mönchengladbach',
    '{score}': '4–3',
    '{n}': 'seven',
    '{backed}': '12',
    '{seen}': '14',
    '{round}': 'seven',
    '{place}': '10th',
  }
  const fill = (w: string) => w.replace(/\{\w+\}/g, (k) => LONGEST[k] ?? k)
  const all = Object.values(WALKOUT_WORDINGS).flatMap((group) =>
    Object.values(group).flatMap((ws) => ws as readonly string[]),
  )

  it('has at least two wordings for every type', () => {
    for (const group of Object.values(WALKOUT_WORDINGS)) {
      for (const [kind, ws] of Object.entries(group)) {
        expect((ws as readonly string[]).length, kind).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it.each(all)('"%s" fits', (w) => {
    const limit = w.includes('{club}') ? 44 : 42
    expect(visible(finishLine(fill(w))).length).toBeLessThanOrEqual(limit)
  })

  it('only ever fills from facts, never a name', () => {
    const allowed = new Set(Object.keys(LONGEST))
    for (const w of all) {
      for (const p of w.match(/\{\w+\}/g) ?? []) expect(allowed.has(p), `${w}: ${p}`).toBe(true)
    }
  })

  it('never uses betting words', () => {
    for (const w of all) expect(w).not.toMatch(/\b(bet|bets|odds|value|punt|hand|tip)\b/i)
  })
})

// ---- the line bank's own examples ----------------------------------------------

describe("the line bank's examples (line-bank.md → Examples)", () => {
  // A 10-member Scores pool. Sarah calls draws far more than the league
  // produces; Tom has never predicted a 0–0; Aisha backs Arsenal.
  const sarah = withPrint({ theirDrawRate: rate(45, 100) })
  const tom = withPrint({ hasPredictedNil: false, signature: { score: '2–1', share: rate(8, 60) } })
  const aisha = dossier({ mostBacked: lean('Arsenal', 10, 9) })
  const lines = (i: WalkoutLinesInput) => walkoutLines(i).lines.map(visible)

  it('Sarah in matchweek 1, a Showdown veteran', () => {
    expect(lines(input({ matchweek: 1, dossier: sarah }))).toEqual([
      'Never afraid to call a draw', 'Back for another season', 'All square at the start',
    ])
  })

  it('Sarah in matchweek 8, top of the pool and unbeaten in four', () => {
    const duels = [
      // Win, win, tie, win: one win in a row, four without defeat. (Tie then
      // three wins would be a winning run, which comes first.)
      duel(4, 'them', 'a', W, L, '2026-09-13'),
      duel(5, 'them', 'b', W, L, '2026-09-20'),
      duel(6, 'them', 'c', T, T, '2026-09-27'),
      duel(7, 'them', 'd', W, L, '2026-10-04'),
    ]
    expect(lines(input({ matchweek: 8, dossier: sarah, duels, rank: 1 }))).toEqual([
      'Calls more draws than the league produces', 'Unbeaten in four', 'The pool leader',
    ])
  })

  it('Tom in matchweek 8, 4th on three straight wins', () => {
    const duels = [
      duel(5, 'them', 'b', W, L, '2026-09-20'),
      duel(6, 'them', 'c', W, L, '2026-09-27'),
      duel(7, 'them', 'd', W, L, '2026-10-04'),
    ]
    expect(lines(input({ matchweek: 8, dossier: tom, duels, rank: 4 }))).toEqual([
      'Has never predicted a 0–0', 'Three straight wins', 'Sitting 4th in the pool',
    ])
  })

  it('Aisha in matchweek 17, who beat you in matchweek 8', () => {
    const duels = [duel(8, 'them', 'you', W, L, '2026-10-18')]
    expect(lines(input({ matchweek: 17, dossier: aisha, duels, rank: 6 }))).toEqual([
      'Backed Arsenal in 9 of 10', 'Round two — they won the first', 'Sitting 6th in the pool',
    ])
  })
})
