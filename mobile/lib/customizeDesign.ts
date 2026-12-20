// =============================================================
// Customize Design in the app — what the screens hold (build plan step 5)
// =============================================================
// The same model as the website's pages (components/pools/customize/CustomizeDesign.tsx and types.ts):
// the saved design, the draft one screen edits, and what that screen's Save sends to
// PATCH /api/pools/[id]/design — only its own settings. Pure, so it is tested on its own
// (lib/__tests__/customizeDesign.test.ts).
// =============================================================

import { normalizeHex } from './poolDesign';

export type CustomizePart = 'look' | 'colours' | 'landing';
export const PART_TITLE: Record<CustomizePart, string> = { look: 'Logo and name', colours: 'Colours', landing: 'Landing page' };

export type SavedDesign = {
  name: string | null;
  emoji: string | null;
  logoUrl: string | null;
  color: string | null;
  accent: string | null;
  slug: string | null;
  prizes: [string | null, string | null, string | null];
  landingOn: boolean;
  showDescription: boolean;
};

const s = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/** A row as GET/PATCH /api/pools/[id]/design return it. */
export function savedFromRow(row: Record<string, unknown>): SavedDesign {
  return {
    name: s(row.brand_name),
    emoji: s(row.brand_emoji),
    logoUrl: s(row.brand_logo_url),
    color: normalizeHex(s(row.brand_color)),
    accent: normalizeHex(s(row.brand_accent)),
    slug: s(row.brand_slug),
    prizes: [s(row.brand_prize_1st), s(row.brand_prize_2nd), s(row.brand_prize_3rd)],
    landingOn: row.brand_landing_on !== false,
    showDescription: row.brand_show_description === true,
  };
}

export type Draft = {
  name: string;
  emoji: string | null;
  logoUrl: string | null;
  colorText: string;
  accentText: string;
  slug: string;
  prizes: [string, string, string];
  landingOn: boolean;
  showDescription: boolean;
};

export function draftFrom(d: SavedDesign): Draft {
  return {
    name: d.name ?? '',
    emoji: d.emoji,
    logoUrl: d.logoUrl,
    colorText: d.color ?? '',
    accentText: d.accent ?? '',
    slug: d.slug ?? '',
    prizes: [d.prizes[0] ?? '', d.prizes[1] ?? '', d.prizes[2] ?? ''],
    landingOn: d.landingOn,
    showDescription: d.showDescription,
  };
}

/** What one screen's Save sends: only its own settings. */
export function patchFor(part: CustomizePart, d: Draft): Record<string, unknown> {
  if (part === 'look') return { name: d.name.trim() || null, emoji: d.emoji, logoUrl: d.logoUrl };
  if (part === 'colours') return { color: normalizeHex(d.colorText), accent: normalizeHex(d.accentText) };
  return {
    landingOn: d.landingOn,
    slug: d.slug.trim().toLowerCase() || null,
    prizes: d.prizes.map((p) => p.trim() || null),
    showDescription: d.showDescription,
  };
}

/** What a screen has changed, for "You changed … Those changes will be lost." */
export function changes(part: CustomizePart, d: Draft, saved: Draft): string[] {
  const out: string[] = [];
  const diff = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  if (part === 'look') {
    if (diff(d.logoUrl, saved.logoUrl)) out.push('the logo');
    if (diff(d.emoji, saved.emoji)) out.push('the emoji');
    if (diff(d.name.trim(), saved.name.trim())) out.push('the banner name');
  } else if (part === 'colours') {
    if (diff(normalizeHex(d.colorText), normalizeHex(saved.colorText))) out.push('the main colour');
    if (diff(normalizeHex(d.accentText), normalizeHex(saved.accentText))) out.push('the accent');
  } else {
    if (d.landingOn !== saved.landingOn) out.push('the switch');
    if (diff(d.slug.trim(), saved.slug.trim())) out.push('the web address');
    if (diff(d.prizes.map((p) => p.trim()), saved.prizes.map((p) => p.trim()))) out.push('the prizes');
    if (d.showDescription !== saved.showDescription) out.push('the description setting');
  }
  return out;
}

/** "a", "a and b", "a, b and c". */
export function listed(xs: string[]): string {
  return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** The reset confirm's words (the website's, word for word). */
export function resetText(poolName: string, memberCount: number, saved: SavedDesign): string {
  return (
    `${poolName} loses its logo, colours and banner name${memberCount > 1 ? `, for all ${memberCount} members` : ''}.` +
    (saved.slug && saved.landingOn
      ? ` Your landing page turns off, but sportpool.io/play/${saved.slug} stays yours, so its links work again if you turn it back on.`
      : '')
  );
}
