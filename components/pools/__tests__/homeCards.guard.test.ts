// =============================================================
// Which pool card each page draws, and that the desktop Home card is built from shared pieces
// =============================================================
// Decision 22, amended 2026-12-16 and 2026-12-17 (drafts/2026-12-17_desktop_home_card_plan.md):
//
//   • phones:            Home draws the app's Home card in a sideways row (HomePoolCard);
//   • tablet and up:     Home draws DesktopHomeCard, two across, three from 1024px;
//   • the Pools page:    the app's Pools-tab card (AppPoolCard), unchanged.
//
// And DesktopHomeCard is the Home card's pieces plus the Pools card's chips row and status line,
// never a third copy of either — a copy is how the website's cards drifted from the app's before.
// =============================================================

import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

/** Code only: block comments, JSX comments and comment lines removed. */
const code = (src: string) =>
  src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !l.trimStart().startsWith('//'))
    .join('\n')

/**
 * The className of the element that renders `<Tag`, read from the nearest wrapper above it.
 * Each card sits in a PinnableCard (the pin menu, pool order step 4, 2026-12-20). That is the
 * card's own wrapper, not the row or grid, so it is passed over.
 */
function wrapperClassOf(src: string, tag: string): string {
  const at = src.indexOf(`<${tag}`)
  if (at < 0) throw new Error(`<${tag}> not found`)
  const before = src.slice(0, at)
  const m = [...before.matchAll(/className="([^"]+)"/g)]
    .filter((c) => !before.slice(before.lastIndexOf('<', c.index), c.index).startsWith('<PinnableCard'))
    .pop()
  if (!m) throw new Error(`no wrapper above <${tag}>`)
  return m[1]
}

describe('Home draws the Home cards, the Pools page the Pools-tab card', () => {
  const home = code(read('app/dashboard/DashboardClient.tsx'))
  const pools = code(read('app/pools/PoolsClient.tsx'))

  it('Home: phones get the sideways row of HomePoolCard', () => {
    expect(home).toMatch(/<HomePoolCard\b/)
    expect(wrapperClassOf(home, 'HomePoolCard')).toMatch(/\bmd:hidden\b/)
    expect(wrapperClassOf(home, 'HomePoolCard')).toMatch(/\boverflow-x-auto\b/)
  })

  it('Home: from tablet up, DesktopHomeCard — two across, three from 1024px', () => {
    expect(home).toMatch(/<DesktopHomeCard\b/)
    const grid = wrapperClassOf(home, 'DesktopHomeCard')
    expect(grid).toMatch(/\bhidden\b/)
    expect(grid).toMatch(/\bmd:grid\b/)
    expect(grid).toMatch(/\bmd:grid-cols-2\b/)
    expect(grid).toMatch(/\blg:grid-cols-3\b/)
  })

  it('Home no longer draws the Pools-tab card', () => {
    expect(home).not.toMatch(/\bAppPoolCard\b/)
  })

  it('the Pools page still draws the Pools-tab card, and only that', () => {
    expect(pools).toMatch(/<AppPoolCard\b/)
    expect(pools).not.toMatch(/\b(DesktopHomeCard|HomePoolCard)\b/)
  })
})

describe('DesktopHomeCard is built from the other cards’ pieces', () => {
  const desk = code(read('components/pools/DesktopHomeCard.tsx'))
  const appCard = code(read('components/pools/AppPoolCard.tsx'))

  it('takes the rank, faces, ring and title from HomePoolCard', () => {
    // (The old brand banner, HomeCardBrandBanner, went with card "A · Full colour", 2026-12-20: the
    // title, rank and footer pieces draw a design themselves when given `brand`.)
    for (const piece of ['HomeCardTitle', 'HomeCardRank', 'HomeCardFooter']) {
      expect(desk).toMatch(new RegExp(`<${piece}\\b`))
    }
    expect(desk).toMatch(/from '\.\/HomePoolCard'/)
  })

  it('takes the chips row and status line from cardParts, as the Pools card does', () => {
    for (const src of [desk, appCard]) {
      expect(src).toMatch(/<CardChips\b/)
      expect(src).toMatch(/<CardStatusLine\b/)
      expect(src).toMatch(/from '\.\/cardParts'/)
    }
  })

  it('draws no number or status of its own (no copied measures)', () => {
    expect(desk).not.toMatch(/font-mono/)
    expect(desk).not.toMatch(/text-\[\d/)
    expect(desk).not.toMatch(/Predictions needed|Submitted|Picks open/)
    expect(desk).not.toMatch(/<ProgressRing\b|<PersonFace\b/)
  })

  it('reads nothing the other cards do not: no fetches, no database', () => {
    expect(desk).not.toMatch(/\bfetch\(|supabase|\.from\(/)
  })

  it('the Pools card keeps no status line of its own', () => {
    expect(appCard).not.toMatch(/function (Status|Chip)\b/)
    expect(appCard).not.toMatch(/Predictions needed/)
  })
})

describe('a pool with its own design: card "A · Full colour" on all three cards (Ryan, 2026-12-20)', () => {
  const files = ['components/pools/AppPoolCard.tsx', 'components/pools/HomePoolCard.tsx', 'components/pools/DesktopHomeCard.tsx']

  it('each takes the gradient from the shared rules, never its own colour sum', () => {
    for (const f of files) {
      const src = code(read(f))
      expect(src, f).toMatch(/designGradient\(/)
      expect(src, f).toMatch(/from '@\/lib\/pools\/design'/)
      // The old 5% wash of the brand colour is gone from every card.
      expect(src, f).not.toMatch(/brand\.color\}0D/)
      expect(src, f).not.toMatch(/linear-gradient/)
    }
  })

  it('each sits in the scope its design picks: dark (bright dots on a deep colour) or light (darker dots on a light design)', () => {
    // Light designs, option A (2026-12-22): one function chooses, so the three cards cannot disagree.
    for (const f of files) expect(code(read(f)), f).toMatch(/lookScope\(/)
    const parts = code(read('components/pools/cardParts.tsx'))
    expect(parts).toMatch(/export function lookScope\b/)
    expect(parts).toMatch(/'light-scope'/)
    expect(parts).toMatch(/'dark-scope'/)
  })

  it('the logo tile is one piece (cardParts BrandMark), not three', () => {
    expect(code(read('components/pools/cardParts.tsx'))).toMatch(/export function BrandMark\b/)
    for (const f of files) expect(code(read(f)), f).not.toMatch(/<img\b/)
  })
})
