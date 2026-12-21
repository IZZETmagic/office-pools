import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { openPoolCount, pinView } from '../pinView'
import { comparePools, type PoolOrderFacts } from '../poolOrder'
// The app's copy (step 5): it must answer as the website's does.
import * as appPinView from '../../../mobile/lib/pinView'

// Pool order step 4 (2026-12-20): what a card shows of a member's pin, and the website's pin menu.
// Rules from drafts/2026-12-20_pool_order_and_pins_plan.md.

const PIN = '2026-12-20T10:00:00Z'

describe('pinView — the pin mark and the menu', () => {
  it('offers the menu on an open pool when the member has two or more open pools', () => {
    expect(pinView({ status: 'open', pinnedAt: null }, 2)).toEqual({ pinned: false, canPin: true })
  })

  it('offers nothing with one open pool — there is nothing to move above', () => {
    expect(pinView({ status: 'open', pinnedAt: null }, 1)).toEqual({ pinned: false, canPin: false })
  })

  it('a pinned pool can always be unpinned, even when it is the only open one', () => {
    expect(pinView({ status: 'open', pinnedAt: PIN }, 1)).toEqual({ pinned: true, canPin: true })
  })

  it('a finished pool shows no pin and no menu — its pin is kept and does nothing', () => {
    expect(pinView({ status: 'completed', pinnedAt: PIN }, 5)).toEqual({ pinned: false, canPin: false })
    expect(pinView({ status: 'completed', pinnedAt: null }, 5)).toEqual({ pinned: false, canPin: false })
  })

  it('counts open pools: anything not finished', () => {
    expect(
      openPoolCount([
        { status: 'open', pinnedAt: null },
        { status: 'upcoming', pinnedAt: null },
        { status: 'closed', pinnedAt: null },
        { status: 'completed', pinnedAt: PIN },
      ]),
    ).toBe(3)
  })
})

describe('a pin set on the page moves the card at once', () => {
  const pool = (name: string, pinnedAt: string | null = null, status = 'open'): PoolOrderFacts => ({
    name,
    status,
    joinedAt: '2026-08-01T00:00:00Z',
    totalPoints: 0,
    askingForPicks: false,
    picksStarted: false,
    nextLock: null,
    pinnedAt,
  })

  it('a pin laid over the server’s facts sorts first; unpinning puts it back', () => {
    const facts = [pool('Alpha'), pool('Bravo'), pool('Charlie')]
    const order = (list: PoolOrderFacts[]) => [...list].sort(comparePools('smart')).map((p) => p.name)
    expect(order(facts)).toEqual(['Alpha', 'Bravo', 'Charlie'])
    const pinned = facts.map((p) => (p.name === 'Charlie' ? { ...p, pinnedAt: PIN } : p))
    expect(order(pinned)).toEqual(['Charlie', 'Alpha', 'Bravo'])
    const unpinned = pinned.map((p) => (p.name === 'Charlie' ? { ...p, pinnedAt: null } : p))
    expect(order(unpinned)).toEqual(['Alpha', 'Bravo', 'Charlie'])
  })
})

// The menu itself renders in a browser, which this runner has none of, so its load-bearing parts are
// held as source text.
describe('the website pin menu — source guards', () => {
  const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
  const menu = read('../../../components/pools/PinnableCard.tsx')

  it('holds for 350ms, as Banter and the app do', () => {
    expect(menu).toMatch(/const HOLD_MS = 350\b/)
  })

  it('stops the phone’s own long-press on a link: iOS link preview and Android’s link menu', () => {
    expect(menu).toContain('[-webkit-touch-callout:none]')
    expect(menu).toMatch(/onContextMenu = \(e: React\.MouseEvent\) => \{\s*e\.preventDefault\(\)/)
  })

  it('a hold never also opens the pool: the click after it is swallowed', () => {
    expect(menu).toContain('onClickCapture={onClickCapture}')
    expect(menu).toMatch(/swallowClick\.current = true/)
  })

  it('the ⋯ is desktop-only (a mouse, from md) — a phone gets no menu icon', () => {
    expect(menu).toContain('hidden md:pointer-fine:flex')
  })

  it('the menu says Pin to top / Unpin', () => {
    expect(menu).toContain("pinned ? 'Unpin' : 'Pin to top'")
  })

  it('every website pool card draws the pin with the same CardName', () => {
    for (const card of ['HomePoolCard', 'AppPoolCard']) {
      expect(read(`../../../components/pools/${card}.tsx`), card).toContain('<CardName')
    }
    // The desktop Home card draws its name with the phone card's HomeCardTitle.
    expect(read('../../../components/pools/DesktopHomeCard.tsx')).toMatch(/<HomeCardTitle[^>]*pinned=\{pinned\}/)
  })

  // Ryan 2026-12-21: the pin stays in the top right corner, never below the name; with no pin, the
  // name runs the full width — nothing is held back for the desktop ⋯ either.
  it('the pin never wraps below the name, and an unpinned name keeps its width', () => {
    const parts = read('../../../components/pools/cardParts.tsx')
    const cardName = parts.slice(parts.indexOf('export function CardName'))
    expect(cardName).not.toContain('flex-wrap')
    expect(cardName).not.toMatch(/max-w-\[calc/)
    // Under the desktop ⋯ the end of the name fades instead (globals.css).
    expect(cardName).toContain('under-pin-menu')
    expect(read('../../../app/globals.css')).toMatch(/\.group\\\/pin:is\(:hover[^{]*\.under-pin-menu \{/)
    expect(read('../../../components/pools/AppPoolCard.tsx')).not.toContain('pr-7')
  })
})

// Step 5 (2026-12-20): the app's copy of the rules, and its menu.

describe('the app answers exactly as the website does', () => {
  const statuses = ['open', 'active', 'upcoming', 'closed', 'completed']
  for (const status of statuses) {
    for (const pinnedAt of [null, PIN]) {
      for (const openCount of [0, 1, 2, 5]) {
        it(`${status}, ${pinnedAt ? 'pinned' : 'not pinned'}, ${openCount} open`, () => {
          expect(appPinView.pinView({ status, pinnedAt }, openCount)).toEqual(pinView({ status, pinnedAt }, openCount))
        })
      }
    }
  }

  it('counts open pools alike', () => {
    const pools = statuses.map((status) => ({ status, pinnedAt: null }))
    expect(appPinView.openPoolCount(pools)).toBe(openPoolCount(pools))
  })

  it('the app copy imports nothing — the vitest runner and the app both load it', () => {
    const src = readFileSync(new URL('../../../mobile/lib/pinView.ts', import.meta.url), 'utf8')
    expect(src).not.toMatch(/^import /m)
  })
})

describe('the app pin menu — source guards', () => {
  const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
  const menu = read('../../../mobile/components/pools/PoolMenu.tsx')
  const home = read('../../../mobile/components/home/PoolCard.tsx')
  const list = read('../../../mobile/components/pools/PoolListItem.tsx')

  it('"Pin to top" / "Unpin" is the menu’s first row', () => {
    const pinAt = menu.indexOf("label: 'Pin to top'")
    expect(pinAt).toBeGreaterThan(0)
    expect(menu.indexOf("label: 'Unpin'")).toBeGreaterThan(0)
    expect(pinAt).toBeLessThan(menu.indexOf("label: 'Share Invite'"))
  })

  it('both cards open the one menu, and the Home card on a 350ms hold like the Pools tab', () => {
    expect(home).toContain('usePoolMenu(pool, pin)')
    expect(list).toContain('usePoolMenu(pool, pin)')
    expect(home).toMatch(/onLongPress: menu\.open, delayLongPress: 350/)
    expect(list).toMatch(/delayLongPress=\{350\}/)
  })

  it('both cards draw a pinned name with PinnedName (the pin in the corner, the name wrapping beside it)', () => {
    expect(home.match(/<PinnedName\b/g)?.length).toBe(2)
    expect(list.match(/<PinnedName\b/g)?.length).toBe(2)
    const pinnedName = menu.slice(menu.indexOf('export function PinnedName'))
    expect(pinnedName).not.toContain('flexWrap')
    expect(pinnedName).toMatch(/style=\{\{ flex: 1,/)
    expect(pinnedName).toMatch(/flexShrink: 0/)
  })
})
