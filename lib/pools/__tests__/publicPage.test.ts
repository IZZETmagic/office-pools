import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { buildPublicPageNeeds, publicName } from '../publicPage'

// Members' names on public pages (Customize Design step 7, piece 4 — migration 218).

describe('publicName', () => {
  it('shows the name a member plays under', () => {
    expect(publicName('Tommy O', false)).toBe('Tommy O')
    expect(publicName('  IZZETmagic ', false)).toBe('IZZETmagic')
  })

  it('shows initials when they hide it', () => {
    expect(publicName('Tommy O', true)).toBe('T. O.')
    expect(publicName('IZZETmagic', true)).toBe('I.')
    expect(publicName('mhcaldwell11', true)).toBe('M.')
    expect(publicName('elena_rossi', true)).toBe('E. R.')
    expect(publicName('Anne Marie de Vries', true)).toBe('A. M.')
    expect(publicName('', true)).toBe('P.')
  })
})

const pool = (over: Record<string, unknown> = {}) => ({
  pool_id: 'p1',
  pool_name: 'The Local',
  brand_slug: 'the-local',
  brand_landing_on: true,
  status: 'open',
  archived_at: null,
  ...over,
})

describe('the Activity card: "This pool has a public page"', () => {
  it('is one card per live page the member hasn’t answered, with the two buttons', () => {
    const [card, ...rest] = buildPublicPageNeeds([{ public_page_seen_at: null, pools: pool() }], false)
    expect(rest).toHaveLength(0)
    expect(card.kind).toBe('public_page')
    expect(card.title).toBe('The Local has a public page')
    expect(card.actions?.map((a) => a.id)).toEqual(['keep_name', 'hide_name'])
    expect(card.page?.slug).toBe('the-local')
  })

  it('goes once answered, and never shows for a page that isn’t live', () => {
    expect(buildPublicPageNeeds([{ public_page_seen_at: '2026-12-20T00:00:00Z', pools: pool() }], false)).toEqual([])
    expect(buildPublicPageNeeds([{ public_page_seen_at: null, pools: pool({ brand_landing_on: false }) }], false)).toEqual([])
    expect(buildPublicPageNeeds([{ public_page_seen_at: null, pools: pool({ status: 'completed' }) }], false)).toEqual([])
    expect(buildPublicPageNeeds([{ public_page_seen_at: null, pools: pool({ archived_at: '2026-12-20T00:00:00Z' }) }], false)).toEqual([])
  })

  it('isn’t asked of a member who already hides their name', () => {
    expect(buildPublicPageNeeds([{ public_page_seen_at: null, pools: pool() }], true)).toEqual([])
  })
})

describe('every name on a public page goes through publicName (source guards)', () => {
  const data = readFileSync(resolve(process.cwd(), 'lib/pools/landingData.ts'), 'utf8')

  it('the landing page and TV board never print a raw entry name', () => {
    expect(data).not.toMatch(/name:\s*(r|row|p)\.(entry_name|name)\b/)
    expect(data).toMatch(/hiddenNames\(admin/)
  })

  it('a failed read of who hides their name hides everyone', () => {
    const src = readFileSync(resolve(process.cwd(), 'lib/pools/publicPage.ts'), 'utf8')
    expect(src).toMatch(/if \(error\) return new Set\(ids\)/)
  })
})
