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

  it('agrees on which pools have a design', () => {
    const names = ['Road To Glory', '  ', '', null, undefined]
    for (const name of names) {
      for (const color of HEXES) {
        expect(
          app.hasCustomDesign({ brandName: name, brandColor: color }),
          `${String(name)} / ${String(color)}`,
        ).toBe(web.hasCustomDesign({ brand_name: name, brand_color: color }))
      }
    }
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

  it('gives a card the website draws: accent, else white; logo or emoji or nothing', () => {
    expect(app.cardDesign({ brandName: 'X', brandColor: null })).toBeNull()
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
    })
    // No accent chosen (or a card cached before the accent existed): white marks.
    expect(app.cardDesign({ brandName: 'Red Lion', brandColor: '#7A1020', brandEmoji: '🦁' })!.accent).toBe('#FFFFFF')
  })
})
