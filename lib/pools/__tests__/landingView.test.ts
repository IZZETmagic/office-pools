import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { contrastRatio } from '@/lib/design/colourOnSurface'
import { entryLabel, gameCopy, lightSurfaceButton, plural, prizeList, shareCopy, wordsOn } from '../landingView'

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
