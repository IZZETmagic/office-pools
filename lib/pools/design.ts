// =============================================================
// A pool's custom design: one set of rules (Customize Design)
// =============================================================
// Pool admins design their own pool — logo or emoji, banner name, main and accent colours, and a
// landing page with its own web address. Everything that decides "does this pool have a design?",
// "is this colour readable?" or "can this address be used?" lives here, so the website, the API and
// (later) the app's mirror give the same answer. Before this file the website asked four different
// questions in four places (name + emoji/logo + colour; name + colour; name only; colour only).
//
// The columns are written only by the server (migration 217's guard); the API route checks every
// value with `validateDesignPatch` below before it writes.

import { contrastRatio } from '@/lib/design/colourOnSurface'
import { getCompetitionColor, hasCompetitionColor } from '@/lib/design/competitionColor'

/** Every column migration 217 guards. A test holds the migration to this list. */
export const DESIGN_COLUMNS = [
  'brand_name',
  'brand_slug',
  'brand_emoji',
  'brand_color',
  'brand_accent',
  'brand_logo_url',
  'brand_landing_url',
  'brand_prize_1st',
  'brand_prize_2nd',
  'brand_prize_3rd',
  'brand_landing_on',
  'brand_show_description',
] as const
export type DesignColumn = (typeof DESIGN_COLUMNS)[number]
export type DesignUpdate = Partial<Record<DesignColumn, string | boolean | null>>

export const WHITE = '#FFFFFF'
export const INK = '#1B2340'
/** White text on the main colour must reach this (WCAG AA for body text). */
export const MIN_TEXT_CONTRAST = 4.5
export const NAME_MAX = 30
export const PRIZE_MAX = 40
export const SLUG_MIN = 3
export const SLUG_MAX = 40
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const LOGO_MAX_BYTES = 2 * 1024 * 1024

/**
 * Addresses no pool may take: our own routes under /play and /tv, and words that would let a page
 * pass as SportPool itself. The static pages `/play/demo` and `/play/sargasso-sea` are real routes,
 * so a pool with those slugs would never be reached.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'admin', 'administrator', 'api', 'app', 'auth', 'billing', 'contact', 'dashboard', 'demo', 'help',
  'join', 'login', 'logout', 'official', 'play', 'pools', 'pricing', 'privacy', 'profile',
  'sargasso-sea', 'security', 'settings', 'signin', 'signup', 'sportpool', 'sport-pool', 'staff',
  'support', 'team', 'terms', 'tv', 'verify', 'www',
])

// ── colours ─────────────────────────────────────────────────────────────────────────────────────

/** '#0f2a44', '0F2A44' or '#fa4' → '#0F2A44' / '#FFAA44'; anything else → null. */
export function normalizeHex(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{6}$/.test(v)) return `#${v.toUpperCase()}`
  if (/^[0-9a-fA-F]{3}$/.test(v)) return `#${v.split('').map((c) => c + c).join('').toUpperCase()}`
  return null
}

/** White writing on this colour, as a ratio (14.6 for The Road To Glory's navy). */
export function whiteContrast(hex: string): number {
  return contrastRatio(WHITE, hex)
}

export function whiteIsReadableOn(hex: string): boolean {
  return whiteContrast(hex) >= MIN_TEXT_CONTRAST
}

/**
 * The colour for words on the accent (a button, a selected tab): white when it reads, else the main
 * colour, else ink. White on The Road To Glory's gold reads at about 2 : 1, so its buttons use navy.
 */
export function wordsOnAccent(accent: string, main: string | null): string {
  if (contrastRatio(WHITE, accent) >= MIN_TEXT_CONTRAST) return WHITE
  if (main && contrastRatio(main, accent) >= MIN_TEXT_CONTRAST) return main
  return INK
}

/** The darker end of a design's card gradient: the main colour at half its brightness. */
export function designShade(hex: string, keep = 0.5): string {
  const h = normalizeHex(hex) ?? '#000000'
  const n = parseInt(h.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c * keep))
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

/** The full-colour card's background (card "A · Full colour", Ryan 2026-12-20). */
export function designGradient(hex: string): string {
  const h = normalizeHex(hex) ?? '#000000'
  return `linear-gradient(155deg, ${h} 0%, ${designShade(h)} 100%)`
}

/**
 * The top of a designed pool on the website (Step 3, matched to the app's header): the main colour
 * at the left, darkening to about a third of its brightness at the right.
 *
 * ⚠ LEFT TO RIGHT, NOT CORNER TO CORNER (option A header, 2026-12-20). The header is two layers — a
 * pinned top row and the folding block under it — that meet in a straight line. A sideways sweep is
 * the same colour at every height, so the join cannot show.
 */
export function designHeaderGradient(hex: string): string {
  const h = normalizeHex(hex) ?? '#000000'
  return `linear-gradient(90deg, ${h} 0%, ${designShade(h, 0.72)} 60%, ${designShade(h, 0.35)} 100%)`
}

/**
 * The selected tab on a designed pool: filled with the accent, the words in whatever reads on it
 * (`wordsOnAccent`). With no accent chosen, the main colour and white — which always reads, since the
 * main colour must carry white text.
 */
export function selectedTabColours(main: string, accent: string | null): { fill: string; ink: string } {
  const m = normalizeHex(main) ?? INK
  const a = normalizeHex(accent)
  return a ? { fill: a, ink: wordsOnAccent(a, m) } : { fill: m, ink: WHITE }
}

// ── the swatches on the Colours screen ───────────────────────────────────────────────────────────

/** The main colours offered (Customize Design mockups). Every one carries white text at 4.5 : 1 or more. */
export const MAIN_SWATCHES = [
  { hex: '#0F2A44', name: 'Navy' },
  { hex: '#7A1020', name: 'Claret' },
  { hex: '#0B5D3B', name: 'Green' },
  { hex: '#3D195B', name: 'Purple' },
  { hex: '#0067B1', name: 'Blue' },
  { hex: '#C2410C', name: 'Orange' },
  { hex: '#111827', name: 'Black' },
  { hex: '#0E7490', name: 'Teal' },
] as const

/** The accents offered. Words on an accent pick their own colour (`wordsOnAccent`). */
export const ACCENT_SWATCHES = [
  { hex: '#E3A12B', name: 'Gold' },
  { hex: '#FFFFFF', name: 'White' },
  { hex: '#34D972', name: 'Lime' },
  { hex: '#F87171', name: 'Coral' },
  { hex: '#7FA4FF', name: 'Sky' },
  { hex: '#F472B6', name: 'Pink' },
] as const

/** A swatch's name, or the colour itself ("#12AB34") when it isn't one of them. */
export function colourName(hex: string | null | undefined): string | null {
  const h = normalizeHex(hex)
  if (!h) return null
  return [...MAIN_SWATCHES, ...ACCENT_SWATCHES].find((s) => s.hex === h)?.name ?? h
}

/**
 * The nearest darker shade of a colour that carries white text — offered under the "too light" error.
 * Null if the colour already reads (nothing to suggest) or isn't a colour.
 */
export function closestReadable(hex: string | null | undefined): string | null {
  const h = normalizeHex(hex)
  if (!h || whiteIsReadableOn(h)) return null
  for (let keep = 0.96; keep > 0; keep -= 0.04) {
    const shade = designShade(h, keep)
    if (whiteIsReadableOn(shade)) return shade
  }
  return '#000000'
}

// ── landing pages: open to pool admins ────────────────────────────────────────────────────────────

/**
 * Pool admins turn their pool's landing page on, and set its address and prizes. Opened 2026-12-20
 * (Ryan: "Yes") once build plan steps 7–9 were all live — a page for every game, the share preview,
 * report and take-down — as the plan's Order required. Super admins always could. Set false to close
 * them again; nothing else needs to change (the route, the pages and the app all read canEditLanding).
 */
export const LANDING_PAGES_OPEN = true

export function canEditLanding(who: { isSuperAdmin: boolean }): boolean {
  return LANDING_PAGES_OPEN || who.isSuperAdmin
}

/**
 * Does a save touch the landing page? Turning it OFF doesn't count (anyone who can customize may), and
 * neither does "Reset to SportPool look", which only ever turns a page off.
 */
export function touchesLanding(input: unknown): boolean {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const p = input as Record<string, unknown>
  if (p.reset === true) return false
  return 'slug' in p || 'prizes' in p || 'showDescription' in p || ('landingOn' in p && p.landingOn !== false)
}

/** Free-address ideas when the one asked for is taken: the year, "the-", "-pool", "-2". */
export function slugCandidates(slug: string, year: number): string[] {
  const s = slug.trim().toLowerCase().replace(/^the-/, '')
  const out = [`${s}-${year}`, `the-${s}`, `${s}-pool`, `${s}-2`]
  return [...new Set(out)].filter((c) => c !== slug && slugProblem(c) === null)
}

// ── does this pool have a design? ───────────────────────────────────────────────────────────────

/** A pool's design columns. A column a reader didn't select counts as not set. */
export type DesignFields = {
  brand_name?: string | null
  brand_color?: string | null
  brand_accent?: string | null
  brand_logo_url?: string | null
  brand_emoji?: string | null
}

/** The main colour a design uses when none is saved: SportPool's dark navy, which carries white text. */
export const DEFAULT_MAIN = INK

/**
 * The pool's league colour, as a design's main colour when none is saved (Ryan, 2026-12-20: "Use
 * league colour"), made readable for white words if it isn't (the World Cup's gold and La Liga's red
 * darken a little). Null for a competition with no colour of its own: the design then uses navy.
 */
export function leagueMain(league: number | null | undefined): string | null {
  if (!hasCompetitionColor(league)) return null
  const c = getCompetitionColor(league)
  return whiteIsReadableOn(c) ? c : closestReadable(c)
}

/**
 * The one rule (Ryan, 2026-12-20: "not all the fields should need to be filled"): a pool is customized
 * as soon as ANY part of its design is saved — a logo or emoji, a banner name, a main colour or an
 * accent. What isn't set falls back (`resolveDesign`): the main colour to DEFAULT_MAIN, the accent to
 * white, no banner line, and the mark to a letter.
 */
export function hasCustomDesign(pool: DesignFields): boolean {
  return (
    !!pool.brand_name?.trim() ||
    !!pool.brand_emoji?.trim() ||
    !!pool.brand_logo_url?.trim() ||
    normalizeHex(pool.brand_color) !== null ||
    normalizeHex(pool.brand_accent) !== null
  )
}

/** A design, ready to draw: what's set, and the fallbacks for what isn't. Null when nothing is set. */
export type ResolvedDesign = { name: string; color: string; accent: string | null; logoUrl: string | null; emoji: string | null }

/**
 * `league` is the pool's competition (`tournaments.external_league_id`): with no main colour saved,
 * the design takes the league's colour (`leagueMain`), else navy.
 */
export function resolveDesign(pool: DesignFields, league?: number | null): ResolvedDesign | null {
  if (!hasCustomDesign(pool)) return null
  return {
    name: pool.brand_name?.trim() ?? '',
    color: normalizeHex(pool.brand_color) ?? leagueMain(league) ?? DEFAULT_MAIN,
    accent: normalizeHex(pool.brand_accent),
    logoUrl: pool.brand_logo_url?.trim() || null,
    emoji: pool.brand_emoji?.trim() || null,
  }
}

/**
 * Who may change a pool's design. Free for every pool admin for now (Ryan, 2026-12-20); when it moves
 * onto a plan, the plan check goes here and nowhere else — and pools that already have a design keep it.
 */
export function canCustomize(who: { role: string | null | undefined; isSuperAdmin: boolean }): boolean {
  return who.isSuperAdmin || who.role === 'admin'
}

// ── web address ─────────────────────────────────────────────────────────────────────────────────

export type SlugProblem = 'format' | 'reserved'

/** Lower-case letters, numbers and single dashes, 3–40 long, not starting or ending with a dash. */
export function slugProblem(slug: string): SlugProblem | null {
  if (slug.length < SLUG_MIN || slug.length > SLUG_MAX) return 'format'
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(slug) || slug.includes('--')) return 'format'
  if (RESERVED_SLUGS.has(slug)) return 'reserved'
  return null
}

export function landingPath(slug: string): string {
  return `/play/${slug}`
}

// ── emoji ───────────────────────────────────────────────────────────────────────────────────────

/** Exactly one emoji (one grapheme that is a pictograph, flags and skin tones included). */
export function isSingleEmoji(value: string): boolean {
  const v = value.trim()
  if (!v || v.length > 16) return false
  const graphemes = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(v)]
  return graphemes.length === 1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(v)
}

// ── logos ───────────────────────────────────────────────────────────────────────────────────────

/**
 * What a file really is, from its first bytes. The upload's declared type comes from the browser, and
 * the bucket is public, so the route also checks the bytes match (PNG, JPEG or WebP).
 */
export function sniffImageType(bytes: Uint8Array): (typeof LOGO_TYPES)[number] | null {
  const at = (i: number, ...b: number[]) => b.every((x, j) => bytes[i + j] === x)
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'
  return null
}

/** Where a pool admin's uploads go: `pools/<pool_id>/` in the public `pool-logos` bucket. */
export function logoFolder(poolId: string): string {
  return `pools/${poolId}/`
}

/** True when `url` is a file this pool uploaded through the design route. */
export function isPoolLogoUrl(url: string, poolId: string, publicBase: string): boolean {
  return url.startsWith(`${publicBase.replace(/\/$/, '')}/${logoFolder(poolId)}`) && !url.includes('..')
}

// ── what an admin sends ─────────────────────────────────────────────────────────────────────────

/** The body of PATCH /api/pools/[pool_id]/design. Every field is optional; null clears it. */
export type DesignPatch = {
  name?: string | null
  emoji?: string | null
  logoUrl?: string | null
  color?: string | null
  accent?: string | null
  slug?: string | null
  prizes?: (string | null)[] | null
  landingOn?: boolean
  showDescription?: boolean
  /** "Reset to SportPool look": the look goes and the page turns off; the address stays the pool's. */
  reset?: boolean
}

export type DesignField = Exclude<keyof DesignPatch, 'reset'>
export type DesignResult =
  | { ok: true; update: DesignUpdate }
  | { ok: false; errors: Partial<Record<DesignField | 'body', string>> }

type Context = {
  poolId: string
  /** The public URL prefix of the `pool-logos` bucket, e.g. https://x.supabase.co/storage/v1/object/public/pool-logos */
  logoBase: string
  /** The pool's current logo, which may be sent back unchanged even if it predates `pools/<id>/`. */
  currentLogoUrl: string | null
}

const str = (v: unknown): v is string => typeof v === 'string'

/**
 * Check what an admin sent and turn it into column values. Errors are short, for the field they're
 * about (minimal copy: the page shows them under the control). Nothing here touches the database.
 */
export function validateDesignPatch(input: unknown, ctx: Context): DesignResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: { body: 'Nothing to save.' } }
  const p = input as Record<string, unknown>

  if (p.reset === true) {
    return {
      ok: true,
      update: {
        brand_name: null, brand_emoji: null, brand_logo_url: null, brand_color: null, brand_accent: null,
        brand_prize_1st: null, brand_prize_2nd: null, brand_prize_3rd: null,
        brand_landing_on: false, brand_show_description: false,
      },
    }
  }

  const errors: Partial<Record<DesignField | 'body', string>> = {}
  const update: DesignUpdate = {}

  if ('name' in p) {
    if (p.name === null) update.brand_name = null
    else if (!str(p.name) || !p.name.trim() || p.name.trim().length > NAME_MAX) errors.name = `1–${NAME_MAX} characters.`
    else update.brand_name = p.name.trim()
  }

  if ('emoji' in p) {
    if (p.emoji === null) update.brand_emoji = null
    else if (!str(p.emoji) || !isSingleEmoji(p.emoji)) errors.emoji = 'One emoji.'
    else update.brand_emoji = p.emoji.trim()
  }

  if ('logoUrl' in p) {
    if (p.logoUrl === null) update.brand_logo_url = null
    else if (!str(p.logoUrl)) errors.logoUrl = 'Upload the picture again.'
    else if (p.logoUrl === ctx.currentLogoUrl || isPoolLogoUrl(p.logoUrl, ctx.poolId, ctx.logoBase)) update.brand_logo_url = p.logoUrl
    else errors.logoUrl = 'Upload the picture again.'
  }

  if ('color' in p) {
    if (p.color === null) update.brand_color = null
    else {
      const hex = str(p.color) ? normalizeHex(p.color) : null
      if (!hex) errors.color = 'A colour like #0F2A44.'
      else if (!whiteIsReadableOn(hex)) errors.color = `Too light for white text (${whiteContrast(hex).toFixed(1)} : 1, needs ${MIN_TEXT_CONTRAST}).`
      else update.brand_color = hex
    }
  }

  if ('accent' in p) {
    if (p.accent === null) update.brand_accent = null
    else {
      const hex = str(p.accent) ? normalizeHex(p.accent) : null
      if (!hex) errors.accent = 'A colour like #E3A12B.'
      else update.brand_accent = hex
    }
  }

  if ('slug' in p) {
    if (p.slug === null) {
      update.brand_slug = null
      update.brand_landing_url = null
    } else if (!str(p.slug)) errors.slug = 'Lower-case letters, numbers and dashes.'
    else {
      const slug = p.slug.trim().toLowerCase()
      const problem = slugProblem(slug)
      if (problem === 'reserved') errors.slug = 'This address isn’t available.'
      else if (problem) errors.slug = `Lower-case letters, numbers and dashes, ${SLUG_MIN}–${SLUG_MAX} long.`
      else {
        update.brand_slug = slug
        update.brand_landing_url = landingPath(slug)
      }
    }
  }

  if ('prizes' in p) {
    const cols = ['brand_prize_1st', 'brand_prize_2nd', 'brand_prize_3rd'] as const
    if (p.prizes === null) cols.forEach((c) => (update[c] = null))
    else if (!Array.isArray(p.prizes) || p.prizes.length > 3) errors.prizes = 'Up to three.'
    else {
      const prizes = p.prizes as unknown[]
      let bad = false
      cols.forEach((c, i) => {
        const v = prizes[i]
        if (v === undefined || v === null || (str(v) && !v.trim())) update[c] = null
        else if (!str(v) || v.trim().length > PRIZE_MAX) bad = true
        else update[c] = v.trim()
      })
      if (bad) errors.prizes = `Up to ${PRIZE_MAX} characters each.`
    }
  }

  if ('landingOn' in p) {
    if (typeof p.landingOn !== 'boolean') errors.landingOn = 'On or off.'
    else update.brand_landing_on = p.landingOn
  }

  if ('showDescription' in p) {
    if (typeof p.showDescription !== 'boolean') errors.showDescription = 'On or off.'
    else update.brand_show_description = p.showDescription
  }

  if (Object.keys(errors).length) return { ok: false, errors }
  if (!Object.keys(update).length) return { ok: false, errors: { body: 'Nothing to save.' } }
  return { ok: true, update }
}
