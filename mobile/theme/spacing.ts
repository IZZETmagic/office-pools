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
} as const;

export type SpacingToken = keyof typeof spacing;
