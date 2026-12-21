// =============================================================
// One order for every pool list — and the app's copy gives the website's answers
// =============================================================
// `mobile/lib/poolOrder.ts` is a hand copy of `lib/pools/poolOrder.ts` (the app cannot import lib/).
// The website's Home and Pools page and the app's Home and Pools tab all sort by it, so a copy that
// drifted would list a member's pools one way on the phone website and another in the app — the
// problem this rule was written to end (Ryan, 2026-12-20, drafts/2026-12-20_pool_order_and_pins_plan.md).
//
// Compares BEHAVIOUR: the app's file has no imports, so it loads here as it is.
// =============================================================

import { describe, expect, it } from 'vitest'
import * as web from '../poolOrder'
import * as app from '../../../mobile/lib/poolOrder'
import type { PoolOrderFacts, PoolSort } from '../poolOrder'

const NOW = Date.parse('2026-12-20T12:00:00Z')
const day = (n: number) => new Date(NOW + n * 86_400_000).toISOString()

const pool = (name: string, over: Partial<PoolOrderFacts> = {}): PoolOrderFacts => ({
  name,
  status: 'open',
  joinedAt: day(-30),
  totalPoints: 0,
  askingForPicks: false,
  picksStarted: false,
  nextLock: null,
  pinnedAt: null,
  ...over,
})

const order = (list: PoolOrderFacts[], sort: PoolSort = 'smart', cmp = web.comparePools) =>
  [...list].sort(cmp(sort, NOW)).map((p) => p.name)

// A member's real-looking list: finished World Cup pools, league pools at every stage, one pinned.
const LIST: PoolOrderFacts[] = [
  pool('Road To Glory', { status: 'completed', joinedAt: day(-200), totalPoints: 8150 }),
  pool('Football Daddies', { status: 'completed', joinedAt: day(-210), totalPoints: 10000 }),
  pool('Prem Showdown', { askingForPicks: true, nextLock: day(2), totalPoints: 7700, joinedAt: day(-90) }),
  pool('Test La Liga', { askingForPicks: true, picksStarted: true, nextLock: day(3), totalPoints: 4700 }),
  pool('Ligue My Crack', { nextLock: day(1), totalPoints: 3000, joinedAt: day(-40) }),
  pool('Predict the Table', { nextLock: day(9), totalPoints: 1800 }),
  pool('Waiting League', { askingForPicks: false, nextLock: day(5), totalPoints: 10 }),
  pool('Past Lock', { nextLock: day(-1), totalPoints: 50 }),
  pool('Coming Soon', { status: 'upcoming', nextLock: day(20) }),
  pool('Closed One', { status: 'closed' }),
  pool('Pinned Quiet', { pinnedAt: day(-1), nextLock: day(30), totalPoints: 1 }),
  pool('Last Man Standing', { nextLock: day(4), totalPoints: 0, joinedAt: day(-5) }),
]

describe('the one pool order', () => {
  it('Smart: pinned, picks wanted (half done first), next to lock, upcoming, closed, finished newest-joined', () => {
    expect(order(LIST)).toEqual([
      'Pinned Quiet',
      'Test La Liga', // asked, half done
      'Prem Showdown', // asked, untouched
      'Ligue My Crack', // next lock tomorrow
      'Last Man Standing',
      'Waiting League', // owed but not asked yet — just its lock
      'Predict the Table',
      'Past Lock', // a lock in the past makes nothing urgent
      'Coming Soon',
      'Closed One',
      'Road To Glory', // finished, newest joined first
      'Football Daddies',
    ])
  })

  it('gives a designed pool no automatic place (the facts carry no design at all)', () => {
    expect(Object.keys(pool('x'))).not.toContain('brandName')
  })

  it('puts finished pools last in every sort, and pinned (open) pools first', () => {
    for (const sort of ['newest', 'name', 'points'] as PoolSort[]) {
      const names = order(LIST, sort)
      expect(names[0], sort).toBe('Pinned Quiet')
      expect(names.slice(-2).sort(), sort).toEqual(['Football Daddies', 'Road To Glory'])
    }
  })

  it('sorts by points, name and joined date as the sheet says', () => {
    expect(order(LIST, 'points').slice(1, 4)).toEqual(['Prem Showdown', 'Test La Liga', 'Ligue My Crack'])
    expect(order(LIST, 'name').slice(1, 3)).toEqual(['Closed One', 'Coming Soon'])
    expect(order(LIST, 'newest')[1]).toBe('Last Man Standing')
  })

  it('a pinned pool that finishes drops into the finished group', () => {
    const list = [pool('Done Pinned', { status: 'completed', pinnedAt: day(-3) }), pool('Open')]
    expect(order(list)).toEqual(['Open', 'Done Pinned'])
  })

  it('pinned pools keep the same order among themselves', () => {
    const list = [
      pool('Pin B', { pinnedAt: day(-1), nextLock: day(6) }),
      pool('Pin A', { pinnedAt: day(-2), askingForPicks: true, nextLock: day(8) }),
    ]
    expect(order(list)).toEqual(['Pin A', 'Pin B'])
  })
})

describe("the app's copy answers as the website's does", () => {
  it('in every sort, on the same list, both ways round', () => {
    for (const sort of ['smart', 'newest', 'name', 'points'] as PoolSort[]) {
      expect(order(LIST, sort, app.comparePools), sort).toEqual(order(LIST, sort, web.comparePools))
      const reversed = [...LIST].reverse()
      expect(order(reversed, sort, app.comparePools), `${sort} reversed`).toEqual(order(reversed, sort, web.comparePools))
    }
  })

  it('on every pair', () => {
    for (const sort of ['smart', 'newest', 'name', 'points'] as PoolSort[]) {
      for (const a of LIST) for (const b of LIST) {
        expect(Math.sign(app.comparePools(sort, NOW)(a, b)), `${sort}: ${a.name} v ${b.name}`)
          .toBe(Math.sign(web.comparePools(sort, NOW)(a, b)))
      }
    }
  })
})
