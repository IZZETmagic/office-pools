// What the Customize Design pages hold (Customize Design step 4). Client-safe: no server imports.

import { normalizeHex } from '@/lib/pools/design'

export type CustomizePart = 'look' | 'colours' | 'landing'
export const CUSTOMIZE_PARTS: readonly CustomizePart[] = ['look', 'colours', 'landing']

/** A pool's design as saved — the page's starting point, and what each Save moves forward. */
export type SavedDesign = {
  name: string | null
  emoji: string | null
  logoUrl: string | null
  color: string | null
  accent: string | null
  slug: string | null
  prizes: [string | null, string | null, string | null]
  landingOn: boolean
  showDescription: boolean
}

const s = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

/** A `DESIGN_SELECT` row (lib/pools/designAccess.ts), as the page holds it. */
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
  }
}
