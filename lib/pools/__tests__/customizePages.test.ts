// Customize Design step 4: the rules the pages lean on, and the order the build plan sets — landing
// pages stay closed to pool admins until steps 7–9 ship together.

import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  ACCENT_SWATCHES,
  LANDING_PAGES_OPEN,
  MAIN_SWATCHES,
  canEditLanding,
  closestReadable,
  colourName,
  slugCandidates,
  slugProblem,
  touchesLanding,
  whiteIsReadableOn,
} from '../design'
import { savedFromRow } from '@/components/pools/customize/types'

const read = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8')

describe('the swatches', () => {
  it('the first eight main colours carry white text; the five light ones after them get dark words (step 5)', () => {
    expect(MAIN_SWATCHES.slice(0, 8).every((s) => whiteIsReadableOn(s.hex))).toBe(true)
    expect(MAIN_SWATCHES.slice(8).map((s) => [s.name, whiteIsReadableOn(s.hex)])).toEqual([
      ['Yellow', false], ['Sky', false], ['White', false], ['Lime', false], ['Pink', false],
    ])
  })
  it('names a swatch, and shows any other colour as itself', () => {
    expect(colourName('#0f2a44')).toBe('Navy')
    expect(colourName('#E3A12B')).toBe('Gold')
    expect(colourName('#123456')).toBe('#123456')
    expect(colourName(null)).toBeNull()
    // A colour offered in both lists (Navy, Black, Claret, White) has the same name in both.
    const all = [...MAIN_SWATCHES, ...ACCENT_SWATCHES]
    for (const s of all) expect(all.filter((t) => t.hex === s.hex).map((t) => t.name), s.hex).toEqual(all.filter((t) => t.hex === s.hex).map(() => s.name))
    for (const list of [MAIN_SWATCHES, ACCENT_SWATCHES]) expect(new Set(list.map((s) => s.hex)).size).toBe(list.length)
  })
})

describe('"Closest that works"', () => {
  it('offers a darker shade that carries white text', () => {
    const c = closestReadable('#FDE68A')!
    expect(c).toMatch(/^#[0-9A-F]{6}$/)
    expect(whiteIsReadableOn(c)).toBe(true)
  })
  it('offers nothing for a colour that already reads, or no colour', () => {
    expect(closestReadable('#0F2A44')).toBeNull()
    expect(closestReadable('nope')).toBeNull()
  })
})

describe('landing pages are open to pool admins (opened 2026-12-20, once steps 7–9 were live)', () => {
  it('is open: pool admins and super admins can edit a landing page', () => {
    expect(LANDING_PAGES_OPEN).toBe(true)
    expect(canEditLanding({ isSuperAdmin: false })).toBe(true)
    expect(canEditLanding({ isSuperAdmin: true })).toBe(true)
  })

  it('opened only once report and take-down existed', () => {
    // Steps 7–9 had to be live first (build plan, Order). Their parts are on disk.
    for (const p of ['app/api/play/[slug]/report/route.ts', 'app/api/admin/landing-reports/route.ts', 'app/play/[slug]/opengraph-image.tsx', 'lib/pools/landingData.ts']) {
      expect(existsSync(path.resolve(process.cwd(), p)), p).toBe(true)
    }
  })

  it('knows which saves touch the landing page', () => {
    expect(touchesLanding({ slug: 'x-pool' })).toBe(true)
    expect(touchesLanding({ prizes: ['$10'] })).toBe(true)
    expect(touchesLanding({ showDescription: true })).toBe(true)
    expect(touchesLanding({ landingOn: true })).toBe(true)
    // Turning a page off, a reset and the look are anyone's who can customize.
    expect(touchesLanding({ landingOn: false })).toBe(false)
    expect(touchesLanding({ reset: true })).toBe(false)
    expect(touchesLanding({ name: 'X', color: '#0F2A44', accent: null })).toBe(false)
    expect(touchesLanding(null)).toBe(false)
  })

  it('the save route refuses a pool admin before it checks anything else', () => {
    const route = read('app/api/pools/[pool_id]/design/route.ts')
    const patch = route.slice(route.indexOf('export async function PATCH'))
    const gate = patch.indexOf('touchesLanding(body) && !canEditLanding({ isSuperAdmin })')
    expect(gate).toBeGreaterThan(-1)
    expect(gate).toBeLessThan(patch.indexOf('validateDesignPatch('))
    // The address check (GET ?slug=) is gated the same way.
    expect(route.slice(route.indexOf('export async function GET'), route.indexOf('export async function PATCH'))).toContain('canEditLanding(')
  })

  it('the pages hide the Landing page part from pool admins', () => {
    const page = read('app/pools/[pool_id]/customize/[[...part]]/page.tsx')
    expect(page).toContain("if (key === 'landing' && !landingAllowed) redirect(")
    const ui = read('components/pools/customize/CustomizeDesign.tsx')
    expect(ui).toContain("landingAllowed ? ['look', 'colours', 'landing'] : ['look', 'colours']")
  })
})

describe('free-address ideas', () => {
  it('are valid addresses and never the one asked for', () => {
    const c = slugCandidates('glory', 2027)
    expect(c).toEqual(['glory-2027', 'the-glory', 'glory-pool', 'glory-2'])
    for (const s of c) expect(slugProblem(s)).toBeNull()
    expect(slugCandidates('the-glory', 2027)).not.toContain('the-glory')
  })
})

describe('the page reads a saved design', () => {
  it('normalises colours, keeps empty fields empty, and reads the switches', () => {
    const s = savedFromRow({
      brand_name: 'Road To Glory', brand_color: '0f2a44', brand_accent: '', brand_emoji: null,
      brand_logo_url: null, brand_slug: 'road-to-glory', brand_prize_1st: '$504', brand_prize_2nd: '  ',
      brand_prize_3rd: null, brand_landing_on: true, brand_show_description: false,
    })
    expect(s).toEqual({
      name: 'Road To Glory', emoji: null, logoUrl: null, color: '#0F2A44', accent: null, slug: 'road-to-glory',
      prizes: ['$504', null, null], landingOn: true, showDescription: false,
    })
  })
})

describe('the way in: the Settings card, second under Share & Invite', () => {
  it('sits right after Share & Invite', () => {
    const tab = read('app/pools/[pool_id]/admin/SettingsTab.tsx')
    const share = tab.indexOf('<Caption>Share &amp; Invite</Caption>')
    const card = tab.indexOf('<CustomizeDesignCard pool={pool}')
    const mode = tab.indexOf('Pool Mode\n          </Caption>')
    expect(share).toBeGreaterThan(-1)
    expect(card).toBeGreaterThan(share)
    expect(card).toBeLessThan(mode)
  })
})
