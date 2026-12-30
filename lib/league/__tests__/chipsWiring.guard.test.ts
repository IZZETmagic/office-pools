// Two joins between chips and code that existed before them. SOURCE TEXT: a route and two hooks.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = (path: string) => readFileSync(join(__dirname, '../../..', path), 'utf8')

describe('chips, joined up', () => {
  it('the league payload says whether a pool has chips, so the app asks for them only then', () => {
    const route = src('app/api/pools/[pool_id]/league/route.ts')
    expect(route).toMatch(/\.select\('[^']*league_chips_from[^']*'\)/)
    expect(route).toContain('league_chips_from: pool.league_chips_from ?? null')
  })
  it('the website offers only matches that can be called', () => {
    expect(src('app/pools/[pool_id]/DuelsTab.tsx')).toContain('fixtures={callable(fixtures)}')
  })
  it('the page counts to the lock from the clock', () => {
    expect(src('app/pools/[pool_id]/useDuelChips.ts')).toContain('timerTo(at, now, Date.now())')
  })
})
