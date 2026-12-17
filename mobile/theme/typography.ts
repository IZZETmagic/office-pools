import type { TextStyle } from 'react-native';

export const fontFamilies = {
  black: 'Nunito_900Black',
  bold: 'Nunito_700Bold',
  semibold: 'Nunito_600SemiBold',
  medium: 'Nunito_500Medium',
  regular: 'Nunito_400Regular',
  // ── Numbers ────────────────────────────────────────────────────────────
  // Every rank, score, point and count in the app is set in Geist Mono, the
  // face the website's `t-num` uses (programme Decision 23). One family on
  // both platforms, loaded in `app/_layout.tsx`.
  //
  // ⚠ NEVER hand-pick a number face in a component. Until 2026-12 the app had
  // 53 hand-written `iOS ? 'Menlo-Bold' : 'monospace'` choices, and on Android
  // 50 of them fell back to the system monospace, which has no bold — so the
  // numbers were a weight lighter on Android only. A guard test
  // (`lib/__tests__/numberFont.guard.test.ts`) fails on Menlo, monospace or a
  // second mono family anywhere outside this folder.
  //
  // ⚠ AND NO `fontWeight` BESIDE IT: the face IS the weight. Android answers a
  // weight 200+ above the face with a synthetic bold (the same guard checks).
  num: 'GeistMono_700Bold',
  numRegular: 'GeistMono_400Regular',
} as const;

export const typography = {
  pageTitle: {
    fontFamily: fontFamilies.black,
    fontSize: 32,
    lineHeight: 38,
  },
  sectionHeader: {
    fontFamily: fontFamilies.black,
    fontSize: 20,
    lineHeight: 24,
  },
  cardTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    lineHeight: 20,
  },
  body: {
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  caption: {
    fontFamily: fontFamilies.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  detail: {
    fontFamily: fontFamilies.medium,
    fontSize: 10,
    lineHeight: 13,
  },
  // The number style. Components mostly set their own size and take only
  // `fontFamilies.num`; this is the default for a bare number.
  num: {
    fontFamily: fontFamilies.num,
    fontSize: 14,
    lineHeight: 18,
  },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

/**
 * The type scale (design system v2 step 3, decision D6): every size body text may take, on both
 * platforms. The website declares the same sizes as `text-10` … `text-24` in `app/globals.css`, and
 * `lib/design/__tests__/typeScale.guard.test.ts` holds the two to each other.
 *
 * Measured 2026-12-16, these nine cover 98% of the app's sizes and 99% of the website's within 1px.
 * The variants above sit on it (10, 11, 14, 16, 20). Sizes of 28 and up are DISPLAY — page titles,
 * hero numbers, Showdown — and live in `displaySizes`, not here.
 *
 * Nothing on screen moved when this was written: screens move onto the scale one at a time in step 6
 * (15px goes by its job — row titles to 16, body to 14 — decision D7), and a ratchet test stops new
 * off-scale sizes in the meantime.
 */
export const textScale = [10, 11, 12, 13, 14, 16, 18, 20, 24] as const;
export type TextSize = (typeof textScale)[number];

/** Display sizes: page titles (32 on both platforms, decision D8), hero numbers, Showdown. */
export const displaySizes = [28, 32] as const;

