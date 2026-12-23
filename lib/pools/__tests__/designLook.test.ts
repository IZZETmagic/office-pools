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
  designHeaderGradient, designHeaderVars, designLook, designNeedsEdge, designShade, designText, designWords,
  leagueMain, selectedTabColours, validateDesignPatch, whiteIsReadableOn,
} from '../design'
import { ON_DESIGN, poolStatusBarStyle } from '../../../mobile/lib/poolDesign'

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
  // The swatches that carry white (the eight from before step 5), the league colours used as mains, the default.
  const darks = [...MAIN_SWATCHES.filter((s) => whiteIsReadableOn(s.hex)).map((s) => s.hex), '#0F2A44', '#E42535', '#3D195B', INK]
  it('the eight dark main swatches, the league colours used as mains, and the default carry white words', () => {
    expect(darks.length).toBeGreaterThanOrEqual(8 + 5)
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

  it('fills the selected tab of a light design with its second colour, else its words', () => {
    // Yellow + Navy: the navy pill with white words, as mocked.
    expect(selectedTabColours('#FFD100', '#0F2A44')).toEqual({ fill: '#0F2A44', ink: '#FFFFFF' })
    // No second colour: the words' colour, written in white.
    expect(selectedTabColours('#FFD100', null)).toEqual({ fill: INK, ink: '#FFFFFF' })
    // The app's white stand-in for "no accent" lands the same, since white never shows on a light design.
    expect(selectedTabColours('#FFD100', '#FFFFFF')).toEqual(selectedTabColours('#FFD100', null))
    // Silver + Red: red misses the words' 4.5 but shows at 3 : 1, so it fills the tab.
    expect(selectedTabColours('#D1D5DB', '#B91C1C')).toEqual({ fill: '#B91C1C', ink: '#FFFFFF' })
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
        // Inside the pool (step 3): the selected tab shows on the header and its words read on it; the
        // round buttons' icons show on their fill.
        const tab = selectedTabColours(main, accent)
        expect(contrastRatio(tab.ink, tab.fill), `${label} selected tab words`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
        for (const bg of look.headerStops) {
          expect(contrastRatio(tab.fill, bg), `${label} selected tab on ${bg}`).toBeGreaterThanOrEqual(MIN_MARK_CONTRAST)
          expect(contrastRatio(look.words, over(look.button, bg)), `${label} round button on ${bg}`).toBeGreaterThanOrEqual(MIN_MARK_CONTRAST)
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

describe('inside the pool (step 3): the header, its tabs and the status bar', () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

  it('gives a design with white words exactly the colours its header classes had', () => {
    const v = designHeaderVars(designLook('#0F2A44', '#E3A12B'))
    expect(v).toEqual({
      '--dh-text': '#FFFFFF',
      '--dh-85': 'rgba(255,255,255,0.85)',
      '--dh-80': 'rgba(255,255,255,0.80)',
      '--dh-70': 'rgba(255,255,255,0.70)',
      '--dh-65': 'rgba(255,255,255,0.65)',
      '--dh-60': 'rgba(255,255,255,0.60)',
      '--dh-55': 'rgba(255,255,255,0.55)',
      '--dh-50': 'rgba(255,255,255,0.50)',
      '--dh-chip': 'rgba(255,255,255,0.20)',
      '--dh-tab': 'rgba(255,255,255,0.10)',
      '--dh-hover': 'rgba(255,255,255,0.10)',
      '--dh-80-hover': 'rgba(255,255,255,0.80)',
      '--dh-line': 'rgba(255,255,255,0.10)',
      '--dh-rule': 'rgba(255,255,255,0.20)',
    })
  })

  it('writes a light header in its words, with idle tabs on no fill and hovers on the chip fill', () => {
    for (const main of SWEEP) {
      for (const accent of ACCENTS) {
        const look = designLook(main, accent)
        if (!look.light) continue
        const v = designHeaderVars(look)
        expect(v['--dh-tab']).toBe('rgba(255,255,255,0)')
        for (const bg of look.headerStops) {
          for (const k of ['--dh-text', '--dh-85', '--dh-80', '--dh-70', '--dh-65', '--dh-60', '--dh-55', '--dh-50'] as const) {
            expect(contrastRatio(over(v[k], bg), bg), `${main} + ${accent} ${k} on ${bg}`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
          }
          // A hover turns the words full on the chip fill.
          const hover = over(v['--dh-hover'], bg)
          expect(contrastRatio(over(v['--dh-80-hover'], hover), hover)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
          expect(contrastRatio(v['--dh-text'], hover)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
        }
      }
    }
  })

  it('turns the app\'s clock and battery dark over a light design only', () => {
    expect(poolStatusBarStyle(true, null)).toBe('light')
    expect(poolStatusBarStyle(false, null)).toBe('auto')
    expect(poolStatusBarStyle(false, designLook('#0F2A44', null))).toBe('light')
    expect(poolStatusBarStyle(false, designLook('#FFD100', '#0F2A44'))).toBe('dark')
  })

  it('leaves no fixed white in either header: every colour comes from the look', () => {
    const web = read('app/pools/[pool_id]/DesignedPoolHeader.tsx')
    expect(web).not.toMatch(/(text|bg|border)-white/)
    expect(web).toContain('designHeaderVars(look)')
    const page = read('app/pools/[pool_id]/PoolDetail.tsx')
    const nav = page.slice(page.indexOf('const designedNav'), page.indexOf('const headerBelow'))
    expect(nav).not.toMatch(/(text|bg|border)-white/)
    const app = read('mobile/components/pool-detail/DesignedPoolHeader.tsx')
    expect(app).not.toMatch(/ON_DESIGN|#FFFFFF|"rgba\(255,255,255,0\.(85|55|18)\)"/)
    const screen = read('mobile/app/pool/[id].tsx')
    expect(screen).toContain('poolStatusBarStyle(isShowdownPool')
    expect(screen).toContain('colourBandInk={bandInk}')
  })
})

describe('saving a light colour (step 5, 2026-12-23)', () => {
  const ctx = { poolId: 'p', logoBase: 'https://x.test/pool-logos', currentLogoUrl: null }
  it('is open: a light main colour saves, and its words turn dark', () => {
    expect(LIGHT_DESIGNS_OPEN).toBe(true)
    const r = validateDesignPatch({ color: '#FFD100', accent: '#0F2A44' }, ctx)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.update).toMatchObject({ brand_color: '#FFD100', brand_accent: '#0F2A44' })
  })
  it('still refuses what is not a colour', () => {
    const r = validateDesignPatch({ color: 'yellow' }, ctx)
    expect(r.ok).toBe(false)
  })
  it('offers the light mains and dark second colours, every one drawn readably', () => {
    const lights = MAIN_SWATCHES.filter((s) => !whiteIsReadableOn(s.hex)).map((s) => s.name)
    expect(lights).toEqual(['Yellow', 'Gold', 'Tangerine', 'Sky', 'Mint', 'Lime', 'Pink', 'Lilac', 'Silver', 'White'])
    for (const m of MAIN_SWATCHES) {
      for (const a of [null, ...ACCENT_SWATCHES.map((s) => s.hex)]) {
        const look = designLook(m.hex, a)
        expect(contrastRatio(look.words, m.hex), `${m.name} + ${a}`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
      }
    }
    // Each dark second colour becomes a light main's words where it reads: Yellow + Navy is navy.
    for (const a of ['#0F2A44', '#111827', '#7A1020', '#14532D']) expect(designLook('#FFD100', a).words).toBe(a)
  })
})

describe('the league colour, when no main colour is saved (2026-12-23)', () => {
  it('keeps each league colour, darkening only La Liga a touch so its words stay white', () => {
    const cases: [number, string, string][] = [
      [39, '#3D195B', '#FFFFFF'], // Premier League
      [78, '#7A1020', '#FFFFFF'], // Bundesliga
      [135, '#0067B1', '#FFFFFF'], // Serie A
      [61, '#101215', '#FFFFFF'], // Ligue 1
      [2, '#050B5E', '#FFFFFF'], // Champions League
      [140, '#E42535', '#FFFFFF'], // La Liga: its real red (4.2 : 1) would need black words
      [1, '#C9A227', INK], // World Cup: its real gold, in ink (white reads at 2.4 : 1)
    ]
    for (const [league, main, words] of cases) {
      expect(leagueMain(league), `${league}`).toBe(main)
      expect(designLook(main, null).words, `${league}`).toBe(words)
    }
    expect(leagueMain(9999)).toBeNull()
  })
})
