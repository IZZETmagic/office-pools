// The website Profile hub's doors (lib/profile/doors.ts), 2026-12-19. Pinned: the eight doors are the
// app's, in the app's order; every door and every old `?tab=` link lands on a page that exists; the
// teasers say what the app's say for the same facts; and nothing in the code links to an old tab.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { crewsTeaser as appCrewsTeaser } from '@/mobile/lib/crews'
import { trophyTeaser as appTrophyTeaser } from '@/mobile/lib/profileHub'

import { DOORS, LEGACY_TABS, crewsTeaser, hubStats, legacyTabTarget, trophyTeaser } from '../doors'

const ROOT = join(__dirname, '..', '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

/** A website path's page file: `/profile` → app/profile/page.tsx. */
const pageExists = (path: string) => existsSync(join(ROOT, 'app', ...path.split('/').filter(Boolean), 'page.tsx'))

describe('the doors are the app hub’s', () => {
  it('in the app’s order', () => {
    const hub = read('mobile', 'app', '(tabs)', 'profile.tsx')
    const block = hub.slice(hub.indexOf('const hubTiles'), hub.indexOf('const tileRows'))
    const appIds = [...block.matchAll(/^\s{6}id: '(\w+)',$/gm)].map((m) => m[1])
    expect(appIds).toHaveLength(8)
    expect(DOORS.map((d) => d.id)).toEqual(appIds)
  })

  it('four features, then four settings', () => {
    expect(DOORS.map((d) => d.kind)).toEqual([...Array(4).fill('feature'), ...Array(4).fill('setting')])
  })

  it('every built door opens a page that exists', () => {
    for (const d of DOORS) if (d.href) expect(pageExists(d.href), d.href).toBe(true)
  })
})

describe('every door page has a way back (Ryan, 2026-12-19: "there is no back navigation?")', () => {
  it('DoorPage carries a back link to the hub', () => {
    const frame = read('app', 'profile', '_doors', 'DoorPage.tsx')
    expect(frame).toMatch(/<Link\s+href="\/profile"\s+aria-label="Back to Profile"/)
  })

  it('and every built door renders through DoorPage', () => {
    for (const d of DOORS) {
      if (!d.href) continue
      const page = read('app', ...d.href.split('/').filter(Boolean), 'page.tsx')
      expect(page, d.href).toMatch(/<DoorPage[\s>]/)
    }
  })
})

describe('old ?tab= links', () => {
  it('each lands on a page that exists', () => {
    for (const [tab, to] of Object.entries(LEGACY_TABS)) expect(pageExists(to), `?tab=${tab} → ${to}`).toBe(true)
  })

  it('the emails’ Notification Settings link reaches Notifications', () => {
    expect(legacyTabTarget('settings')).toBe('/profile/notifications')
  })

  it('no tab stays put, and an unknown one goes to the hub without a loop', () => {
    expect(legacyTabTarget(null)).toBeNull()
    expect(legacyTabTarget('')).toBeNull()
    expect(legacyTabTarget('nonsense')).toBe('/profile')
    expect(legacyTabTarget('statistics')).toBe('/profile')
  })

  it('nothing in the code links to one any more', () => {
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
        const rel = join(dir, e.name)
        if (e.isDirectory()) {
          if (e.name === 'node_modules' || e.name === '__tests__') continue
          walk(rel)
        } else if (/\.tsx?$/.test(e.name) && !/ \d\.tsx?$/.test(e.name)) {
          // A string that BUILDS the link: '/profile?tab=…', "…", `…`, or `${APP_URL}/profile?tab=…`.
          if (/['"`}]\/profile\?tab=/.test(readFileSync(join(ROOT, rel), 'utf8'))) offenders.push(rel)
        }
      }
    }
    ;['app', 'components', 'lib'].forEach(walk)
    expect(offenders).toEqual([])
  })
})

describe('the teasers say what the app’s say', () => {
  it('Trophy Room', () => {
    for (const [badges, titles] of [[null, 0], [0, 0], [1, 0], [35, 0], [1234, 0], [5, 1], [5, 2], [0, 3], [3, null]] as const) {
      expect(trophyTeaser(badges, titles)).toBe(appTrophyTeaser(badges, titles))
    }
  })

  it('My Crews', () => {
    const cases: (string[] | null)[] = [null, [], ['Football Daddies'], ['Football Daddies', 'Party Time'], ['A', 'B', 'C']]
    for (const names of cases) {
      expect(crewsTeaser(names)).toBe(appCrewsTeaser(names ? names.map((name) => ({ name })) : null))
    }
  })

  it('the card’s three numbers are the app’s: Pools, Predictions, Badges', () => {
    expect(hubStats({ pools: 13, predictions: 312, badges: 35 }).map((s) => s.label)).toEqual(['Pools', 'Predictions', 'Badges'])
    const app = read('mobile', 'app', '(tabs)', 'profile.tsx')
    expect(app).toMatch(/label: 'Pools'[\s\S]*label: 'Predictions'[\s\S]*label: 'Badges'/)
  })
})
