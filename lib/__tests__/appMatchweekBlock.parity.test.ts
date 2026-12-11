// =============================================================
// The app's Matchweek block says what the website's Matchweek tile says.
// =============================================================
// `matchweekBlock` (mobile/lib/poolCardBlocks.ts) is the website's
// `matchweekTile` (lib/league/matchweekTile.ts) written out again, because the
// app cannot import the website's lib/. Item 9, step 5 gave the app the
// matchweek being played; this keeps the two rules one rule.

import { describe, expect, it } from 'vitest'
import { matchweekTile } from '@/lib/league/matchweekTile'
import { matchweekBlock } from '../../mobile/lib/poolCardBlocks'

const CASES: Array<{ name: string; inPlay: number | null; open: number | null; count: number | null }> = [
  { name: 'a weekend: in play and the next open', inPlay: 15, open: 16, count: 38 },
  { name: 'midweek: nothing in play', inPlay: null, open: 16, count: 38 },
  { name: 'the last matchweek being played', inPlay: 38, open: null, count: 38 },
  { name: 'the season over', inPlay: null, open: null, count: 38 },
  { name: 'a season of unknown length', inPlay: null, open: 3, count: null },
  { name: 'eighteen clubs', inPlay: null, open: 20, count: 34 },
]

describe('matchweekBlock = matchweekTile', () => {
  it.each(CASES)('$name', ({ inPlay, open, count }) => {
    const tile = matchweekTile({ inPlayMatchweekNumber: inPlay, openMatchweekNumber: open, matchweekCount: count })
    const block = matchweekBlock({
      leagueMode: 'pickem',
      openMatchweek: open,
      inPlayMatchweek: inPlay,
      matchweekCount: count,
      showdown: null,
      lms: null,
      table: null,
    })
    if (block.kind !== 'stat') throw new Error('expected a stat block')
    expect(block.value).toBe(tile.number === null ? '—' : String(tile.number))
    expect(block.sub).toBe(tile.caption)
  })

  it('a Home payload cached before the update (no in-play field) shows the open matchweek', () => {
    const block = matchweekBlock({
      leagueMode: 'pickem',
      openMatchweek: 16,
      matchweekCount: 38,
      showdown: null,
      lms: null,
      table: null,
    })
    expect(block).toMatchObject({ kind: 'stat', value: '16', sub: 'of 38' })
  })
})
