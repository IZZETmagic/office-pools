import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  WALKOUT_NAME_MAX,
  ordinal,
  pointsText,
  standingText,
  walkoutName,
  walkoutStrings,
  type WalkoutSideFacts,
} from '../walkoutCard'

const priya: WalkoutSideFacts = { name: 'Priya Nair', record: { won: 3, tied: 1, lost: 2 }, duelPoints: 1750, rank: 3 }
const sarah: WalkoutSideFacts = { name: 'Sarah Chen', record: { won: 4, tied: 1, lost: 1 }, duelPoints: 2250, rank: 1 }
const LINES = ['Sees draws everywhere', 'Four wins, one tie, one defeat', 'Fighting out of 1st place'] as const

describe('walkoutStrings', () => {
  it("prints v1's example exactly", () => {
    expect(walkoutStrings(7, priya, sarah, LINES)).toEqual({
      matchweekCaps: 'MATCHWEEK 7',
      matchweekTitle: 'Matchweek 7',
      youName: 'Priya Nair',
      youLine: 'You · 3rd · 3W 1T 2L',
      line1: LINES[0],
      line2: LINES[1],
      line3: LINES[2],
      themNameCaps: 'SARAH CHEN',
      themSub: '1st · 4W 1T 1L',
      themName: 'Sarah Chen',
      youRecord: '3W 1T 2L',
      youPoints: '1,750',
      youStanding: '3rd',
      themRecord: '4W 1T 1L',
      themPoints: '2,250',
      themStanding: '1st',
    })
  })

  it('leaves the rank out before there is one, and never prints 0th', () => {
    const s = walkoutStrings(1, { ...priya, rank: null, record: { won: 0, tied: 0, lost: 0 }, duelPoints: 0 },
      { ...sarah, rank: null }, LINES)
    expect(s.youLine).toBe('You · 0W 0T 0L')
    expect(s.themSub).toBe('4W 1T 1L')
    expect(s.youStanding).toBe('–')
    expect(s.themStanding).toBe('–')
    expect(standingText(0)).toBe('–')
  })

  it('a bye leaves every red-corner slot empty', () => {
    const s = walkoutStrings(9, priya, null, null)
    expect([s.themName, s.themNameCaps, s.themSub, s.themRecord, s.themPoints, s.themStanding, s.line1])
      .toEqual(['', '', '', '', '', '', ''])
  })

  it('passes the announcer lines through verbatim — joiners and all', () => {
    const wj = 'Goes 2–⁠1 more than any other score'
    expect(walkoutStrings(7, priya, sarah, [wj, 'b', 'c']).line1).toBe(wj)
  })
})

describe('the small formatters', () => {
  it.each([[1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [11, '11th'], [12, '12th'], [13, '13th'],
    [21, '21st'], [22, '22nd'], [23, '23rd'], [101, '101st'], [111, '111th']])('%i → %s', (n, s) => {
    expect(ordinal(n)).toBe(s)
  })

  it('cuts a long name with an ellipsis, by characters not bytes', () => {
    expect(walkoutName('Borussia Mönchengladbach')).toBe('Borussia Mönchengladbach')
    const long = 'Christopher Montgomery-Wellington III'
    const cut = walkoutName(long)
    expect([...cut].length).toBe(WALKOUT_NAME_MAX)
    expect(cut.endsWith('…')).toBe(true)
    expect(walkoutName('   ')).toBe('Unknown')
  })

  it('points read the way the duel card prints them', () => {
    expect(pointsText(2250)).toBe('2,250')
    expect(pointsText(0)).toBe('0')
  })
})

describe('the Rive file agrees', () => {
  // ⚠ The keys ARE the file's property names. A slot renamed on one side only
  // shows the file's example text ("Priya Nair") to a real member.
  it("every string slot is one of the file's string properties, and none is missing", () => {
    const rml = readFileSync(join(__dirname, '../../../assets/showdown-walkout-rive/walkout.rml'), 'utf8')
    const inFile = [...rml.matchAll(/<ViewModelPropertyString name="([^"]+)"/g)].map((m) => m[1]).sort()
    const ours = Object.keys(walkoutStrings(1, priya, sarah, LINES)).sort()
    expect(ours).toEqual(inFile)
  })
})
