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
 * Landing pages are closed to pool admins until build plan steps 7–9 ship together — the website's
 * LANDING_PAGES_OPEN. The route decides for real (`landingAllowed`); this only words the Settings card.
 */
export const LANDING_PAGES_OPEN = false;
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
  { hex: '#0F2A44', name: 'Navy' },
  { hex: '#7A1020', name: 'Claret' },
  { hex: '#0B5D3B', name: 'Green' },
  { hex: '#3D195B', name: 'Purple' },
  { hex: '#0067B1', name: 'Blue' },
  { hex: '#C2410C', name: 'Orange' },
  { hex: '#111827', name: 'Black' },
  { hex: '#0E7490', name: 'Teal' },
] as const;

/** The accents offered — the website's ACCENT_SWATCHES. */
export const ACCENT_SWATCHES = [
  { hex: '#E3A12B', name: 'Gold' },
  { hex: '#FFFFFF', name: 'White' },
  { hex: '#34D972', name: 'Lime' },
  { hex: '#F87171', name: 'Coral' },
  { hex: '#7FA4FF', name: 'Sky' },
  { hex: '#F472B6', name: 'Pink' },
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
 * in whatever reads on it. With no accent chosen, the main colour and white.
 */
export function selectedTabColours(main: string, accent: string | null): { fill: string; ink: string } {
  const m = normalizeHex(main) ?? INK;
  const a = normalizeHex(accent);
  return a ? { fill: a, ink: wordsOnAccent(a, m) } : { fill: m, ink: WHITE };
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
  /** The gradient's two stops, main colour to half its brightness. */
  stops: [string, string];
};

/**
 * The league colour as a design's main colour (Ryan, 2026-12-20: "Use league colour"), made readable for
 * white words if it isn't — the website's `leagueMain`. `leagueColor` is the competition's own colour
 * (`leagueColorFor` in lib/design/competition.ts), or null when it has none.
 */
export function leagueMain(leagueColor: string | null | undefined): string | null {
  const c = normalizeHex(leagueColor);
  if (!c) return null;
  return whiteIsReadableOn(c) ? c : closestReadable(c);
}

/**
 * A card's design, or null for a pool without one. With no main colour saved it takes the league's
 * (`leagueColor`), else navy.
 */
export function cardDesign(pool: DesignInput, leagueColor?: string | null): CardDesign | null {
  if (!hasCustomDesign(pool)) return null;
  const color = normalizeHex(pool.brandColor) ?? leagueMain(leagueColor) ?? DEFAULT_MAIN;
  return {
    name: pool.brandName?.trim() ?? '',
    color,
    accent: normalizeHex(pool.brandAccent) ?? '#FFFFFF',
    logoUrl: pool.brandLogoUrl?.trim() || null,
    emoji: pool.brandEmoji?.trim() || null,
    stops: [color, designShade(color)],
  };
}

/**
 * The gradient's direction for expo-linear-gradient: top left to bottom right, close to the
 * website's `linear-gradient(155deg, …)`.
 */
export const DESIGN_GRADIENT_START = { x: 0.2, y: 0 } as const;
export const DESIGN_GRADIENT_END = { x: 0.8, y: 1 } as const;

/** White at the strengths the full-colour card uses — the website's `text-white/NN`. */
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
