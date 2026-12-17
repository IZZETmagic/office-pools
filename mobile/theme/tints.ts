/**
 * The four tint strengths (design system v2 step 3, decision D10): how strongly a colour is laid over
 * a surface with `withOpacity(colour, tints.soft)`. Before this the app used 31 different alphas and
 * the website 32; most sit within a few points of one of these. Screens snap to them in step 6.
 *
 * Mirrored in `lib/design/tokens.ts` and as `--tint-*` in `app/globals.css`
 * (`lib/design/__tests__/foundations.guard.test.ts`). 0.5 and up are not tints (borders, scrims).
 */
export const tints = {
  faint: 0.06,
  soft: 0.12,
  medium: 0.2,
  strong: 0.4,
} as const;

export type TintToken = keyof typeof tints;
