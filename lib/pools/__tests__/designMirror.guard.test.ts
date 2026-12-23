// =============================================================
// The app's copy of the design rules must give the website's answers
// =============================================================
// `mobile/lib/poolDesign.ts` is a hand copy of the colour rules in `lib/pools/design.ts` — the app is
// a separate npm project and cannot import them. Card "A · Full colour" is drawn on both from these
// rules, so a copy that drifts would put a pool's card in one colour on the website and another in
// the app, or show a design on one and the competition rail on the other.
//
// Unlike the competition palette's guard this compares BEHAVIOUR, not text: the app's file has no
// imports, so it loads here as it is and both copies are asked the same questions.
// =============================================================

import { describe, expect, it } from 'vitest'
import * as web from '../design'
import * as app from '../../../mobile/lib/poolDesign'
import { getCompetitionColor, hasCompetitionColor } from '@/lib/design/competitionColor'
import { savedFromRow as appSavedFromRow } from '../../../mobile/lib/customizeDesign'
import { savedFromRow as webSavedFromRow } from '@/components/pools/customize/types'

const HEXES = ['#0F2A44', '0f2a44', '#fa4', '#7A1020', '#FFFFFF', '#000', 'navy', '', null, undefined, ' #0b5d3b ']

describe("the app's design rules mirror the website's", () => {
  it('reads a colour the same way', () => {
    for (const h of HEXES) expect(app.normalizeHex(h), String(h)).toBe(web.normalizeHex(h))
  })

  it('darkens the gradient the same way', () => {
    for (const h of ['#0F2A44', '#7A1020', '#0B5D3B', '#FFFFFF', '#010101']) {
      expect(app.designShade(h)).toBe(web.designShade(h))
      expect(app.designShade(h, 0.62)).toBe(web.designShade(h, 0.62))
    }
    // The website's gradient runs between the same two colours the app's does.
    const card = app.cardDesign({ brandName: 'Road To Glory', brandColor: '#0F2A44' })!
    expect(web.designGradient('#0F2A44')).toContain(card.stops[0])
    expect(web.designGradient('#0F2A44')).toContain(card.stops[1])
  })

  it('agrees on which pools have a design, and draws it the same way (fallbacks included)', () => {
    const names = ['Road To Glory', '  ', '', null, undefined]
    const extras = [{}, { emoji: '🍺' }, { logo: 'https://x.test/l.png' }, { accent: '#7fa4ff' }, { accent: 'nope', emoji: ' ' }]
    for (const name of names) {
      for (const color of HEXES) {
        for (const x of extras as { emoji?: string; logo?: string; accent?: string }[]) {
          const label = `${String(name)} / ${String(color)} / ${JSON.stringify(x)}`
          const a = app.cardDesign({ brandName: name, brandColor: color, brandAccent: x.accent, brandLogoUrl: x.logo, brandEmoji: x.emoji })
          const w = web.resolveDesign({ brand_name: name, brand_color: color, brand_accent: x.accent, brand_logo_url: x.logo, brand_emoji: x.emoji })
          expect(app.hasCustomDesign({ brandName: name, brandColor: color, brandAccent: x.accent, brandLogoUrl: x.logo, brandEmoji: x.emoji }), label)
            .toBe(web.hasCustomDesign({ brand_name: name, brand_color: color, brand_accent: x.accent, brand_logo_url: x.logo, brand_emoji: x.emoji }))
          if (!w) {
            expect(a, label).toBeNull()
          } else {
            // The app marks with white when there's no accent; the website draws white the same way.
            expect({ ...a!, stops: undefined, look: undefined, accent: a!.accent }, label).toEqual({ ...w, stops: undefined, look: undefined, accent: w.accent ?? '#FFFFFF' })
            // The card's colours are the website's look for the same design.
            expect(a!.look, label).toEqual(web.designLook(w.color, w.accent))
          }
        }
      }
    }
    expect(app.DEFAULT_MAIN).toBe(web.DEFAULT_MAIN)
  })

  it('takes the league colour, drawn readably, when no main colour is saved — the same on both', () => {
    // The competition's own colour, as the app's `leagueColorFor` gives it (the palettes are held equal
    // by competitionMirror.guard.test.ts).
    const colourOf = (id: number | null) => (hasCompetitionColor(id) ? getCompetitionColor(id) : null)
    for (const league of [1, 2, 39, 61, 78, 135, 140, 9999, null]) {
      for (const fields of [{ name: 'Glory' }, { emoji: '🍺', accent: '#7FA4FF' }, { name: 'X', color: '#0F2A44' }]) {
        const f = fields as { name?: string; emoji?: string; accent?: string; color?: string }
        const a = app.cardDesign({ brandName: f.name, brandEmoji: f.emoji, brandAccent: f.accent, brandColor: f.color }, colourOf(league))
        const w = web.resolveDesign({ brand_name: f.name, brand_emoji: f.emoji, brand_accent: f.accent, brand_color: f.color }, league)
        expect(a!.color, `${league} ${JSON.stringify(f)}`).toBe(w!.color)
        expect(app.contrastRatio(a!.look.words, w!.color), `${league} ${JSON.stringify(f)}`).toBeGreaterThanOrEqual(web.MIN_TEXT_CONTRAST)
      }
    }
    // A saved main colour always wins; the World Cup's gold stays gold (ink words), La Liga's red
    // darkens a touch to keep white words.
    expect(web.resolveDesign({ brand_name: 'X', brand_color: '#0F2A44' }, 39)!.color).toBe('#0F2A44')
    expect(web.resolveDesign({ brand_name: 'X' }, 39)!.color).toBe('#3D195B')
    expect(web.leagueMain(1)).toBe('#C9A227')
    expect(app.leagueMain('#C9A227')).toBe('#C9A227')
    expect(web.leagueMain(140)).toBe('#E42535')
    expect(app.leagueMain('#EE2737')).toBe('#E42535')
    expect(web.leagueMain(9999)).toBeNull()
  })

  it('picks the same selected-tab colours and readable words', () => {
    const mains = ['#0F2A44', '#7A1020', '#0B5D3B', '#111827']
    const accents = ['#E3A12B', '#FFFFFF', '#34D972', '#F87171', '#7FA4FF', '#0067B1', null]
    for (const m of mains) {
      for (const a of accents) {
        expect(app.selectedTabColours(m, a), `${m} / ${a}`).toEqual(web.selectedTabColours(m, a))
        if (a) expect(app.wordsOnAccent(a, m)).toBe(web.wordsOnAccent(a, m))
      }
    }
    // The Road To Glory: gold, written in its navy (white on gold is about 2 : 1).
    expect(app.selectedTabColours('#0F2A44', '#E3A12B')).toEqual({ fill: '#E3A12B', ink: '#0F2A44' })
  })

  it('offers the same swatches, names, limits and "closest that works"', () => {
    expect(app.MAIN_SWATCHES).toEqual(web.MAIN_SWATCHES)
    expect(app.ACCENT_SWATCHES).toEqual(web.ACCENT_SWATCHES)
    expect([app.NAME_MAX, app.PRIZE_MAX, app.SLUG_MAX, app.MIN_TEXT_CONTRAST]).toEqual([web.NAME_MAX, web.PRIZE_MAX, web.SLUG_MAX, web.MIN_TEXT_CONTRAST])
    expect(app.LANDING_PAGES_OPEN).toBe(web.LANDING_PAGES_OPEN)
    for (const h of ['#FDE68A', '#0F2A44', '#FFFFFF', '#E3A12B', '#7A1020', 'nope', null]) {
      expect(app.closestReadable(h), String(h)).toBe(web.closestReadable(h))
      expect(app.colourName(h)).toBe(web.colourName(h))
      if (h && app.normalizeHex(h)) expect(app.whiteIsReadableOn(h)).toBe(web.whiteIsReadableOn(h))
    }
  })

  it('draws light designs the same way: the same words, strengths, gradients and marks (option A, 2026-12-22)', () => {
    const steps = [0, 51, 102, 153, 204, 255]
    const sweep = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`)))
    const accents = [null, undefined, '#0F2A44', '#111827', '#FFFFFF', '#E3A12B', '#b91c1c', 'nope']
    for (const main of [...sweep, '#FFD100', '#8FC9F0', '#0F2A44', 'navy']) {
      for (const accent of accents) {
        const label = `${main} + ${String(accent)}`
        const look = web.designLook(main, accent)
        expect(app.designLook(main, accent), label).toEqual(look)
        expect(app.designWords(main, accent), label).toEqual(web.designWords(main, accent))
        for (const alpha of [0.55, 0.8, 0.85]) expect(app.designText(app.designLook(main, accent), alpha)).toBe(web.designText(look, alpha))
        for (const page of ['#F7F8FC', '#121520']) expect(app.designNeedsEdge(app.designLook(main, accent), page)).toBe(web.designNeedsEdge(look, page))
        if (app.normalizeHex(main)) expect(app.selectedTabColours(main, accent ?? null), label).toEqual(web.selectedTabColours(main, accent ?? null))
      }
    }
    // The app's card gradient is the look's, light designs included.
    expect(app.cardDesign({ brandColor: '#FFD100', brandAccent: '#0F2A44' })!.stops).toEqual(web.designLook('#FFD100', '#0F2A44').cardStops)
    expect([app.LIGHT_DESIGNS_OPEN, app.MIN_MARK_CONTRAST, app.DESIGN_EDGE]).toEqual([web.LIGHT_DESIGNS_OPEN, web.MIN_MARK_CONTRAST, web.DESIGN_EDGE])
  })

  it('reads a saved design the same way on both Customize Design screens', () => {
    const row = {
      brand_name: 'Road To Glory', brand_color: '0f2a44', brand_accent: '', brand_emoji: null,
      brand_logo_url: 'https://x.test/logo.png', brand_slug: 'road-to-glory', brand_prize_1st: '$504',
      brand_prize_2nd: '  ', brand_prize_3rd: null, brand_landing_on: false, brand_show_description: true,
    }
    expect(appSavedFromRow(row)).toEqual(webSavedFromRow(row))
    expect(appSavedFromRow({})).toEqual(webSavedFromRow({}))
  })

  it('gives a card the website draws: accent, else white; logo or emoji or nothing', () => {
    // Any part is enough now: a banner name alone draws on SportPool's navy.
    expect(app.cardDesign({ brandName: 'X', brandColor: null })!.color).toBe(app.DEFAULT_MAIN)
    expect(app.cardDesign({})).toBeNull()
    const rtg = app.cardDesign({
      brandName: ' Road To Glory ',
      brandColor: '0f2a44',
      brandAccent: '#e3a12b',
      brandLogoUrl: 'https://example.test/logo.png',
      brandEmoji: null,
    })
    expect(rtg).toEqual({
      name: 'Road To Glory',
      color: '#0F2A44',
      accent: '#E3A12B',
      logoUrl: 'https://example.test/logo.png',
      emoji: null,
      stops: ['#0F2A44', web.designShade('#0F2A44')],
      look: web.designLook('#0F2A44', '#E3A12B'),
    })
    // No accent chosen (or a card cached before the accent existed): white marks.
    expect(app.cardDesign({ brandName: 'Red Lion', brandColor: '#7A1020', brandEmoji: '🦁' })!.accent).toBe('#FFFFFF')
  })
})
