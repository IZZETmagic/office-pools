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
const MIN_TEXT_CONTRAST = 4.5;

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

/** The one rule: a banner name and a usable main colour. A logo or emoji is optional. */
export function hasCustomDesign(pool: { brandName?: string | null; brandColor?: string | null }): boolean {
  return !!pool.brandName?.trim() && normalizeHex(pool.brandColor) !== null;
}

export type CardDesign = {
  /** The banner name, shown over the pool's name. */
  name: string;
  /** The main colour, normalised. */
  color: string;
  /** The ring and status mark: the design's accent, else white. */
  accent: string;
  logoUrl: string | null;
  emoji: string | null;
  /** The gradient's two stops, main colour to half its brightness. */
  stops: [string, string];
};

/** A card's design, or null for a pool without one (it keeps the competition rail). */
export function cardDesign(pool: {
  brandName?: string | null;
  brandColor?: string | null;
  brandAccent?: string | null;
  brandLogoUrl?: string | null;
  brandEmoji?: string | null;
}): CardDesign | null {
  if (!hasCustomDesign(pool)) return null;
  const color = normalizeHex(pool.brandColor) as string;
  return {
    name: (pool.brandName as string).trim(),
    color,
    accent: normalizeHex(pool.brandAccent) ?? '#FFFFFF',
    logoUrl: pool.brandLogoUrl || null,
    emoji: pool.brandEmoji || null,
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
