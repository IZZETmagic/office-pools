import { describe, expect, it } from 'vitest'
import { change, linePoints, periodDates, periodFrom, share } from '../dashboard'

const at = (iso: string) => Date.parse(iso)

describe('periods', () => {
  it('days are compared with the days before', () => {
    expect(periodDates('7', at('2026-12-29T12:00:00Z'))).toEqual({ from: '2026-12-22T12:00:00.000Z', before: '2026-12-15T12:00:00.000Z', parts: 7 })
  })
  it('a season starts in August, whichever side of New Year it is', () => {
    expect(periodDates('season', at('2026-12-29T12:00:00Z')).from).toBe('2026-08-01T00:00:00.000Z')
    expect(periodDates('season', at('2027-07-31T23:59:00Z')).from).toBe('2026-08-01T00:00:00.000Z')
    expect(periodDates('season', at('2027-08-01T00:00:00Z')).from).toBe('2027-08-01T00:00:00.000Z')
    expect(periodDates('season', 0).before).toBeNull()
  })
  it('an address with nonsense in it is 30 days', () => expect([periodFrom('x'), periodFrom(null), periodFrom('all')]).toEqual(['30', '30', 'all']))
})

it('a change is a percentage only when there are enough to count', () => {
  expect(change({ n: 109, before: 100 })).toEqual({ words: '+9%', up: true })
  expect(change({ n: 98, before: 100 })).toEqual({ words: '−2%', up: false })
  expect(change({ n: 3, before: 1 })).toEqual({ words: '+2', up: true })
  expect(change({ n: 2, before: 0 })).toEqual({ words: '+2', up: true })
  expect(change({ n: 4, before: 4 })?.words).toBe('Same')
  expect(change({ n: 4, before: null })).toBeNull()
})
it('a share of nobody isn’t 0%', () => expect([share(1, 0), share(0, 5), share(7, 5)]).toEqual([null, 0, 100]))
it('a flat line is drawn through the middle', () => {
  expect(linePoints([2, 2, 2])).toBe('0,14 60,14 120,14')
  expect(linePoints([0, 4])).toBe('0,26 120,2')
  expect(linePoints([5])).toBe('0,14')
})
