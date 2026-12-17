export const radii = {
  // 4px corners (design system v2 step 3): 149 places on both platforms used 1–5px by hand.
  tiny: 4,
  xs: 6,
  sm: 12,
  md: 18,
  lg: 24,
  xl: 32,
  pill: 999,
} as const;

export type RadiusToken = keyof typeof radii;
