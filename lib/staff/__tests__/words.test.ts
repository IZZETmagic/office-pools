import { describe, expect, it } from 'vitest'
import { ordinal, placeWords, whenWords } from '../words'

describe('ordinal', () => {
  it('handles the teens', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111, 192].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th', '192nd'])
  })
})

describe('placeWords', () => {
  it('Last Man Standing never gets a place', () => {
    expect(placeWords({ kind: 'lms', state: 'in', matchweek: null, roundsWon: 0 })).toBe('Still in')
    expect(placeWords({ kind: 'lms', state: 'out', matchweek: 14, roundsWon: 0 })).toBe('Out in Matchweek 14')
    expect(placeWords({ kind: 'lms', state: 'next', matchweek: null, roundsWon: 0 })).toBe('In from the next round')
  })
  it('a pool nobody has scored in has no place', () => {
    expect(placeWords(null)).toBe('—')
    expect(placeWords({ kind: 'place', rank: 3, of: 24 })).toBe('3rd of 24')
  })
})

describe('whenWords', () => {
  const now = new Date(2026, 11, 28, 9, 0).getTime()
  const at = (...a: [number, number, number, number, number]) => whenWords(new Date(...a).toISOString(), now)
  it('says today, yesterday, then the date', () => {
    expect(at(2026, 11, 28, 8, 5)).toBe('Today, 08:05')
    expect(at(2026, 11, 27, 22, 40)).toBe('Yesterday, 22:40')
    expect(at(2026, 11, 29, 19, 30)).toBe('Tomorrow, 19:30')
    expect(at(2026, 11, 18, 7, 0)).toBe('18 Dec, 07:00')
    expect(at(2025, 11, 27, 7, 0)).toBe('27 Dec 2025')
  })
})
