// The chips card and its sheet, as HTML. What they say is decided in lib/league/duelChips.ts and tested there;
// this holds the page to it: every chip is a real button read aloud with its state, and only a chip that can
// be activated has a button to do it.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { ChipMark, ChipTile } from '@/lib/league/duelChips'
import { ChipSheet, OpponentsChips, PlayedChips, YourChips } from '../DuelChips'

const match = (number: number, homeAbbr: string, awayAbbr: string) => ({
  number, homeAbbr, awayAbbr, homeName: homeAbbr, awayName: awayAbbr, homeCrest: null, awayCrest: null,
})
const FIXTURES = [match(192, 'BRI', 'BOU'), match(194, 'EVE', 'AST')]
const LOCK = '2027-01-05T18:30:00Z'

const tile = (over: Partial<ChipTile>): ChipTile => ({ chip: 'stakes', state: 'ready', why: null, ...over })
/** The attribute, not the `disabled:` style. */
const OFF = 'disabled=""'
const buttons = (html: string) => [...html.matchAll(/<button\b[^>]*>/g)].map((m) => m[0])

const card = (tiles: ChipTile[] | null) => renderToStaticMarkup(createElement(YourChips, {
  card: tiles && { meta: '2 left · to MW38', warn: false, tiles },
  lockAt: LOCK, fixtures: FIXTURES, taken: null, onOpen: () => {}, onActivate: async () => null,
}))
const sheet = (over: Partial<Parameters<typeof ChipSheet>[0]>) => renderToStaticMarkup(createElement(ChipSheet, {
  tile: tile({}), fixtures: FIXTURES, taken: null, lockAt: LOCK, onActivate: async () => null, onClose: () => {}, ...over,
}))

describe('Your chips', () => {
  it('three buttons, each read aloud with its name and state', () => {
    const html = card([
      tile({ chip: 'stakes', state: 'active', why: { label: 'Active this matchweek' } }),
      tile({ chip: 'room', state: 'used', why: { label: 'Used in Matchweek 22' } }),
      tile({ chip: 'call', state: 'ready' }),
    ])
    expect(buttons(html)).toHaveLength(3)
    expect(html).toContain('aria-label="Double Stakes, active"')
    expect(html).toContain('aria-label="Take the Room, used"')
    expect(html).toContain('aria-label="The Call-Out"')
    expect(html).toContain('2 left · to MW38')
  })
  it('one that has to wait still opens', () => {
    const html = card([tile({ state: 'idle', why: { label: 'Your opponent is still hidden' } })])
    expect(html).toContain('aria-label="Double Stakes, not available"')
    expect(buttons(html)[0]).not.toContain(OFF)
  })
  it('is not on the page once picks have closed', () => {
    expect(card(null)).toBe('')
  })
})

describe('a chip’s sheet', () => {
  it('ready: what it does, when picks lock, and the button', () => {
    const html = sheet({})
    expect(html).toContain('Win and you get 1,000 instead of 500. Draw or lose and you get nothing.')
    expect(html).toContain('Picks lock in')
    expect(html).toContain('One chip per matchweek. Can’t be taken back.')
    expect(html).toContain('Activate Double Stakes')
    expect(html).not.toContain(OFF)
  })
  it('one that can’t be activated says why and offers no button', () => {
    const html = sheet({ tile: tile({ state: 'used', why: { label: 'Used in Matchweek 22', value: 'Won, +1,000' } }) })
    expect(html).toContain('Used in Matchweek 22')
    expect(html).toContain('Won, +1,000')
    expect(html).not.toContain('Activate')
    expect(buttons(html)).toHaveLength(1)
  })
  it('stays open when picks lock, with nothing left to press', () => {
    const html = sheet({ lockAt: null })
    expect(html).toContain('Picks are locked')
    expect(html).not.toContain('Can’t be taken back')
    expect(buttons(html).at(-1)).toContain(OFF)
  })
  it('The Call-Out lists the matches, and one the opponent called can’t be chosen', () => {
    const html = sheet({ tile: tile({ chip: 'call' }), taken: { fixture: 192, by: 'Sarah' } })
    const rows = buttons(html).filter((b) => b.includes('role="radio"'))
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContain(OFF)
    expect(rows[1]).not.toContain(OFF)
    expect(html).toContain('Sarah called it')
    expect(html).toContain('Choose a match')
  })
  it('The Call-Out stops offering matches once picks lock', () => {
    expect(sheet({ tile: tile({ chip: 'call' }), lockAt: null })).not.toContain('role="radio"')
  })
})

describe('who played what', () => {
  it('one line each, and nothing at all when nobody has', () => {
    expect(renderToStaticMarkup(createElement(PlayedChips, { lines: [] }))).toBe('')
    const html = renderToStaticMarkup(createElement(PlayedChips, { lines: [
      { who: 'You', chip: 'stakes', value: '1,000 or 0' }, { who: 'Sarah', chip: 'room', value: null },
    ] }))
    expect(html).toContain('<b class="font-bold">You</b> played Double Stakes')
    expect(html).toContain('<b class="font-bold">Sarah</b> played Take the Room')
    expect(html).toContain('1,000 or 0')
  })
})

describe('Opponents’ chips', () => {
  const marks = (...states: [ChipMark['state'], number | null][]): ChipMark[] =>
    (['stakes', 'room', 'call'] as const).map((chip, i) => ({ chip, state: states[i][0], matchweek: states[i][1] }))
  const html = (warn = false) => renderToStaticMarkup(createElement(OpponentsChips, {
    card: {
      meta: warn ? 'Last week' : 'To MW38', warn,
      rows: [
        { entryId: 'sarah', thisWeek: true, marks: marks(['left', null], ['active', 24], ['used', 21]) },
        { entryId: 'mia', thisWeek: false, marks: marks(['left', null], ['left', null], ['left', null]) },
      ],
    },
    names: new Map([['sarah', 'Sarah'], ['mia', 'Mia']]),
    people: new Map([['sarah', { user_id: 'u1', full_name: 'Sarah' }]]),
  }))
  const rows = (h: string) => h.split(/<li[ >]/).slice(1)

  it('one row each, with their own three read aloud', () => {
    const [sarah, mia] = rows(html())
    expect(sarah).toContain('Sarah')
    expect(sarah).toContain('aria-label="Double Stakes, left"')
    expect(sarah).toContain('aria-label="Take the Room, active"')
    expect(sarah).toContain('aria-label="The Call-Out, used in Matchweek 21"')
    expect(mia.match(/role="img"/g)).toHaveLength(3)
  })
  it('a tag says when one was used, or that it is active; one that is left has none', () => {
    const [sarah, mia] = rows(html())
    expect(sarah).toContain('>MW21<')
    expect(sarah).toContain('>Active<')
    expect(sarah.match(/grayscale/g)).toHaveLength(1)
    expect(mia).not.toMatch(/>MW|>Active<|grayscale/)
  })
  it('marks this week’s opponent and nobody else', () => {
    const [sarah, mia] = rows(html())
    expect(sarah).toContain('This week')
    expect(mia).not.toContain('This week')
  })
  it('warns in the last week', () => {
    expect(html()).toContain('To MW38')
    expect(html()).not.toContain('text-amber-text')
    expect(html(true)).toContain('text-amber-text')
  })
  it('nothing to press', () => {
    expect(html()).not.toContain('<button')
  })
})
