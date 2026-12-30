import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { contrastRatio } from '@/lib/design/colourOnSurface'
import { duelResultRow, entryLabel, gameCopy, landingLook, lightSurfaceButton, plural, prizeList, shareCopy, wordsOn } from '../landingView'
import { designLook } from '../design'

// The landing page's words and colour rules (Customize Design step 7).

describe('button words read on the accent', () => {
  it('uses white when it reads, else the main colour, else ink', () => {
    expect(wordsOn('#0F2A44', '#0F2A44')).toBe('#FFFFFF')
    // The Road To Glory's gold: the live page put white on it at about 2 : 1.
    const onGold = wordsOn('#E3A12B', '#0F2A44')
    expect(onGold).toBe('#0F2A44')
    expect(contrastRatio(onGold, '#E3A12B')).toBeGreaterThanOrEqual(4.5)
    // A pale accent with a pale main colour falls to ink.
    expect(wordsOn('#FFFFFF', '#FFE08A')).toBe('#1B2340')
  })

  it('a button on a white surface swaps an accent that would vanish for the main colour', () => {
    expect(lightSurfaceButton('#FFFFFF', '#3D195B')).toBe('#3D195B')
    expect(lightSurfaceButton('#E3A12B', '#0F2A44')).toBe('#E3A12B')
  })
})

describe('prizes and entry', () => {
  it('leaves out empty places, and the whole section when there are none', () => {
    expect(prizeList(['$100', '', '  '])).toEqual([{ place: '1st place', prize: '$100' }])
    expect(prizeList([null, null, null])).toBeNull()
    expect(prizeList(['A', 'B', 'C'])?.map((p) => p.place)).toEqual(['1st place', '2nd place', '3rd place'])
  })

  it('says Free to play, or the fee in its currency', () => {
    expect(entryLabel(null, null)).toBe('Free to play')
    expect(entryLabel(0, 'USD')).toBe('Free to play')
    expect(entryLabel(20, 'USD')).toBe('$20.00 entry')
    expect(plural(1, 'player')).toBe('1 player')
    expect(plural(1200, 'player')).toBe('1,200 players')
  })
})

describe('each game tells its own story', () => {
  it('names the pool’s own competition, never another', () => {
    const laliga = gameCopy('pickem', { competition: 'La Liga', depth: 'scores', tableLocked: false })
    expect(laliga.line2).toBe('Predict every La Liga match')
    expect(JSON.stringify(laliga)).not.toMatch(/Premier League/)
    expect(gameCopy('pickem', { competition: 'Serie A', depth: 'results', tableLocked: false }).sub).toMatch(/every Serie A match/)
  })

  it('Showdown and Last Man Standing say how they are won', () => {
    expect(gameCopy('showdown', { competition: 'Premier League', depth: 'results', tableLocked: false }).sub).toMatch(/500 points, tie for 250/)
    expect(gameCopy('last_man_standing', { competition: 'Premier League', depth: null, tableLocked: false }).line2).toBe('Pick a winner. Survive the week.')
  })

  it('Table switches its words once predictions close', () => {
    const open = gameCopy('table', { competition: 'Bundesliga', depth: null, tableLocked: false })
    const closed = gameCopy('table', { competition: 'Bundesliga', depth: null, tableLocked: true })
    expect(open.sub).toMatch(/every Bundesliga club/)
    expect(closed.sub).toMatch(/provisional until the season ends/)
  })
})

describe('what a public page may show (source guards)', () => {
  const data = readFileSync(resolve(process.cwd(), 'lib/pools/landingData.ts'), 'utf8')
  const sections = readFileSync(resolve(process.cwd(), 'app/play/[slug]/landing/sections.tsx'), 'utf8')

  it('reads the leaderboard as nobody, so a sealed Last Man Standing pick stays sealed', () => {
    // readLeagueLeaderboard's 4th argument is the viewer; the landing page never passes one.
    expect(data).toMatch(/readLeagueLeaderboard\(admin, pool\.pool_id, \{[^}]*\}\)/)
  })

  it('shows only Showdown draws that are already open', () => {
    expect(data).toMatch(/\.not\('drawn_at', 'is', null\)/)
  })

  it('never reads anyone’s predicted table, and the Table section says so', () => {
    expect(data).not.toMatch(/league_table_predictions|readLeaguePredictions\(/)
    expect(sections).toMatch(/Everyone’s predicted table stays off this page/)
  })

  it('the Last Man Standing section draws no rank', () => {
    const lms = sections.slice(sections.indexOf("case 'last_man_standing'"), sections.indexOf("case 'table'"))
    expect(lms).not.toMatch(/<Board|<Rank|current_rank/)
  })
})

describe('the share preview (step 8)', () => {
  const base = { title: 'Office Premier League Pool', competition: 'Premier League', seasonName: 'Premier League 2026/27', depth: 'scores' as const, tableLocked: false, members: 1, entry: 'Free to play' }

  it('matches the mockup for an open Pick’em pool', () => {
    const s = shareCopy({ ...base, kind: 'pickem' })
    expect(s.title).toBe('Office Premier League Pool')
    expect(s.description).toBe('Predict every Premier League match · Free to play · on SportPool')
    expect(s.kicker).toBe('Premier League 2026/27 · Pick’em')
    expect(s.meta).toBe('Join 1 player · Free to play')
  })

  it('follows the game: a closed Table says so instead of Join', () => {
    const s = shareCopy({ ...base, title: 'Predict the Table', kind: 'table', tableLocked: true, members: 6 })
    expect(s.meta).toBe('6 players · Predictions closed')
    expect(s.description).toMatch(/Predictions closed · on SportPool$/)
  })

  it('a World Cup pool reads like the old page, and an empty pool invites the first player', () => {
    const s = shareCopy({ ...base, title: 'Road To Glory', kind: 'world_cup', seasonName: 'FIFA World Cup 2026', members: 0, entry: '$20.00 entry' })
    expect(s.heading).toEqual(['Road To Glory’s', 'World Cup Pool'])
    expect(s.meta).toBe('Be the first to join · $20.00 entry')
  })

  it('names nobody: no member appears in any of its words', () => {
    const s = shareCopy({ ...base, kind: 'showdown', members: 12 })
    expect(Object.keys(s).sort()).toEqual(['description', 'heading', 'kicker', 'meta', 'title'])
  })
})

describe('an off or finished page shares nothing of its pool (source guards)', () => {
  const og = readFileSync(resolve(process.cwd(), 'app/play/[slug]/opengraph-image.tsx'), 'utf8')
  const page = readFileSync(resolve(process.cwd(), 'app/play/[slug]/page.tsx'), 'utf8')
  const tw = readFileSync(resolve(process.cwd(), 'app/play/[slug]/twitter-image.tsx'), 'utf8')

  it('the picture is SportPool’s own unless the page is live', () => {
    expect(og).toMatch(/if \(!pool \|\| landingState\(pool\) !== 'live'\) return sportPoolShareImage\(\)/)
  })

  it('the page sets no images, so the picture files decide them, and Twitter gets the same picture', () => {
    expect(page).not.toMatch(/\bimages\s*:\s*[[{]/)
    expect(tw).toMatch(/import Image from '\.\/opengraph-image'/)
  })
})

// =============================================================
// Light designs outside the pool (step 4): the hero, fight card, join card, share picture and the
// pool's colour on the white page. A design with white words is drawn exactly as before; on any
// light colour every word reads at 4.5 : 1 (large heading words and marks at 3 : 1).
// =============================================================

/** An `rgba(r,g,b,a)` or `#RRGGBB` colour laid over `bg`, as the solid colour the eye sees. */
function over(colour: string, bg: string): string {
  if (colour.startsWith('#')) return colour
  const b = parseInt(bg.slice(1), 16)
  const bc = [(b >> 16) & 255, (b >> 8) & 255, b & 255]
  const m = colour.match(/^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/)
  if (!m) throw new Error(`not a colour: ${colour}`)
  const a = Number(m[4])
  return `#${[1, 2, 3].map((i, j) => Math.round(Number(m[i]) * a + bc[j] * (1 - a)).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}
const STEPS = Array.from({ length: 16 }, (_, i) => i * 17)
const SWEEP = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`)))
const ACCENTS = ['#FFFFFF', '#0F2A44', '#111827', '#7A1020', '#E3A12B', '#7FA4FF', '#B91C1C']

describe('the public pages draw a design by its look (light designs, step 4)', () => {
  it('draws a design with white words exactly as before', () => {
    const L = landingLook('#0F2A44', '#E3A12B')
    expect(L).toEqual({
      light: false,
      gradient: 'linear-gradient(135deg, #0F2A44 0%, #0F2A44 30%, color-mix(in srgb, #0F2A44 72%, black) 100%)',
      text: '#FFFFFF',
      t90: 'rgba(255,255,255,0.90)',
      t85: 'rgba(255,255,255,0.85)',
      t75: 'rgba(255,255,255,0.75)',
      t70: 'rgba(255,255,255,0.70)',
      t65: 'rgba(255,255,255,0.65)',
      t60: 'rgba(255,255,255,0.60)',
      pill: 'rgba(255,255,255,0.10)',
      pillText: 'rgba(255,255,255,0.90)',
      outline: 'rgba(255,255,255,0.25)',
      highlight: '#E3A12B',
      caption: '#E3A12B',
      heroButton: '#E3A12B',
      onHeroButton: wordsOn('#E3A12B', '#0F2A44'),
      panel: 'rgba(255,255,255,0.08)',
      panelEdge: 'rgba(255,255,255,0.10)',
      panelSoft: 'rgba(255,255,255,0.65)',
      onPage: '#0F2A44',
      onPageFill: '#FFFFFF',
    })
    // The light-surface button is unchanged for a design with white words.
    expect(lightSurfaceButton('#FFFFFF', '#3D195B')).toBe('#3D195B')
  })

  it('writes Yellow + Navy in navy, with a navy button and navy on the white page', () => {
    const L = landingLook('#FFD100', '#0F2A44')
    expect(L.light).toBe(true)
    expect(L.text).toBe('#0F2A44')
    expect([L.heroButton, L.onHeroButton]).toEqual(['#0F2A44', '#FFFFFF'])
    expect(L.onPage).toBe('#0F2A44')
    // No second colour: a button on the white page takes the dark words, not the pale yellow.
    expect(lightSurfaceButton('#FFFFFF', '#FFD100')).toBe('#1B2340')
  })

  it('keeps every word readable on any light colour, on its gradient and on the white page', () => {
    let light = 0
    for (const main of SWEEP) {
      for (const accent of ACCENTS) {
        const look = designLook(main, accent)
        if (!look.light) continue
        light++
        const L = landingLook(main, accent)
        const label = `${main} + ${accent}`
        const deep = look.cardStops[1]
        for (const bg of [main, deep, over(`rgba(${[1, 3, 5].map((i) => parseInt(deep.slice(i, i + 2), 16)).join(',')},0.50)`, main)]) {
          for (const w of [L.text, L.t90, L.t85, L.t75, L.t70, L.t65, L.t60]) {
            expect(contrastRatio(over(w, bg), bg), `${label} ${w} on ${bg}`).toBeGreaterThanOrEqual(4.5)
          }
          expect(contrastRatio(L.pillText, over(L.pill, bg)), `${label} pill`).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(L.caption, bg), `${label} caption`).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(L.highlight, bg), `${label} highlight`).toBeGreaterThanOrEqual(3)
          expect(contrastRatio(L.heroButton, bg), `${label} button on ${bg}`).toBeGreaterThanOrEqual(3)
          // A duel on the fight card: full words and its records on the lighter panel.
          const panel = over(L.panel, bg)
          expect(contrastRatio(L.text, panel), `${label} panel`).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(over(L.panelSoft, panel), panel), `${label} panel record`).toBeGreaterThanOrEqual(4.5)
        }
        expect(contrastRatio(L.onHeroButton, L.heroButton), `${label} button words`).toBeGreaterThanOrEqual(4.5)
        // On the white page: the pool's words read, and white reads on a fill of them.
        expect(contrastRatio(L.onPage, '#FFFFFF'), `${label} on the page`).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(L.onPageFill, L.onPage), `${label} on a page fill`).toBeGreaterThanOrEqual(4.5)
        const button = lightSurfaceButton(accent, main)
        expect(contrastRatio(wordsOn(button, main), button), `${label} page button words`).toBeGreaterThanOrEqual(4.5)
      }
    }
    expect(light).toBeGreaterThan(8000)
  })

  it('leaves no fixed white words or main-colour words on the public pages (source guards)', () => {
    const read = (f: string) => readFileSync(resolve(process.cwd(), f), 'utf8')
    for (const f of ['app/play/[slug]/landing/LandingPage.tsx', 'app/play/[slug]/landing/sections.tsx']) {
      const src = read(f)
      expect(src, f).not.toMatch(/text-white|bg-white\/(10|\[0\.08\])|border-white/)
      // As a style's colour (the design object passed to BrandMark has its own `color:` field).
      expect(src, f).not.toMatch(/style=\{\{[^}]*\bcolor: shell\.(main|accent)\b/)
    }
    const share = read('lib/pools/shareImage.tsx')
    // The league's white mark on a tile of the design's dark words (next/og can't tint it).
    expect(share).toContain('mark && !emoji ? look.words : look.tile')
    expect(share).toContain('landingLook(look.main, look.accent)')
    expect(read('app/tv/[slug]/TVLeaderboardClient.tsx')).toContain('designLook(poolConfig.primaryColor, poolConfig.accentColor).text')
    expect(read('app/join/[pool_code]/JoinPoolClient.tsx')).toContain('designLook(design.color, design.accent)')
  })
})

describe('a settled duel on the landing page', () => {
  const name = (id: string) => ({ a: 'Ana', b: 'Ben' })[id] ?? 'Player'
  const duel = { entry_a: 'a', entry_b: 'b', accuracy_a: 300, accuracy_b: 500 }

  it('puts the stored winner first, with what they were paid', () => {
    expect(duelResultRow({ ...duel, result: 'b', points_a: 0, points_b: 500 }, name)).toEqual({
      winner: 'Ben', winnerPoints: 500, loser: 'Ana', loserPoints: 300, paid: '+500',
    })
    expect(duelResultRow({ ...duel, result: 'a', points_a: 1000, points_b: 0 }, name)).toMatchObject({ winner: 'Ana', paid: '+1,000' })
  })

  it('a draw says what each side was paid, even when it was not the same', () => {
    expect(duelResultRow({ ...duel, result: 'draw', points_a: 250, points_b: 250 }, name)).toMatchObject({ paid: '+250 each' })
    expect(duelResultRow({ ...duel, result: 'draw', points_a: 0, points_b: 250 }, name)).toMatchObject({ winner: 'Ana', paid: '+0 and +250' })
  })
})
