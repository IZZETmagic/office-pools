import { describe, expect, it } from 'vitest'
import { bracketRows, lmsRows, weekRows, type WeekFixture } from '../picks'

const fx = (id: string, over: Partial<WeekFixture> = {}): WeekFixture => ({
  id, home: 'ARS', away: 'EVE', homeGoals: null, awayGoals: null, status: 'scheduled', ...over,
})

describe('a matchweek before its deadline', () => {
  const rows = weekRows({
    shown: false,
    fixtures: [fx('a'), fx('b', { home: 'BHA', away: 'WOL' }), fx('c', { home: 'CHE', away: 'BUR' })],
    scores: new Map([['a', { home: 3, away: 1 }]]),
    outcomes: new Map([['b', 'draw' as const]]),
    points: new Map(),
  })

  it('says In or Missing', () => {
    expect(rows.map((r) => r.pick)).toEqual(['In', 'In', 'Missing'])
  })

  it('never carries the pick anywhere in what is sent', () => {
    const sent = JSON.stringify(rows)
    expect(sent).not.toMatch(/3–1|3-1|Draw|draw/)
  })

  it('keeps the result and points back too, even if a match in it has been played', () => {
    const [early] = weekRows({
      shown: false,
      fixtures: [fx('a', { homeGoals: 2, awayGoals: 0, status: 'completed' })],
      scores: new Map([['a', { home: 2, away: 0 }]]),
      outcomes: new Map(),
      points: new Map([['a', { type: 'exact', points: 100 }]]),
    })
    // "Exact, 100" beside the score is the pick
    expect(early).toMatchObject({ pick: 'In', score: '2–0', result: null, points: null })
  })
})

describe('a matchweek after its deadline', () => {
  const week = (over: Partial<Parameters<typeof weekRows>[0]>) =>
    weekRows({ shown: true, fixtures: [fx('a', { homeGoals: 2, awayGoals: 0, status: 'completed' })], scores: new Map(), outcomes: new Map(), points: new Map(), ...over })[0]

  it('shows a score pick, its result and points', () => {
    expect(week({ scores: new Map([['a', { home: 2, away: 0 }]]), points: new Map([['a', { type: 'exact', points: 100 }]]) })).toEqual({
      key: 'a', match: 'ARS v EVE', pick: '2–0', score: '2–0', result: { label: 'Exact', tone: 'exact' }, points: 100,
    })
  })

  it('shows a result pick by the side it backs', () => {
    const p = (o: 'home' | 'draw' | 'away') => week({ outcomes: new Map([['a', o]]) }).pick
    expect([p('home'), p('draw'), p('away')]).toEqual(['ARS', 'Draw', 'EVE'])
  })

  it('names each kind of result', () => {
    const r = (type: string, points: number) => week({ scores: new Map([['a', { home: 1, away: 0 }]]), points: new Map([['a', { type, points }]]) }).result
    expect(r('winner_gd', 75)).toEqual({ label: 'Result and margin', tone: 'good' })
    expect(r('winner', 50)).toEqual({ label: 'Result', tone: 'good' })
    expect(r('miss', 0)).toEqual({ label: 'Miss', tone: 'miss' })
  })

  it('says No pick, not Miss, when there was none', () => {
    expect(week({})).toMatchObject({ pick: 'No pick', result: null, points: null })
  })

  it('a match not played yet, or postponed, has no score and no points', () => {
    const later = week({ fixtures: [fx('a')], scores: new Map([['a', { home: 1, away: 1 }]]) })
    expect(later).toMatchObject({ pick: '1–1', score: '', result: null, points: null })
    expect(week({ fixtures: [fx('a', { status: 'postponed' })] }).score).toBe('Postponed')
  })
})

describe('Last Man Standing', () => {
  const base = { shownWeek: (mw: number) => mw < 18, openWeek: 18, alive: true }
  const pick = (matchweek: number, club: string, result: string | null) => ({ matchweek, round: 3, club, result })

  it('hides the club until that week has locked', () => {
    const rows = lmsRows({ ...base, picks: [pick(17, 'Arsenal', 'survived'), pick(18, 'Everton', null)] })
    expect(rows.map((r) => [r.match, r.pick])).toEqual([['Matchweek 18', 'In'], ['Matchweek 17', 'Arsenal']])
    expect(JSON.stringify(rows)).not.toContain('Everton')
  })

  it('says Missing for the open week only while they are still in', () => {
    expect(lmsRows({ ...base, picks: [] }).map((r) => r.pick)).toEqual(['Missing'])
    expect(lmsRows({ ...base, alive: false, picks: [] })).toEqual([])
  })

  it('says how each week went', () => {
    const rows = lmsRows({ ...base, openWeek: null, picks: [pick(16, 'Arsenal', 'survived'), pick(17, 'Leeds', 'eliminated')] })
    expect(rows.map((r) => r.result?.label)).toEqual(['Out', 'Through'])
  })
})

describe('a bracket', () => {
  it('sends nothing before the deadline', () => {
    const picks = [{ matchId: 'm', number: 73, picked: 'Brazil', winner: null }]
    expect(bracketRows({ shown: false, picks })).toEqual([])
    expect(bracketRows({ shown: true, picks })[0]).toMatchObject({ match: 'Match 73', pick: 'Brazil', result: null })
  })
  it('marks a right and a wrong winner', () => {
    const rows = bracketRows({ shown: true, picks: [{ matchId: 'a', number: 73, picked: 'Brazil', winner: 'Brazil' }, { matchId: 'b', number: 74, picked: 'Japan', winner: 'Ghana' }] })
    expect(rows.map((r) => r.result?.tone)).toEqual(['good', 'miss'])
  })
})
