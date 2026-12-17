/**
 * SportPool design tokens — TypeScript mirror of the React Native palette.
 *
 * These values MIRROR `mobile/theme/` (colors.ts, radii.ts, spacing.ts). They are
 * deliberately duplicated rather than imported: `mobile/**` is listed in `.vercelignore`,
 * so the directory does not exist in the deployed bundle and any production import from
 * web code would fail the Vercel build — silently passing in dev, which is the trap.
 * `lib/design/__tests__/tokens.test.ts` imports the mobile palette and asserts every value
 * below still matches — test files never ship, so the guard is free. This is the same
 * pattern as `lib/email/brand.ts`.
 *
 * `app/globals.css` is the source of truth for anything expressible as a CSS class; the
 * drift test also asserts that these values appear there. Reach for this file only where
 * a plain utility class can't go — inline `style` props, `recharts` series colours,
 * gradient maths, canvas/SVG fills.
 */

export type ColorMode = 'light' | 'dark'

type ModeValues = { light: string; dark: string }

/**
 * Full mirror of `palette` in mobile/theme/colors.ts, including the entries the email
 * mirror skipped (`silver` and the whole tier/streak family).
 */
export const palette = {
  snow: { light: '#F7F8FC', dark: '#121520' },
  surface: { light: '#FFFFFF', dark: '#1C2030' },
  mist: { light: '#EEF1F8', dark: '#232840' },
  silver: { light: '#D4DAE8', dark: '#2E3448' },
  // Secondary text (design system v2 step 2, D3). Light was #7B87A8, 3.58:1 on white and 3.16 on
  // tiles — under the 4.5 text bar in ~1,600 places. #5F6A8A is 5.36 on white, 4.74 on tiles.
  // Dark already passed (5.56 / 4.98) and is unchanged.
  slate: { light: '#5F6A8A', dark: '#8B97B8' },
  ink: { light: '#1B2340', dark: '#E8EAF0' },
  midnight: { light: '#0B0F1A', dark: '#0B0F1A' },

  primary: { light: '#3B6EFF', dark: '#5B8AFF' },
  primaryLight: { light: '#F7F9FF', dark: '#1A2440' },
  // Blue as WORDS (design system v2 step 2, D4): links, chips, selected labels. `primary` as
  // text is 4.32:1 on white in light and 4.22 on its own chip tint in dark. Light takes the
  // button blue (6.06 on white, 5.21 on its chip); dark takes primary-700 (5.60 on its chip,
  // 5.01 on a chip over a tile). The bright brand blue stays for rings, tints, outlines, big
  // titles and the wordmark, where 3:1 is the bar.
  primaryText: { light: '#2B57D9', dark: '#7FA4FF' },

  accent: { light: '#F5C518', dark: '#F5C518' },
  accentLight: { light: '#FFF8E1', dark: '#2A2210' },

  green: { light: '#22C55E', dark: '#34D972' },
  greenLight: { light: '#ECFDF5', dark: '#0F2A1A' },
  red: { light: '#EF4444', dark: '#F87171' },
  redLight: { light: '#FEF2F2', dark: '#2A1010' },
  amber: { light: '#F59E0B', dark: '#FBBF24' },
  amberLight: { light: '#FFFBEB', dark: '#2A2210' },
  // Mirror of mobile/theme/colors.ts. Amber as TEXT (design review Decision 22, 2026-12-14). `amber` is a fill: as small text on
  // white it measures 2.15:1. This is the website's warning-700 in light (#B45309, 5.0:1) and the
  // same amber in dark. Used by the Pools-tab card's "Predictions needed" — the website's card says
  // it in the same colours.
  amberText: { light: '#B45309', dark: '#FBBF24' },

  // ── Fills that carry text (colour fixes, 2026-12-16) ──────────────────────
  // White on the brand colours fails the 4.5:1 text bar: on `primary` 4.32 light / 3.22 dark, on
  // `red` 3.76 / 2.77, on `green` 2.28. A button, badge or selected pill with white text paints its
  // FILL from these instead: one deeper shade in both themes, so the same button looks the same in
  // each (Ryan chose option A). The bright brand colours stay for everything that is not a fill
  // under text: links, tints, rings, outlines. White on primaryFill 6.06, dangerFill 5.16,
  // successFill 6.16. `lib/design/__tests__/onFill.guard.test.ts` fails if white text goes back
  // on a raw primary/red/green fill.
  primaryFill: { light: '#2B57D9', dark: '#2B57D9' },
  onPrimary: { light: '#FFFFFF', dark: '#FFFFFF' },
  dangerFill: { light: '#CE2F2F', dark: '#CE2F2F' },
  onDanger: { light: '#FFFFFF', dark: '#FFFFFF' },
  successFill: { light: '#157038', dark: '#157038' },
  onSuccess: { light: '#FFFFFF', dark: '#FFFFFF' },
  // Text on the gold and amber fills. White on gold is 1.63:1; midnight is 11.7.
  onAccent: { light: '#0B0F1A', dark: '#0B0F1A' },
  // Green as TEXT, as amberText is amber as text. `green` on its own 14% tint measures 2.0:1 in
  // light; this is 5.5. Dark keeps the bright green, which already passes (6.6).
  greenText: { light: '#157038', dark: '#34D972' },
  // Gold and sky as WORDS (v2 step 2): the level ladder's top and 4–5 colours, written as text.
  // As fills they were 1.6 and 2.1:1 on white; these pass 4.5 (light) and keep the bright hue in dark.
  goldText: { light: '#6F5608', dark: '#F5C518' },
  skyText: { light: '#00729E', dark: '#57D0FF' },
  // Red as WORDS (v2 step 2b): errors, losses, "Taken". `red` is 3.76:1 on white and 3.33 on tiles;
  // this passes 4.5 on tiles and on the pale red tint error boxes use. Dark keeps today's red.
  redText: { light: '#D01212', dark: '#F87171' },

  // Prediction tiers and streaks (design system v2 step 2, D5). They were the same in both modes,
  // and in light far too pale to see on white: 1.4–2.3:1 for a dot that carries meaning (3:1 is
  // the bar). Light now takes a darker shade of the same hue that passes 3:1 on tiles (so on white
  // too); dark keeps the bright ones (6.5–11). Words in a tier colour use the *Text shades,
  // which pass 4.5 on their own 12% tint. `tierNone` is the "no pick" dot, which was `silver`.
  tierExact: { light: '#A98718', dark: '#E2B830' },
  tierWinnerGd: { light: '#259D32', dark: '#52D660' },
  tierWinner: { light: '#0090DD', dark: '#30B7FF' },
  tierNone: { light: '#778AB6', dark: '#67749E' },
  tierExactText: { light: '#856A13', dark: '#E2B830' },
  tierWinnerGdText: { light: '#1D7C27', dark: '#52D660' },
  tierWinnerText: { light: '#006FAA', dark: '#30B7FF' },
  tierMiss: { light: '#A1A6A0', dark: '#A1A6A0' },
  hotStreak: { light: '#A17F08', dark: '#F4C41B' },
  coldStreak: { light: '#008FC0', dark: '#8DE2FF' },
  // Showdown's won / tied dots (v2 step 2): as pale in light as the tiers were (2.3 / 2.2:1);
  // lost is `red` (3.8), a bye is `tierNone`.
  duelWon: { light: '#1A9A49', dark: '#22C55E' },
  duelTied: { light: '#BB7808', dark: '#F59E0B' },
  bronze: { light: '#CD7F32', dark: '#CD7F32' },
} satisfies Record<string, ModeValues>

export type ColorToken = keyof typeof palette

export function resolveColors(mode: ColorMode): Record<ColorToken, string> {
  const out = {} as Record<ColorToken, string>
  ;(Object.keys(palette) as ColorToken[]).forEach((k) => {
    out[k] = palette[k][mode]
  })
  return out
}

/** mobile/theme/radii.ts */
export const radii = {
  // 4px corners (design system v2 step 3): 149 places on both platforms used 1–5px by hand.
  tiny: 4,
  xs: 6,
  sm: 12,
  md: 18,
  lg: 24,
  xl: 32,
  pill: 999,
} as const

/** mobile/theme/spacing.ts */
export const spacing = {
  xxs: 2,
  xs: 4,
  // 6 and 10 joined the scale in design system v2 step 3 (decision D9): they were used 766
  // times across both platforms, on no scale. Naming them changed nothing on screen.
  xsPlus: 6,
  sm: 8,
  smPlus: 10,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  hero: 64,
  heroLg: 96,
} as const

/** mobile/theme/tints.ts — the four tint strengths (design system v2 step 3). */
export const tints = {
  faint: 0.06,
  soft: 0.12,
  medium: 0.2,
  strong: 0.4,
} as const

/** mobile/theme/motion.ts — three speeds and two curves (design system v2 step 3). */
export const durations = {
  fast: 150,
  base: 220,
  slow: 300,
} as const

export const easings = {
  enter: [0.33, 1, 0.68, 1],
  exit: [0.32, 0, 0.67, 0],
} as const

/**
 * The app tints surfaces by compositing a token over the background at low alpha
 * (`withOpacity` in mobile/theme/useTheme.ts) rather than keeping a tint scale. This is
 * the direct equivalent for inline styles; in CSS classes prefer
 * `color-mix(in srgb, var(--primary-600) 12%, transparent)`.
 */
export function withOpacity(hex: string, opacity: number): string {
  const clamped = Math.max(0, Math.min(1, opacity))
  const alpha = Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0')
  return `${hex}${alpha}`
}

/**
 * Left-edge accent stripe on pool cards, keyed to pool mode.
 * From mobile/components/pools/PoolListItem.tsx.
 */
export const poolModeGradient = {
  full_tournament: ['#667EEA', '#3B6EFF'],
  progressive: ['#34D399', '#059669'],
  bracket_picker: ['#FBBF24', '#D97706'],
} as const

/**
 * How much lighter the TOP of a pool card's stripe sits than its brand colour.
 *
 * The stripe is one competition colour drawn as two stops, matching the shape
 * every other stripe in the app already has (see `poolModeGradient`, three pairs
 * that are each one hue at two lightnesses). In OKLab units, so the step looks
 * the same on Ligue 1's near-black navy as on the World Cup's gold.
 */
export const STRIPE_TOP_LIFT = 0.14

/**
 * One colour per game mode — all seven — for the pill on a pool card.
 *
 * ⚠ THE PILL IS NOW THE ONLY PLACE THE MODE IS COLOURED. The card's stripe
 * became the competition's brand colour (Ryan, 2026-08-29), so a member telling
 * a Showdown pool from a Last Man Standing one at a glance depends entirely on
 * this. Before it, all four league modes shared one gold pill.
 *
 * ## Why these seven and not others
 *
 * The three bracket colours are FIXED: they mirror `poolModeColor` below, which
 * mirrors mobile/theme, and moving them would drift the two apps apart. That
 * leaves the four league modes to fit around three fixed points at 265°, 163°
 * and 58° — an uneven ring whose largest empty arc is 153°. Four colours in
 * that arc is ~30° each, so the set below reaches a minimum pairwise separation
 * of 28° (full_tournament / table). Seven evenly spaced would be 51°; 28° is
 * near the achievable maximum, not a shrug.
 *
 * Measured, not eyeballed — `lib/design/__tests__/modeIdentity.test.ts` pins the
 * separation so a future eighth mode cannot be dropped in on top of an existing
 * one.
 *
 * The pill's text and tint are DERIVED from these at render (see getModeChip in
 * poolMode.ts) rather than authored per theme, which is why one value each is
 * enough and why a new mode needs exactly one line here.
 */
export const modeIdentityColor = {
  full_tournament:   '#3B6EFF',  // hue 265 — the brand blue, unchanged
  progressive:       '#059669',  // hue 163 — unchanged
  bracket_picker:    '#D97706',  // hue  58 — unchanged
  pickem:            '#0891B2',  // hue 222 — teal, the everyday league mode
  table:             '#7C3AED',  // hue 293 — violet, an ordered list
  showdown:          '#C026D3',  // hue 323 — magenta, a clash
  last_man_standing: '#E11D48',  // hue  18 — crimson, elimination
} as const

export type ModeIdentityKey = keyof typeof modeIdentityColor

/** Flat mode colours used for pills and tab accents (PoolDetailHeader.tsx). */
export const poolModeColor = {
  full_tournament: '#3B6EFF',
  progressive: '#059669',
  bracket_picker: '#D97706',
} as const

export type PoolMode = keyof typeof poolModeGradient
