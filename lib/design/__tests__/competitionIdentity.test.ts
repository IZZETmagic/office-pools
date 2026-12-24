// =============================================================
// A competition is a colour, a mark and a name
// =============================================================
// The league marks came out on 2026-09-19 (drafts/2026-09-13_ip_exposure_audit.md
// §2) and came BACK on 2026-12-16 — Ryan: "exactly how it was before we removed
// them" (Decision 18's note in SPORTPOOL_PROGRAMME.md). This file checked that
// they stayed gone; it now checks, as it did before September, that the mark
// list and the files agree, on the web and in the app. Both ways of drifting
// are silent:
//
//   · an id listed with no file → a rail with nothing in it
//   · a file with no id listed  → the mark is shipped and never shown
//
// The names stay too: the Pools filter and the pool preview still say them.
// =============================================================

import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { decodePng } from '../../../scripts/lib/png'
import {
  MARKED_COMPETITION_IDS,
  getCompetitionMark,
  hasCompetitionMark,
} from '@/lib/design/competitionMark'
import {
  LEAGUE_ID,
  COMPETITION_COLOR,
  COMPETITION_NAME,
  getCompetitionName,
} from '@/lib/design/competitionColor'

const MARK_DIR = join(process.cwd(), 'public', 'competitions')

describe('every listed competition has its mark on disk', () => {
  it.each(MARKED_COMPETITION_IDS)('league %i', (id) => {
    const url = getCompetitionMark(id)
    expect(url).toBeTruthy()
    // The URL is served from public/, so it maps onto a path directly.
    expect(existsSync(join(process.cwd(), 'public', url!.replace(/^\//, '')))).toBe(true)
  })

  it('serves every mark on disk', () => {
    const onDisk = readdirSync(MARK_DIR)
      .filter((f) => /\.(png|svg)$/.test(f))
      .map((f) => Number(f.replace(/\.(png|svg)$/, '')))
      .sort((a, b) => a - b)
    expect(onDisk).toEqual([...MARKED_COMPETITION_IDS].sort((a, b) => a - b))
  })

  it('the app bundles a mark for every league the web marks (the World Cup is drawn inline)', () => {
    const src = readFileSync(join(process.cwd(), 'mobile', 'lib', 'design', 'competition.ts'), 'utf8')
    for (const id of MARKED_COMPETITION_IDS) {
      if (id === LEAGUE_ID.worldCup) continue
      expect(src, `league ${id}`).toContain(`require('@/assets/competitions/${id}.png')`)
      expect(existsSync(join(process.cwd(), 'mobile', 'assets', 'competitions', `${id}.png`))).toBe(true)
    }
  })
})

describe('the fallback', () => {
  it('⚠ returns null rather than a broken URL for an unmarked competition', () => {
    // Load-bearing: a league is a row rather than a deploy, so a competition can
    // be created and picked in the wizard before anyone makes it a mark. The
    // card checks for null and renders the original 5px bar instead.
    expect(getCompetitionMark(9999)).toBeNull()
    expect(getCompetitionMark(null)).toBeNull()
    expect(getCompetitionMark(undefined)).toBeNull()
    expect(hasCompetitionMark(9999)).toBe(false)
  })

  it('agrees with hasCompetitionMark', () => {
    for (const id of [...MARKED_COMPETITION_IDS, 9999, 0, -1]) {
      expect(hasCompetitionMark(id)).toBe(getCompetitionMark(id) !== null)
    }
  })
})

describe('marks and colours cover the same competitions', () => {
  it('every competition with a colour has a mark', () => {
    const themed = Object.keys(COMPETITION_COLOR).map(Number).sort((a, b) => a - b)
    expect([...MARKED_COMPETITION_IDS].sort((a, b) => a - b)).toEqual(themed)
  })

  it('the World Cup mark is the SVG we drew, not a derived raster', () => {
    expect(getCompetitionMark(LEAGUE_ID.worldCup)).toBe('/competitions/1.svg')
  })

  it('⚠ no mark carries a faint box of its own background', () => {
    // Serie A's and the Bundesliga's files are flat panels: until 2026-12-24 over half of each frame came
    // out at alpha 1 to 30, which showed as a box on a dark design. A clean mark is edges only, 2 to 3%.
    for (const id of MARKED_COMPETITION_IDS) {
      if (id === LEAGUE_ID.worldCup) continue
      const { w, h, data } = decodePng(join(process.cwd(), `public/competitions/${id}.png`))
      let faint = 0
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0 && data[i] <= 30) faint++
      expect(faint / (w * h), `league ${id}`).toBeLessThan(0.05)
    }
  })

  it('every other mark is a derived PNG', () => {
    for (const id of MARKED_COMPETITION_IDS) {
      if (id === LEAGUE_ID.worldCup) continue
      expect(getCompetitionMark(id)).toBe(`/competitions/${id}.png`)
    }
  })
})

describe('every themed competition has a name', () => {
  it('names and colours cover the same competitions', () => {
    // Keyed the same way on purpose — external_league_id.
    const themed = Object.keys(COMPETITION_COLOR).map(Number).sort((a, b) => a - b)
    const named = Object.keys(COMPETITION_NAME).map(Number).sort((a, b) => a - b)
    expect(named).toEqual(themed)
  })

  it('every name is uppercase and short enough to run up a rail', () => {
    for (const [id, name] of Object.entries(COMPETITION_NAME)) {
      expect(name, `league ${id}`).toBe(name.toUpperCase())
      // ⚠ The rail shrinks type to fit rather than truncating, and below ~7pt a
      // word stops being a word. 16 characters is "CHAMPIONS LEAGUE", which is
      // the longest that still reads on the home card's 180pt rail.
      expect(name.length, `league ${id} is too long for the rail`).toBeLessThanOrEqual(16)
    }
  })

  it('⚠ returns null rather than an empty rail for an unnamed competition', () => {
    // Load-bearing: a league is a row rather than a deploy, so a competition can
    // be created and picked in the wizard before anyone names it. The card
    // checks for null and renders the original 5px bar instead.
    expect(getCompetitionName(9999)).toBeNull()
    expect(getCompetitionName(null)).toBeNull()
    expect(getCompetitionName(undefined)).toBeNull()
  })
})
