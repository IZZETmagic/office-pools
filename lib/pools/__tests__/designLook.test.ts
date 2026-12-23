// =============================================================
// Light designs (option A, "dark words"): the colours every designed surface draws
// =============================================================
// Ryan, 2026-12-22: a pool may be a light colour with a dark second colour. `designLook` gives every
// colour a card or header needs. Three promises, each held here:
// 1. A design whose main colour carries white words (every design saved so far) looks exactly as today.
// 2. The words take white, else the second colour, else ink, else black: the mocked pairs land as drawn.
// 3. On ANY light colour every word reads at 4.5 : 1 and every mark stands out at 3 : 1, where the
//    colour is deepest and where it is lightest.
// =============================================================

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrastRatio } from '@/lib/design/colourOnSurface'
import {
  ACCENT_SWATCHES, DESIGN_EDGE, INK, LIGHT_DESIGNS_OPEN, MAIN_SWATCHES, MIN_MARK_CONTRAST, MIN_TEXT_CONTRAST, designGradient,
  designHeaderGradient, designLook, designNeedsEdge, designShade, designText, designWords, selectedTabColours,
  validateDesignPatch, whiteIsReadableOn,
} from '../design'
import { ON_DESIGN } from '../../../mobile/lib/poolDesign'

/** An `rgba(r,g,b,a)` or `#RRGGBB` colour laid over `bg`, as the solid colour the eye sees. */
function over(colour: string, bg: string): string {
  const b = parseInt(bg.slice(1), 16)
  const bc = [(b >> 16) & 255, (b >> 8) & 255, b & 255]
  if (colour.startsWith('#')) return colour
  const m = colour.match(/^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/)
  if (!m) throw new Error(`not a colour: ${colour}`)
  const a = Number(m[4])
  const ch = [1, 2, 3].map((i, j) => Math.round(Number(m[i]) * a + bc[j] * (1 - a)))
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

// Every 17th value per channel: 4,096 colours from black to white.
const STEPS = Array.from({ length: 16 }, (_, i) => i * 17)
const SWEEP = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`)))
const ACCENTS = [null, '#0F2A44', '#111827', '#7A1020', '#FFFFFF', '#E3A12B', '#7FA4FF', '#B91C1C']

describe('a design with white words looks exactly as today', () => {
  const darks = [...MAIN_SWATCHES.map((s) => s.hex), '#0F2A44', '#896E1B', '#E42535', '#3D195B', INK]
  it('every main swatch, the league colours used as mains, and the default carry white words', () => {
    for (const h of darks) expect(whiteIsReadableOn(h), h).toBe(true)
  })

  it("gives the app's ON_DESIGN strengths, today's strip and today's gradients", () => {
    for (const h of darks) {
      for (const a of [null, ...ACCENT_SWATCHES.map((s) => s.hex)]) {
        const look = designLook(h, a)
        expect(look.light).toBe(false)
        expect(look.words).toBe('#FFFFFF')
        expect(look.minAlpha).toBe(0)
        expect({
          text: look.text, quiet: look.quiet, soft: look.soft, caption: look.caption, muted: look.muted, chip: look.chip,
          tile: look.tile, logoTile: look.logoTile, divider: look.divider, emptyDot: look.emptyDot,
          ringTrack: look.ringTrack, strip: look.strip,
        }).toEqual(ON_DESIGN)
        expect(look.logoEdge).toBeNull()
        expect(look.button).toBe('rgba(255,255,255,0.18)')
        expect(look.faceRing).toBe(designShade(h, 0.62))
        expect(look.due).toBeNull()
        expect(look.mark).toBe(a ?? '#FFFFFF')
        expect(look.cardStops).toEqual([h, designShade(h)])
        expect(look.headerStops).toEqual([h, designShade(h, 0.72), designShade(h, 0.35)])
      }
      // The CSS the website draws today, character for character.
      expect(designGradient(h)).toBe(`linear-gradient(155deg, ${h} 0%, ${designShade(h)} 100%)`)
      expect(designHeaderGradient(h)).toBe(`linear-gradient(90deg, ${h} 0%, ${designShade(h, 0.72)} 60%, ${designShade(h, 0.35)} 100%)`)
      expect(designText(designLook(h, null), 0.55)).toBe('rgba(255,255,255,0.55)')
      expect(designNeedsEdge(designLook(h, null), '#121520')).toBe(false)
    }
  })

  it('keeps the selected tab of a design with no accent white on the main colour', () => {
    for (const h of darks) expect(selectedTabColours(h, null)).toEqual({ fill: h, ink: '#FFFFFF' })
  })
})

describe('the words take white, else the second colour, else ink, else black', () => {
  it('lands the mocked pairs as drawn (canvas 8yQsaH2BNdW3dJ3bewSXDm)', () => {
    const pairs: [string, string, string, string][] = [
      ['#FFD100', '#0F2A44', '#0F2A44', 'accent'], // Yellow + Navy
      ['#8FC9F0', '#13294B', '#13294B', 'accent'], // Sky + Navy
      ['#FFFFFF', '#7A1020', '#7A1020', 'accent'], // White + Claret
      ['#A3E635', '#14532D', '#14532D', 'accent'], // Lime + Green
      ['#F9A8D4', '#111827', '#111827', 'accent'], // Pink + Black
      ['#6EE7B7', '#0F4C4C', '#0F4C4C', 'accent'], // Mint + Teal
      ['#D1D5DB', '#B91C1C', INK, 'ink'], //          Silver + Red: red reads 4.4 : 1, short
      ['#F97316', '#FFFFFF', INK, 'ink'], //          Orange + White: white is 2.8 : 1
    ]
    for (const [main, accent, words, from] of pairs) {
      const look = designLook(main, accent)
      expect(look.light, main).toBe(true)
      expect({ words: look.words, from: look.wordsFrom }, main).toEqual({ words, from })
    }
  })

  it('falls to black only where ink is too dark to read', () => {
    // A mid-tone that white and ink both miss: black always reads where white doesn't.
    const mid = SWEEP.find((h) => designWords(h, null).from === 'black')!
    expect(mid).toBeDefined()
    expect(contrastRatio('#000000', mid)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })

  it('writes the selected tab of a light design with no accent in its dark words', () => {
    expect(selectedTabColours('#FFD100', null)).toEqual({ fill: '#FFD100', ink: INK })
  })
})

describe('every light colour stays readable', () => {
  it('words, softer words, chips and marks hold their ratios across 4,096 colours and eight second colours', () => {
    let light = 0
    for (const main of SWEEP) {
      for (const accent of ACCENTS) {
        const look = designLook(main, accent)
        if (!look.light) continue
        light++
        const [top, deep] = look.cardStops
        const lightest = over('rgba(255,255,255,0.50)', top)
        const label = `${main} + ${accent}`
        for (const bg of [top, deep, lightest, ...look.headerStops]) {
          expect(contrastRatio(look.words, bg), `${label} words on ${bg}`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
          for (const t of [look.quiet, look.soft, look.caption, look.muted, designText(look, 0.55)]) {
            expect(contrastRatio(over(t, bg), bg), `${label} ${t} on ${bg}`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
          }
          expect(contrastRatio(look.words, over(look.chip, bg)), `${label} chip on ${bg}`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
          expect(contrastRatio(look.mark, bg), `${label} mark on ${bg}`).toBeGreaterThanOrEqual(MIN_MARK_CONTRAST)
          expect(contrastRatio(look.due!, bg), `${label} due dot on ${bg}`).toBeGreaterThanOrEqual(MIN_MARK_CONTRAST)
        }
        // The gradient deepens a little, never past 84 % of the colour.
        expect(contrastRatio(look.words, deep)).toBeGreaterThanOrEqual(contrastRatio(look.words, top) * 0.85 - 1e-9)
        // The check inside the tick is the card's own colour, on the mark.
        expect(look.markInk).toBe(top)
      }
    }
    expect(light).toBeGreaterThan(10000)
  })

  it('gives a white card on the light theme a hairline edge, and nothing else', () => {
    expect(designNeedsEdge(designLook('#FFFFFF', '#7A1020'), '#F7F8FC')).toBe(true)
    expect(designNeedsEdge(designLook('#FFD100', '#0F2A44'), '#F7F8FC')).toBe(false)
    expect(designNeedsEdge(designLook('#FFFFFF', '#7A1020'), '#121520')).toBe(false)
    // The website writes the hairline as a Tailwind literal: it must be DESIGN_EDGE.
    const parts = readFileSync(join(process.cwd(), 'components/pools/cardParts.tsx'), 'utf8')
    expect(parts).toContain(`ring-[${DESIGN_EDGE}]`)
  })
})

describe('saving a light colour waits for step 5', () => {
  it('is still refused while LIGHT_DESIGNS_OPEN is off', () => {
    expect(LIGHT_DESIGNS_OPEN).toBe(false)
    const r = validateDesignPatch({ color: '#FFD100' }, { poolId: 'p', logoBase: 'https://x.test/pool-logos', currentLogoUrl: null })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.color).toMatch(/^Too light for white text/)
  })
})
