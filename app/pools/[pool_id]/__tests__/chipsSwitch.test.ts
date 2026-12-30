// The admin's chips card, its two confirm sheets and the Chips card in Scoring Rules, as HTML. What they say is
// decided in lib/league/duelChips.ts; this holds the page to it.

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ChipsConfirmSheet, ChipsSwitchRow } from '../admin/ChipsSettingCard'
import { ChipsRulesCard } from '../LeagueScoringRulesTab'

const text = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')
const row = (over: Partial<Parameters<typeof ChipsSwitchRow>[0]>) => renderToStaticMarkup(createElement(ChipsSwitchRow, {
  on: false, state: { from: null, locked: false, next: 21 }, failed: false, onPress: () => {}, ...over,
}))
const sheet = (turningOn: boolean) => renderToStaticMarkup(createElement(ChipsConfirmSheet, {
  startsAt: turningOn ? 21 : null, onConfirm: async () => null, onClose: () => {},
}))

describe('the switch', () => {
  it('off, ready to turn on', () => {
    const html = row({})
    expect(text(html)).toContain('|Three chips each half|Off|')
    expect(html).toContain('role="switch" aria-checked="false"')
    expect(html).not.toContain('disabled=""')
  })
  it('on, and still able to be undone', () => {
    const html = row({ on: true, state: { from: 21, locked: false, next: 21 } })
    expect(text(html)).toContain('|Start at Matchweek 21|')
    expect(html).toContain('aria-checked="true"')
    expect(html).not.toContain('disabled=""')
  })
  it('on for the season', () => {
    const html = row({ on: true, state: { from: 18, locked: true, next: 22 } })
    expect(text(html)).toContain('|On for the season|')
    expect(html).toContain('disabled=""')
  })
  it('does nothing, and claims nothing, before it knows', () => {
    const html = row({ on: true, state: null })
    expect(html).toContain('disabled=""')
    expect(text(html)).not.toMatch(/Start at|for the season/)
    expect(text(row({ state: null, failed: true }))).toContain('|Could not load|')
  })
})

describe('the confirm sheets', () => {
  it('turning on: when, until when it can be undone, and who is told', () => {
    expect(text(sheet(true))).toBe(
      '|Turn on chips|Starts|Matchweek 21|Can be turned off until|Matchweek 21’s draw opens|Members told by|Push and email|Turn on and tell members|',
    )
  })
  it('turning off', () => {
    expect(text(sheet(false))).toBe('|Turn off chips|Members told by|Push and email|Turn off and tell members|')
  })
})

describe('Chips in the Scoring Rules', () => {
  it('each chip, when they can be played, and when one comes back', () => {
    const html = text(renderToStaticMarkup(createElement(ChipsRulesCard, { startsAt: 1, lastMatchweek: 34 })))
    for (const name of ['Double Stakes', 'Take the Room', 'The Call-Out']) expect(html).toContain(`|${name}|`)
    expect(html).toContain('Matchweeks 1 to 17, then 18 to 34.')
    expect(html).toContain('You get a chip back if')
  })
})

describe('where they are', () => {
  const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
  it('the switch is offered in Showdown pools only, just before Visibility', () => {
    const src = read('app/pools/[pool_id]/admin/SettingsTab.tsx')
    const at = src.indexOf('<ChipsSettingCard')
    expect(at).toBeGreaterThan(-1)
    expect(src.slice(at - 120, at)).toContain("pool.league_mode === 'showdown' &&")
    expect(src.slice(at)).toMatch(/^<ChipsSettingCard[\s\S]{0,300}\/>\s*\)?\}?\s*\{\/\* ── Visibility/)
  })
  it('the rules follow the duel card, in pools with chips', () => {
    expect(read('app/pools/[pool_id]/LeagueScoringRulesTab.tsx')).toMatch(/<DuelCard \/>\}\s*\{chips && <ChipsRulesCard/)
  })
})
