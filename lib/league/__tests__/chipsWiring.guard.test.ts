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
  it('the opponents’ chips ask the same question as the rest of the tab before naming one', () => {
    const tab = src('app/pools/[pool_id]/DuelsTab.tsx')
    expect(tab).toMatch(/opponentsCard\(\{[\s\S]{0,500}shown: chipsShown\(m\)/)
    expect(tab).toMatch(/opponentsCard\(\{[\s\S]{0,200}filter\(\(\[entry\]\) => !own\.has\(entry\)\)/)
  })
  it('a matchweek with only postponed matches left holds back neither the page nor the app', () => {
    // The app gets a field of its own: older versions read inPlayMatchweekNumber and would show the old duel as unplayed.
    const route = src('app/api/pools/[pool_id]/league/route.ts')
    expect(route).toMatch(/league_mode === 'showdown'[\s\S]*readWaitingMatchweeks\(admin/)
    expect(route).toContain('inPlayMatchweekNumber: view.inPlayMatchweekNumber,')
    expect(route).toContain('waitingMatchweekNumbers,')
    expect(src('app/pools/[pool_id]/page.tsx')).toMatch(/showdownData\.inPlayMatchweek = inPlay !== null && waiting\.includes\(inPlay\) \? null : inPlay/)
  })
  it('The Room keeps the chips of a matchweek that is waiting', () => {
    expect(src('app/pools/[pool_id]/ShowdownRoom.tsx')).toContain('inPlay: shown !== null && (shown === inPlayMatchweek || waitingMatchweeks.includes(shown))')
  })
})
