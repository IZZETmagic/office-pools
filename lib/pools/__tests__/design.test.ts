import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  DESIGN_COLUMNS, canCustomize, hasCustomDesign, isPoolLogoUrl, isSingleEmoji, normalizeHex, slugProblem,
  sniffImageType, validateDesignPatch, whiteContrast, whiteIsReadableOn, wordsOnAccent,
  resolveDesign,
  DEFAULT_MAIN,
} from '../design'

const POOL = '57ff1ffc-5c04-47ef-872b-df2705b9f07c'
const BASE = 'https://x.supabase.co/storage/v1/object/public/pool-logos'
const ctx = { poolId: POOL, logoBase: BASE, currentLogoUrl: `${BASE}/the-road-to-glory-logo.png` }

describe('colours', () => {
  it('normalises hex codes', () => {
    expect(normalizeHex('#0f2a44')).toBe('#0F2A44')
    expect(normalizeHex('0F2A44')).toBe('#0F2A44')
    expect(normalizeHex('#fa4')).toBe('#FFAA44')
    expect(normalizeHex('navy')).toBeNull()
    expect(normalizeHex('#12345')).toBeNull()
    expect(normalizeHex(null)).toBeNull()
  })

  it('needs white text to read on the main colour (4.5 : 1)', () => {
    expect(whiteContrast('#0F2A44')).toBeCloseTo(14.6, 0)
    expect(whiteIsReadableOn('#0F2A44')).toBe(true)
    expect(whiteIsReadableOn('#FDE68A')).toBe(false)
  })

  it('picks readable words for the accent: white, else the main colour, else ink', () => {
    expect(wordsOnAccent('#2B57D9', '#0F2A44')).toBe('#FFFFFF')
    expect(wordsOnAccent('#E3A12B', '#0F2A44')).toBe('#0F2A44') // The Road To Glory's gold button
    expect(wordsOnAccent('#FCD34D', '#0E7490')).toBe('#1B2340')
  })
})

describe('the one rule for "this pool has a design"', () => {
  // Ryan, 2026-12-20: "not all the fields should need to be filled to be customized pool".
  it('is ANY part saved — no part is required', () => {
    expect(hasCustomDesign({ brand_name: 'Road To Glory', brand_color: '#0F2A44' })).toBe(true)
    expect(hasCustomDesign({ brand_color: '0F2A44' })).toBe(true)
    expect(hasCustomDesign({ brand_name: 'Road To Glory' })).toBe(true)
    expect(hasCustomDesign({ brand_emoji: '🍺' })).toBe(true)
    expect(hasCustomDesign({ brand_logo_url: 'https://x.test/logo.png' })).toBe(true)
    expect(hasCustomDesign({ brand_accent: '#7FA4FF' })).toBe(true)
    // Nothing usable: blanks and a value that isn't a colour.
    expect(hasCustomDesign({ brand_name: '  ', brand_color: 'navy', brand_emoji: '', brand_logo_url: null })).toBe(false)
    expect(hasCustomDesign({})).toBe(false)
  })

  it('falls back for what isn\'t set: navy, no accent, no banner name', () => {
    // Test La Liga, 2026-12-20: an emoji and colours, no banner name — it now shows.
    expect(resolveDesign({ brand_emoji: '🍺', brand_color: '#C2410C', brand_accent: '#7FA4FF' })).toEqual({
      name: '', color: '#C2410C', accent: '#7FA4FF', logoUrl: null, emoji: '🍺',
    })
    expect(resolveDesign({ brand_name: ' Glory ' })).toEqual({ name: 'Glory', color: DEFAULT_MAIN, accent: null, logoUrl: null, emoji: null })
    expect(whiteIsReadableOn(DEFAULT_MAIN)).toBe(true)
    expect(resolveDesign({ brand_name: null })).toBeNull()
  })

  it('lets pool admins and super admins customize (free for now)', () => {
    expect(canCustomize({ role: 'admin', isSuperAdmin: false })).toBe(true)
    expect(canCustomize({ role: 'player', isSuperAdmin: false })).toBe(false)
    expect(canCustomize({ role: null, isSuperAdmin: true })).toBe(true)
  })
})

describe('web addresses', () => {
  it('takes lower-case letters, numbers and single dashes, 3–40 long', () => {
    expect(slugProblem('road-to-glory')).toBeNull()
    expect(slugProblem('rtg2027')).toBeNull()
    expect(slugProblem('ab')).toBe('format')
    expect(slugProblem('a'.repeat(41))).toBe('format')
    expect(slugProblem('-road')).toBe('format')
    expect(slugProblem('road-')).toBe('format')
    expect(slugProblem('road--glory')).toBe('format')
    expect(slugProblem('Road')).toBe('format')
    expect(slugProblem('road_glory')).toBe('format')
  })

  it('refuses our own routes and words that pass as SportPool', () => {
    for (const s of ['admin', 'api', 'demo', 'sargasso-sea', 'sportpool', 'support', 'play']) expect(slugProblem(s)).toBe('reserved')
    expect(slugProblem('tv')).not.toBeNull() // too short to reach the list, and refused either way
  })
})

describe('emoji and logos', () => {
  it('takes exactly one emoji', () => {
    expect(isSingleEmoji('⚽')).toBe(true)
    expect(isSingleEmoji('🇮🇪')).toBe(true)
    expect(isSingleEmoji('👍🏽')).toBe(true)
    expect(isSingleEmoji('⚽⚽')).toBe(false)
    expect(isSingleEmoji('A')).toBe(false)
    expect(isSingleEmoji('')).toBe(false)
  })

  it('knows a picture by its first bytes, not its claimed type', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])
    const html = new TextEncoder().encode('<html><script>')
    expect(sniffImageType(png)).toBe('image/png')
    expect(sniffImageType(jpg)).toBe('image/jpeg')
    expect(sniffImageType(webp)).toBe('image/webp')
    expect(sniffImageType(html)).toBeNull()
  })

  it('only accepts logos this pool uploaded', () => {
    expect(isPoolLogoUrl(`${BASE}/pools/${POOL}/logo-1.png`, POOL, BASE)).toBe(true)
    expect(isPoolLogoUrl(`${BASE}/pools/other/logo-1.png`, POOL, BASE)).toBe(false)
    expect(isPoolLogoUrl(`https://evil.example/pool-logos/pools/${POOL}/x.png`, POOL, BASE)).toBe(false)
    expect(isPoolLogoUrl(`${BASE}/pools/${POOL}/../other/x.png`, POOL, BASE)).toBe(false)
  })
})

describe('validateDesignPatch', () => {
  it('turns a good patch into column values', () => {
    const r = validateDesignPatch({ name: ' Road To Glory ', color: '0f2a44', accent: '#e3a12b', slug: 'Road-To-Glory', prizes: ['$504', '$252', ''] }, ctx)
    expect(r).toEqual({
      ok: true,
      update: {
        brand_name: 'Road To Glory', brand_color: '#0F2A44', brand_accent: '#E3A12B',
        brand_slug: 'road-to-glory', brand_landing_url: '/play/road-to-glory',
        brand_prize_1st: '$504', brand_prize_2nd: '$252', brand_prize_3rd: null,
      },
    })
  })

  it('says what is wrong, field by field', () => {
    // A light colour saves since step 5 (light designs, 2026-12-23); what isn't a colour still doesn't.
    const r = validateDesignPatch({ name: '', color: 'pale yellow', slug: 'admin', emoji: '⚽⚽', prizes: ['x'.repeat(41)], landingOn: 'yes' }, ctx)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(Object.keys(r.errors).sort()).toEqual(['color', 'emoji', 'landingOn', 'name', 'prizes', 'slug'])
    expect(r.errors.color).toBe('A colour like #0F2A44.')
    expect(r.errors.slug).toBe('This address isn’t available.')
  })

  it('accepts the current logo back unchanged, and uploads to this pool only', () => {
    expect(validateDesignPatch({ logoUrl: ctx.currentLogoUrl }, ctx).ok).toBe(true)
    expect(validateDesignPatch({ logoUrl: `${BASE}/pools/${POOL}/logo-9.webp` }, ctx).ok).toBe(true)
    expect(validateDesignPatch({ logoUrl: 'https://elsewhere.example/logo.png' }, ctx).ok).toBe(false)
  })

  it('clears with null; clearing the address clears the landing URL too', () => {
    expect(validateDesignPatch({ slug: null, emoji: null }, ctx)).toEqual({
      ok: true, update: { brand_slug: null, brand_landing_url: null, brand_emoji: null },
    })
  })

  it('reset removes the look and turns the page off, but keeps the address', () => {
    const r = validateDesignPatch({ reset: true }, ctx)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.update.brand_landing_on).toBe(false)
    expect(r.update.brand_name).toBeNull()
    expect('brand_slug' in r.update).toBe(false)
    expect('brand_landing_url' in r.update).toBe(false)
  })

  it('refuses an empty or malformed body', () => {
    expect(validateDesignPatch(null, ctx).ok).toBe(false)
    expect(validateDesignPatch([], ctx).ok).toBe(false)
    expect(validateDesignPatch({}, ctx).ok).toBe(false)
  })
})

describe('migration 217 guards exactly the design columns', () => {
  const sql = readFileSync(path.join(process.cwd(), 'lib/migrations/217_a_pools_design_is_set_by_the_server.sql'), 'utf8')
  const fn = sql.slice(sql.indexOf('create or replace function public.guard_pool_design()'), sql.indexOf('comment on function public.guard_pool_design()'))
  const trigger = sql.slice(sql.indexOf('create trigger pools_guard_design'))

  it.each(DESIGN_COLUMNS)('%s is checked on INSERT, on UPDATE and in the trigger', (col) => {
    const insert = fn.slice(fn.indexOf("if tg_op = 'INSERT'"), fn.indexOf('return new;', fn.indexOf("if tg_op = 'INSERT'")))
    const update = fn.slice(fn.indexOf('is distinct from\n'))
    expect(insert).toContain(`new.${col}`)
    expect(fn.slice(fn.lastIndexOf('if ('), fn.lastIndexOf('then'))).toContain(`new.${col}`)
    expect(update).toContain(`old.${col}`)
    expect(trigger).toContain(col)
  })

  it('lets the server through and stops only end-user roles', () => {
    expect(fn).toContain("if current_user not in ('authenticated', 'anon') then")
    expect(fn).toContain('security invoker')
    expect(trigger).toMatch(/before insert or update of/)
  })
})
