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
 * pass as SportPool itself. `demo` stays taken: /play/demo and /tv/demo redirect home
 * (next.config.ts), so a pool with that slug would never be reached.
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

/**
 * The full-colour card's background (card "A · Full colour", Ryan, 2026-12-20). A design that carries
 * white words darkens to half its brightness; a light one (`designLook`) only as far as its words read.
 */
export function designGradient(hex: string, accent: string | null = null): string {
  const [from, to] = designLook(hex, accent).cardStops
  return `linear-gradient(155deg, ${from} 0%, ${to} 100%)`
}

/**
 * The top of a designed pool on the website (Step 3, matched to the app's header): the main colour
 * at the left, darkening to about a third of its brightness at the right (a light design: only as far
 * as its words read, `designLook`).
 *
 * ⚠ LEFT TO RIGHT, NOT CORNER TO CORNER (option A header, 2026-12-20). The header is two layers — a
 * pinned top row and the folding block under it — that meet in a straight line. A sideways sweep is
 * the same colour at every height, so the join cannot show.
 */
export function designHeaderGradient(hex: string, accent: string | null = null): string {
  const [a, b, c] = designLook(hex, accent).headerStops
  return `linear-gradient(90deg, ${a} 0%, ${b} 60%, ${c} 100%)`
}

/**
 * The selected tab on a designed pool: filled with the accent, the words in whatever reads on it
 * (`wordsOnAccent`); with no accent chosen, the main colour in white words.
 *
 * A light design (dark words, the plan's step 3): the tab sits in the header's own light colour, so it
 * is filled with the second colour where that shows at 3 : 1 on the header, else the words' colour
 * (`designLook().mark`), and its words are the first of white, the main colour, ink and black that
 * reads on that fill at 4.5 : 1 — one of white and black always does.
 */
export function selectedTabColours(main: string, accent: string | null): { fill: string; ink: string } {
  const m = normalizeHex(main) ?? INK
  const a = normalizeHex(accent)
  const look = designLook(m, a)
  if (look.light) {
    const fill = look.mark
    const ink = [WHITE, m, INK, BLACK].find((c) => contrastRatio(c, fill) >= MIN_TEXT_CONTRAST) ?? WHITE
    return { fill, ink }
  }
  return a ? { fill: a, ink: wordsOnAccent(a, m) } : { fill: m, ink: WHITE }
}

// ── light designs: option A, "dark words" (Ryan, 2026-12-22) ─────────────────────────────────────
// A pool may be a light colour (yellow, sky, white…) with a dark second colour. Its words turn dark
// instead of white, so no colour has to be refused. Every surface that draws a design reads its
// colours from `designLook`, so the cards, the header and the public pages agree, and the app's copy
// (mobile/lib/poolDesign.ts) is held to the same answers by designMirror.guard.test.ts.
// Plan: drafts/2026-12-22_light_pool_designs_plan.md.

/**
 * Pool admins may save a main colour that won't carry white words. ON since step 5 (2026-12-23): the
 * cards, the pool header and the public pages all draw a light design, and the app updates that draw
 * them are out on both app versions. ⚠ It stays a switch: set false and `validateDesignPatch` refuses
 * a light main colour again, and both Colours screens bring back "Too light" and the darker shade.
 */
export const LIGHT_DESIGNS_OPEN = true

/** A mark (the picks ring, the tick, the status dot) must stand out at this ratio (WCAG, non-text). */
export const MIN_MARK_CONTRAST = 3

const BLACK = '#000000'
/** A light design's number strip: white over the colour, so it is lighter than the card, not darker. */
const LIGHT_STRIP = 'rgba(255,255,255,0.50)'
/** The readable amber (warning-700) for "predictions needed" on a light design. */
const DUE_AMBER = '#B45309'

export type WordsFrom = 'white' | 'accent' | 'ink' | 'black'

/**
 * The colour of every word on a design: white if it reads on the main colour, else the pool's second
 * (accent) colour if that reads, else SportPool's ink, else black — which always reads where white
 * doesn't. Every design that exists today gets white.
 */
export function designWords(main: string, accent: string | null | undefined): { colour: string; from: WordsFrom } {
  const m = normalizeHex(main) ?? INK
  if (contrastRatio(WHITE, m) >= MIN_TEXT_CONTRAST) return { colour: WHITE, from: 'white' }
  const a = normalizeHex(accent)
  if (a && contrastRatio(a, m) >= MIN_TEXT_CONTRAST) return { colour: a, from: 'accent' }
  if (contrastRatio(INK, m) >= MIN_TEXT_CONTRAST) return { colour: INK, from: 'ink' }
  return { colour: BLACK, from: 'black' }
}

/** Every colour a designed surface draws, for one design. */
export type DesignLook = {
  /** Dark words on a light colour: the strip lightens, and the result dots take their light-theme shades. */
  light: boolean
  /** The words' colour, and which rule gave it (`designWords`). */
  words: string
  wordsFrom: WordsFrom
  /** The faintest the words may fade and still read (0 on a design with white words: today's strengths stand). */
  minAlpha: number
  /** The card's gradient, top left to bottom right. */
  cardStops: [string, string]
  /** The pool header's gradient, left to right, at 0 %, 60 % and 100 %. */
  headerStops: [string, string, string]
  /** The words at the card's strengths: the pool name, the status line, the banner name, captions, muted values. */
  text: string
  quiet: string
  soft: string
  caption: string
  muted: string
  /** Behind a chip, and behind an emoji, letter or league mark. */
  chip: string
  tile: string
  /** Behind a logo, and the hairline round it on a light design (null when there is none). */
  logoTile: string
  logoEdge: string | null
  divider: string
  emptyDot: string
  ringTrack: string
  strip: string
  /** A round button on the pool header. */
  button: string
  /** The ring round a member's face on a Home card: the card's colour low on its gradient, where the faces sit. */
  faceRing: string
  /**
   * The "predictions needed" dot: null on a design with white words (each platform's own bright amber,
   * as today); on a light one the readable amber where it shows at 3 : 1, else the words.
   */
  due: string | null
  /** The picks ring, the tick and the status dot; and the check drawn inside the tick. */
  mark: string
  markInk: string
}

/** `colour` at `alpha`, as CSS: rgba(15,42,68,0.70). */
function rgbaOf(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha.toFixed(2)})`
}

/** `fg` laid over `bg` at `alpha`, as the solid colour the eye sees. */
function mix(fg: string, alpha: number, bg: string): string {
  const f = parseInt(fg.slice(1), 16)
  const b = parseInt(bg.slice(1), 16)
  const ch = [16, 8, 0].map((sh) => Math.round(((f >> sh) & 255) * alpha + ((b >> sh) & 255) * (1 - alpha)))
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

/** Today's card A and header: white words, a darker strip, the accent (else white) on the marks. */
function darkLook(main: string, accent: string | null): DesignLook {
  return {
    light: false,
    words: WHITE,
    wordsFrom: 'white',
    minAlpha: 0,
    cardStops: [main, designShade(main)],
    headerStops: [main, designShade(main, 0.72), designShade(main, 0.35)],
    text: WHITE,
    quiet: 'rgba(255,255,255,0.78)',
    soft: 'rgba(255,255,255,0.70)',
    caption: 'rgba(255,255,255,0.68)',
    muted: 'rgba(255,255,255,0.60)',
    chip: 'rgba(255,255,255,0.16)',
    tile: 'rgba(255,255,255,0.14)',
    logoTile: 'rgba(255,255,255,0.95)',
    logoEdge: null,
    divider: 'rgba(255,255,255,0.12)',
    emptyDot: 'rgba(255,255,255,0.20)',
    ringTrack: 'rgba(255,255,255,0.18)',
    strip: 'rgba(0,0,0,0.28)',
    button: 'rgba(255,255,255,0.18)',
    faceRing: designShade(main, 0.62),
    due: null,
    mark: accent ?? WHITE,
    markInk: main,
  }
}

/**
 * Every colour a design is drawn in. A design whose main colour carries white words — every design
 * saved so far — gets exactly today's look. A light one gets dark words (`designWords`), and:
 * - its gradient deepens (to no less than 84 % brightness) only while the words keep 85 % of their contrast;
 * - its softer words fade only as far as they still read at 4.5 : 1 on every part of the card and header;
 * - its strip is lighter than the card, and its chips darker — or lighter, where darker would cost the words;
 * - its marks take the second colour only where it stands out at 3 : 1 on the card and the strip, else the words.
 */
export function designLook(main: string, accent: string | null | undefined): DesignLook {
  const m = normalizeHex(main) ?? INK
  const a = normalizeHex(accent)
  const { colour: words, from } = designWords(m, a)
  if (from === 'white') return darkLook(m, a)

  const keep = Math.max(MIN_TEXT_CONTRAST, contrastRatio(words, m) * 0.85)
  let deep = m
  for (let i = 1; i <= 8; i++) {
    const s = designShade(m, (100 - 2 * i) / 100)
    if (contrastRatio(words, s) < keep) break
    deep = s
  }
  // Every part of the card and header the words sit on: the colour, its deepest end, the light strip, the header's middle.
  const lightest = mix(WHITE, 0.5, m)
  const grounds = [m, deep, lightest, mix(deep, 0.5, m)]
  const readsOnAll = (c: string, alpha: number, need: number) => grounds.every((g) => contrastRatio(alpha < 1 ? mix(c, alpha, g) : c, g) >= need)
  let minAlpha = 1
  for (let i = 25; i < 50; i++) {
    if (readsOnAll(words, i / 50, MIN_TEXT_CONTRAST)) {
      minAlpha = i / 50
      break
    }
  }
  const text = (alpha: number) => rgbaOf(words, Math.max(alpha, minAlpha))
  const darkFill = grounds.every((g) => contrastRatio(words, mix(words, 0.1, g)) >= MIN_TEXT_CONTRAST)
  const fill = darkFill ? rgbaOf(words, 0.1) : 'rgba(255,255,255,0.45)'
  const mark = a && readsOnAll(a, 1, MIN_MARK_CONTRAST) ? a : words
  return {
    light: true,
    words,
    wordsFrom: from,
    minAlpha,
    cardStops: [m, deep],
    headerStops: [m, mix(deep, 0.5, m), deep],
    text: words,
    quiet: text(0.78),
    soft: text(0.7),
    caption: text(0.68),
    muted: text(0.6),
    chip: fill,
    tile: fill,
    logoTile: 'rgba(255,255,255,0.95)',
    logoEdge: rgbaOf(words, 0.12),
    divider: rgbaOf(words, 0.14),
    emptyDot: rgbaOf(words, 0.18),
    ringTrack: rgbaOf(words, 0.16),
    strip: LIGHT_STRIP,
    button: rgbaOf(words, 0.1),
    faceRing: mix(deep, 0.76, m),
    due: readsOnAll(DUE_AMBER, 1, MIN_MARK_CONTRAST) ? DUE_AMBER : words,
    mark,
    markInk: m,
  }
}

/**
 * The design's words at another strength (the header's 85 %, "Powered by SportPool" at 55 %…). On a
 * design with white words, exactly that strength; on a light one, never fainter than still reads.
 */
export function designText(look: DesignLook, alpha: number): string {
  return rgbaOf(look.words, look.light ? Math.max(alpha, look.minAlpha) : alpha)
}

/**
 * The website's pool header colours, as CSS variables: DesignedPoolHeader sets them, and the links,
 * the menu and the tabs PoolDetail puts in the header read them through `var()`.
 *
 * A design with white words gets exactly the colours its classes had — white at 85, 80, 70, 65, 60,
 * 55 and 50 %, fills of white at 20 and 10 %. A light one gets its words at those strengths (never
 * fainter than reads), its chip fill, and:
 * - idle tabs with NO fill: faded words drop below 4.5 : 1 on a 10 % tint of the words (as mocked);
 * - a hover that turns the words full, on the chip fill (which holds them at 4.5 : 1).
 */
export function designHeaderVars(look: DesignLook): Record<`--dh-${string}`, string> {
  const t = (alpha: number) => designText(look, alpha)
  const lit = look.light
  return {
    '--dh-text': look.text,
    '--dh-85': t(0.85),
    '--dh-80': t(0.8),
    '--dh-70': t(0.7),
    '--dh-65': t(0.65),
    '--dh-60': t(0.6),
    '--dh-55': t(0.55),
    '--dh-50': t(0.5),
    // Behind a chip: Admin, the mode.
    '--dh-chip': lit ? look.chip : 'rgba(255,255,255,0.20)',
    // Behind a tab that isn't selected, and the landing page link.
    '--dh-tab': lit ? 'rgba(255,255,255,0)' : 'rgba(255,255,255,0.10)',
    // Behind a menu row or the menu button on hover, under full words.
    '--dh-hover': lit ? look.chip : 'rgba(255,255,255,0.10)',
    // The menu's small links on hover: 80 % white, or the full dark words.
    '--dh-80-hover': lit ? look.text : t(0.8),
    // The menu's edge and rules (white at 10 %), and the line before the admin tabs (at 20 %).
    '--dh-line': lit ? look.divider : 'rgba(255,255,255,0.10)',
    '--dh-rule': lit ? look.divider : 'rgba(255,255,255,0.20)',
  }
}

/**
 * A light card close to the page behind it (a white design on the light theme) gets a hairline edge,
 * so it doesn't merge into the page. Cards with white words never do: they look as they do today.
 */
/** That hairline: SportPool's ink at 12 %. */
export const DESIGN_EDGE = 'rgba(27,35,64,0.12)'

export function designNeedsEdge(look: DesignLook, page: string): boolean {
  const p = normalizeHex(page)
  return look.light && p !== null && contrastRatio(look.cardStops[0], p) < 1.25
}

// ── the swatches on the Colours screen ───────────────────────────────────────────────────────────

/**
 * The main colours offered on the Colours screen (Ryan, 2026-12-23: more of them, in tabs like the
 * avatar builder): fifteen that carry white words, then ten light ones whose words turn dark.
 */
export const MAIN_SWATCHES = [
  // Fifteen that carry white words, then ten light ones whose words turn dark (`designWords`).
  { hex: '#0F2A44', name: 'Navy' },
  { hex: '#1D4ED8', name: 'Royal' },
  { hex: '#0067B1', name: 'Blue' },
  { hex: '#0E7490', name: 'Teal' },
  { hex: '#0B5D3B', name: 'Green' },
  { hex: '#14532D', name: 'Forest' },
  { hex: '#7A1020', name: 'Claret' },
  { hex: '#B91C1C', name: 'Red' },
  { hex: '#5C1A33', name: 'Maroon' },
  { hex: '#3D195B', name: 'Purple' },
  { hex: '#6D28D9', name: 'Violet' },
  { hex: '#C2410C', name: 'Orange' },
  { hex: '#6B3E26', name: 'Brown' },
  { hex: '#374151', name: 'Charcoal' },
  { hex: '#111827', name: 'Black' },
  // Light: dark words.
  { hex: '#FFD100', name: 'Yellow' },
  { hex: '#E3A12B', name: 'Gold' },
  { hex: '#F97316', name: 'Tangerine' },
  { hex: '#8FC9F0', name: 'Sky' },
  { hex: '#6EE7B7', name: 'Mint' },
  { hex: '#A3E635', name: 'Lime' },
  { hex: '#F9A8D4', name: 'Pink' },
  { hex: '#C4B5FD', name: 'Lilac' },
  { hex: '#D1D5DB', name: 'Silver' },
  { hex: '#FFFFFF', name: 'White' },
] as const

/** The accents offered. Words on an accent pick their own colour (`wordsOnAccent`). A colour in both lists has one name. */
export const ACCENT_SWATCHES = [
  // Fourteen bright ones for a dark main colour, then eleven dark ones for a light main colour,
  // where they become its words if they read.
  { hex: '#E3A12B', name: 'Gold' },
  { hex: '#FFD100', name: 'Yellow' },
  { hex: '#F59E0B', name: 'Amber' },
  { hex: '#FB923C', name: 'Orange' },
  { hex: '#F87171', name: 'Coral' },
  { hex: '#EF4444', name: 'Scarlet' },
  { hex: '#F472B6', name: 'Pink' },
  { hex: '#A78BFA', name: 'Lavender' },
  { hex: '#7FA4FF', name: 'Sky' },
  { hex: '#22D3EE', name: 'Cyan' },
  { hex: '#6EE7B7', name: 'Mint' },
  { hex: '#34D972', name: 'Lime' },
  { hex: '#D1D5DB', name: 'Silver' },
  { hex: '#FFFFFF', name: 'White' },
  // Dark: for a light main colour.
  { hex: '#0F2A44', name: 'Navy' },
  { hex: '#1D4ED8', name: 'Royal' },
  { hex: '#0E7490', name: 'Teal' },
  { hex: '#14532D', name: 'Forest' },
  { hex: '#7A1020', name: 'Claret' },
  { hex: '#B91C1C', name: 'Red' },
  { hex: '#5C1A33', name: 'Maroon' },
  { hex: '#3D195B', name: 'Purple' },
  { hex: '#6B3E26', name: 'Brown' },
  { hex: '#374151', name: 'Charcoal' },
  { hex: '#111827', name: 'Black' },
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
 * report and take-down — as the plan's Order required. Staff always can. Set false to close
 * them again; nothing else needs to change (the route, the pages and the app all read canEditLanding).
 */
export const LANDING_PAGES_OPEN = true

/** `staff` is /staff's Design tab, never a player's account. */
export function canEditLanding({ staff = false }: { staff?: boolean } = {}): boolean {
  return LANDING_PAGES_OPEN || staff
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
 * Below this, white is nowhere near reading on a league colour, so the fallback keeps the real colour
 * and its words turn dark. From here up to 4.5 : 1 the colour darkens a touch and keeps white words.
 */
const LEAGUE_KEEPS_WHITE_FROM = 3

/**
 * The pool's league colour, as a design's main colour when none is saved (Ryan, 2026-12-20: "Use
 * league colour"). A colour white doesn't read on is used as it is with dark words when white is
 * nowhere near reading (the World Cup's gold, 2.4 : 1, takes ink words), else darkened a touch so it
 * keeps white words (La Liga's red, 4.2 : 1: its real red would need black) — Ryan, 2026-12-23.
 * Null for a competition with no colour of its own: the design then uses navy.
 */
export function leagueMain(league: number | null | undefined): string | null {
  if (!hasCompetitionColor(league)) return null
  const c = getCompetitionColor(league)
  if (whiteIsReadableOn(c)) return c
  if (LIGHT_DESIGNS_OPEN && whiteContrast(c) < LEAGUE_KEEPS_WHITE_FROM) return c
  return closestReadable(c)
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
export function canCustomize(who: { role: string | null | undefined }): boolean {
  return who.role === 'admin'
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
      else if (!LIGHT_DESIGNS_OPEN && !whiteIsReadableOn(hex)) errors.color = `Too light for white text (${whiteContrast(hex).toFixed(1)} : 1, needs ${MIN_TEXT_CONTRAST}).`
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
