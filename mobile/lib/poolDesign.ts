// =============================================================
// A pool's own design (Customize Design), for the app's cards
// =============================================================
// ⚠ A COPY of the colour rules in the website's `lib/pools/design.ts` — the app is a separate npm
// project and cannot import it. `lib/pools/__tests__/designMirror.guard.test.ts` (web) imports BOTH
// and checks they give the same answers, so keep this file free of imports: the test loads it as is.
//
// What a card needs: whether the pool has a design at all (the one rule — a banner name and a usable
// main colour), and the colours of card "A · Full colour" (Ryan, 2026-12-20): the whole card in the
// main colour, darkening to half its brightness, with the accent on the picks ring and status.
// =============================================================

/** '#0f2a44', '0F2A44' or '#fa4' → '#0F2A44' / '#FFAA44'; anything else → null. */
export function normalizeHex(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(v)) return `#${v.toUpperCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(v)) return `#${v.split('').map((c) => c + c).join('').toUpperCase()}`;
  return null;
}

/** The darker end of a design's card gradient: the main colour at half its brightness. */
export function designShade(hex: string, keep = 0.5): string {
  const h = normalizeHex(hex) ?? '#000000';
  const n = parseInt(h.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c * keep));
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** WCAG contrast between two colours — the website's `contrastRatio` (lib/design/colourOnSurface.ts). */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const x = hex.replace('#', '');
    const [r, g, bl] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const f = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
  };
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const WHITE = '#FFFFFF';
const INK = '#1B2340';
export const MIN_TEXT_CONTRAST = 4.5;

/**
 * Landing pages are open to pool admins (2026-12-20) — the website's LANDING_PAGES_OPEN. The route
 * decides for real (`landingAllowed`); this only words the Settings card.
 */
export const LANDING_PAGES_OPEN = true;
export const NAME_MAX = 30;
export const PRIZE_MAX = 40;
export const SLUG_MAX = 40;

/** White writing on this colour, as a ratio. */
export function whiteContrast(hex: string): number {
  return contrastRatio(WHITE, hex);
}

/** The main colour must carry white text (the website refuses it otherwise). */
export function whiteIsReadableOn(hex: string): boolean {
  return whiteContrast(hex) >= MIN_TEXT_CONTRAST;
}

/** The main colours offered on the Colours screen — the website's MAIN_SWATCHES. */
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
] as const;

/** The accents offered — the website's ACCENT_SWATCHES. */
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
] as const;

/** A swatch's name, or the colour itself when it isn't one of them. */
export function colourName(hex: string | null | undefined): string | null {
  const h = normalizeHex(hex);
  if (!h) return null;
  return [...MAIN_SWATCHES, ...ACCENT_SWATCHES].find((s) => s.hex === h)?.name ?? h;
}

/** The nearest darker shade that carries white text; null if the colour already reads. */
export function closestReadable(hex: string | null | undefined): string | null {
  const h = normalizeHex(hex);
  if (!h || whiteIsReadableOn(h)) return null;
  for (let keep = 0.96; keep > 0; keep -= 0.04) {
    const shade = designShade(h, keep);
    if (whiteIsReadableOn(shade)) return shade;
  }
  return '#000000';
}

/**
 * The colour for words on the accent: white when it reads, else the main colour, else ink. White on
 * The Road To Glory's gold reads at about 2 : 1, so its selected tab is written in navy.
 */
export function wordsOnAccent(accent: string, main: string | null): string {
  if (contrastRatio(WHITE, accent) >= MIN_TEXT_CONTRAST) return WHITE;
  if (main && contrastRatio(main, accent) >= MIN_TEXT_CONTRAST) return main;
  return INK;
}

/**
 * The selected tab on a designed pool (Customize Design step 3): filled with the accent, the words
 * in whatever reads on it; with no accent chosen, the main colour in white words.
 *
 * A light design (dark words, the plan's step 3): filled with the second colour where that shows at
 * 3 : 1 on the header, else the words' colour (`designLook().mark`), its words the first of white,
 * the main colour, ink and black that reads on that fill — one of white and black always does. The
 * app's white stand-in for "no accent" gives the same answer: white never shows on a light design.
 */
export function selectedTabColours(main: string, accent: string | null): { fill: string; ink: string } {
  const m = normalizeHex(main) ?? INK;
  const a = normalizeHex(accent);
  const look = designLook(m, a);
  if (look.light) {
    const fill = look.mark;
    const ink = [WHITE, m, INK, BLACK].find((c) => contrastRatio(c, fill) >= MIN_TEXT_CONTRAST) ?? WHITE;
    return { fill, ink };
  }
  return a ? { fill: a, ink: wordsOnAccent(a, m) } : { fill: m, ink: WHITE };
}

// ── light designs: option A, "dark words" (Ryan, 2026-12-22) ─────────────────────────────────────
// A pool may be a light colour (yellow, sky, white…) with a dark second colour. Its words turn dark
// instead of white, so no colour has to be refused. Every surface that draws a design reads its
// colours from `designLook`, so the cards and the header agree. ⚠ A COPY of the website's block in lib/pools/design.ts;
// designMirror.guard.test.ts holds the two to the same answers.
// Plan: drafts/2026-12-22_light_pool_designs_plan.md.

/**
 * Pool admins may save a main colour that won't carry white words. ON since step 5 (2026-12-23). The
 * website's copy decides what can be saved; the Colours screen reads this one (no "Too light", no
 * darker shade while it is on).
 */
export const LIGHT_DESIGNS_OPEN = true;

/** A mark (the picks ring, the tick, the status dot) must stand out at this ratio (WCAG, non-text). */
export const MIN_MARK_CONTRAST = 3;

const BLACK = '#000000';
/** A light design's number strip: white over the colour, so it is lighter than the card, not darker. */
const LIGHT_STRIP = 'rgba(255,255,255,0.50)';
/** The readable amber (warning-700) for "predictions needed" on a light design. */
const DUE_AMBER = '#B45309';

export type WordsFrom = 'white' | 'accent' | 'ink' | 'black';

/**
 * The colour of every word on a design: white if it reads on the main colour, else the pool's second
 * (accent) colour if that reads, else SportPool's ink, else black — which always reads where white
 * doesn't. Every design that exists today gets white.
 */
export function designWords(main: string, accent: string | null | undefined): { colour: string; from: WordsFrom } {
  const m = normalizeHex(main) ?? INK;
  if (contrastRatio(WHITE, m) >= MIN_TEXT_CONTRAST) return { colour: WHITE, from: 'white' };
  const a = normalizeHex(accent);
  if (a && contrastRatio(a, m) >= MIN_TEXT_CONTRAST) return { colour: a, from: 'accent' };
  if (contrastRatio(INK, m) >= MIN_TEXT_CONTRAST) return { colour: INK, from: 'ink' };
  return { colour: BLACK, from: 'black' };
}

/** Every colour a designed surface draws, for one design. */
export type DesignLook = {
  /** Dark words on a light colour: the strip lightens, and the result dots take their light-theme shades. */
  light: boolean;
  /** The words' colour, and which rule gave it (`designWords`). */
  words: string;
  wordsFrom: WordsFrom;
  /** The faintest the words may fade and still read (0 on a design with white words: today's strengths stand). */
  minAlpha: number;
  /** The card's gradient, top left to bottom right. */
  cardStops: [string, string];
  /** The pool header's gradient, left to right, at 0 %, 60 % and 100 %. */
  headerStops: [string, string, string];
  /** The words at the card's strengths: the pool name, the status line, the banner name, captions, muted values. */
  text: string;
  quiet: string;
  soft: string;
  caption: string;
  muted: string;
  /** Behind a chip, and behind an emoji, letter or league mark. */
  chip: string;
  tile: string;
  /** Behind a logo, and the hairline round it on a light design (null when there is none). */
  logoTile: string;
  logoEdge: string | null;
  divider: string;
  emptyDot: string;
  ringTrack: string;
  strip: string;
  /** A round button on the pool header. */
  button: string;
  /** The ring round a member's face on a Home card: the card's colour low on its gradient, where the faces sit. */
  faceRing: string;
  /**
   * The "predictions needed" dot: null on a design with white words (each platform's own bright amber,
   * as today); on a light one the readable amber where it shows at 3 : 1, else the words.
   */
  due: string | null;
  /** The picks ring, the tick and the status dot; and the check drawn inside the tick. */
  mark: string;
  markInk: string;
};

/** `colour` at `alpha`, as CSS: rgba(15,42,68,0.70). */
function rgbaOf(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha.toFixed(2)})`;
}

/** `fg` laid over `bg` at `alpha`, as the solid colour the eye sees. */
function mix(fg: string, alpha: number, bg: string): string {
  const f = parseInt(fg.slice(1), 16);
  const b = parseInt(bg.slice(1), 16);
  const ch = [16, 8, 0].map((sh) => Math.round(((f >> sh) & 255) * alpha + ((b >> sh) & 255) * (1 - alpha)));
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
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
  };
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
  const m = normalizeHex(main) ?? INK;
  const a = normalizeHex(accent);
  const { colour: words, from } = designWords(m, a);
  if (from === 'white') return darkLook(m, a);

  const keep = Math.max(MIN_TEXT_CONTRAST, contrastRatio(words, m) * 0.85);
  let deep = m;
  for (let i = 1; i <= 8; i++) {
    const s = designShade(m, (100 - 2 * i) / 100);
    if (contrastRatio(words, s) < keep) break;
    deep = s;
  }
  // Every part of the card and header the words sit on: the colour, its deepest end, the light strip, the header's middle.
  const lightest = mix(WHITE, 0.5, m);
  const grounds = [m, deep, lightest, mix(deep, 0.5, m)];
  const readsOnAll = (c: string, alpha: number, need: number) => grounds.every((g) => contrastRatio(alpha < 1 ? mix(c, alpha, g) : c, g) >= need);
  let minAlpha = 1;
  for (let i = 25; i < 50; i++) {
    if (readsOnAll(words, i / 50, MIN_TEXT_CONTRAST)) {
      minAlpha = i / 50;
      break;
    }
  }
  const text = (alpha: number) => rgbaOf(words, Math.max(alpha, minAlpha));
  const darkFill = grounds.every((g) => contrastRatio(words, mix(words, 0.1, g)) >= MIN_TEXT_CONTRAST);
  const fill = darkFill ? rgbaOf(words, 0.1) : 'rgba(255,255,255,0.45)';
  const mark = a && readsOnAll(a, 1, MIN_MARK_CONTRAST) ? a : words;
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
  };
}

/**
 * The design's words at another strength (the header's 85 %, "Powered by SportPool" at 55 %…). On a
 * design with white words, exactly that strength; on a light one, never fainter than still reads.
 */
export function designText(look: DesignLook, alpha: number): string {
  return rgbaOf(look.words, look.light ? Math.max(alpha, look.minAlpha) : alpha);
}

/**
 * A light card close to the page behind it (a white design on the light theme) gets a hairline edge,
 * so it doesn't merge into the page. Cards with white words never do: they look as they do today.
 */
/** That hairline: SportPool's ink at 12 %. */
export const DESIGN_EDGE = 'rgba(27,35,64,0.12)';

export function designNeedsEdge(look: DesignLook, page: string): boolean {
  const p = normalizeHex(page);
  return look.light && p !== null && contrastRatio(look.cardStops[0], p) < 1.25;
}

/**
 * The clock and battery over a pool's header (the app only, `pool/[id].tsx`): white over Showdown's
 * band, which is dark in both themes, and over a design's colour; DARK over a light design, whose
 * header is light (step 3); the phone's own choice for a pool with no design.
 */
export function poolStatusBarStyle(isShowdown: boolean, look: DesignLook | null): 'light' | 'dark' | 'auto' {
  if (isShowdown) return 'light';
  if (!look) return 'auto';
  return look.light ? 'dark' : 'light';
}


/** The main colour a design uses when none is saved — the website's DEFAULT_MAIN (SportPool's navy). */
export const DEFAULT_MAIN = INK;

type DesignInput = {
  brandName?: string | null;
  brandColor?: string | null;
  brandAccent?: string | null;
  brandLogoUrl?: string | null;
  brandEmoji?: string | null;
};

/**
 * The one rule (Ryan, 2026-12-20: "not all the fields should need to be filled"): a pool is customized
 * as soon as ANY part of its design is saved. What isn't set falls back in `cardDesign`.
 */
export function hasCustomDesign(pool: DesignInput): boolean {
  return (
    !!pool.brandName?.trim() ||
    !!pool.brandEmoji?.trim() ||
    !!pool.brandLogoUrl?.trim() ||
    normalizeHex(pool.brandColor) !== null ||
    normalizeHex(pool.brandAccent) !== null
  );
}

export type CardDesign = {
  /** The banner name, shown over the pool's name — '' when none is set (the line is left out). */
  name: string;
  /** The main colour, normalised — DEFAULT_MAIN when none is set. */
  color: string;
  /** The ring and status mark: the design's accent, else white. */
  accent: string;
  logoUrl: string | null;
  emoji: string | null;
  /** The gradient's two stops: main colour to half its brightness, or on a light design only as far as
   * its words read (`designLook`). */
  stops: [string, string];
  /** Every colour the card draws: white words as always, or dark words on a light design (`designLook`). */
  look: DesignLook;
};

/** Below this, white is nowhere near reading on a league colour — the website's LEAGUE_KEEPS_WHITE_FROM. */
const LEAGUE_KEEPS_WHITE_FROM = 3;

/**
 * The league colour as a design's main colour (Ryan, 2026-12-20: "Use league colour") — the website's
 * `leagueMain`. A colour white doesn't read on is used as it is with dark words when white is nowhere
 * near reading (the World Cup's gold), else darkened a touch so it keeps white words (La Liga's red).
 * `leagueColor` is the competition's own colour (`leagueColorFor` in lib/design/competition.ts), or null
 * when it has none.
 */
export function leagueMain(leagueColor: string | null | undefined): string | null {
  const c = normalizeHex(leagueColor);
  if (!c) return null;
  if (whiteIsReadableOn(c)) return c;
  if (LIGHT_DESIGNS_OPEN && whiteContrast(c) < LEAGUE_KEEPS_WHITE_FROM) return c;
  return closestReadable(c);
}

/**
 * A card's design, or null for a pool without one. With no main colour saved it takes the league's
 * (`leagueColor`), else navy.
 */
export function cardDesign(pool: DesignInput, leagueColor?: string | null): CardDesign | null {
  if (!hasCustomDesign(pool)) return null;
  const color = normalizeHex(pool.brandColor) ?? leagueMain(leagueColor) ?? DEFAULT_MAIN;
  const look = designLook(color, pool.brandAccent);
  return {
    name: pool.brandName?.trim() ?? '',
    color,
    accent: normalizeHex(pool.brandAccent) ?? '#FFFFFF',
    logoUrl: pool.brandLogoUrl?.trim() || null,
    emoji: pool.brandEmoji?.trim() || null,
    stops: look.cardStops,
    look,
  };
}

/**
 * The gradient's direction for expo-linear-gradient: top left to bottom right, close to the
 * website's `linear-gradient(155deg, …)`.
 */
export const DESIGN_GRADIENT_START = { x: 0.2, y: 0 } as const;
export const DESIGN_GRADIENT_END = { x: 0.8, y: 1 } as const;

/** White at the strengths the full-colour card uses — the website's `text-white/NN`. The same as
 * `designLook(main, accent)` for any design with white words (designLook.test.ts holds them equal). */
export const ON_DESIGN = {
  text: '#FFFFFF',
  quiet: 'rgba(255,255,255,0.78)',
  soft: 'rgba(255,255,255,0.70)',
  caption: 'rgba(255,255,255,0.68)',
  muted: 'rgba(255,255,255,0.60)',
  chip: 'rgba(255,255,255,0.16)',
  tile: 'rgba(255,255,255,0.14)',
  logoTile: 'rgba(255,255,255,0.95)',
  divider: 'rgba(255,255,255,0.12)',
  emptyDot: 'rgba(255,255,255,0.20)',
  ringTrack: 'rgba(255,255,255,0.18)',
  strip: 'rgba(0,0,0,0.28)',
} as const;
