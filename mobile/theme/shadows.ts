import type { ViewStyle } from 'react-native';

export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardElevated: {
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  none: {
    shadowColor: 'transparent',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
} as const satisfies Record<string, ViewStyle>;

export type ShadowToken = keyof typeof shadows;

/**
 * A coloured glow (design system v2 step 3): the one rule for the 9 hand-written coloured shadows.
 * `lift` sits under a button or FAB (a soft shadow 6pt down); `halo` surrounds a card evenly (the
 * live match and next-kickoff cards). Screens move onto it in step 6.
 */
export function glow(color: string, kind: 'lift' | 'halo' = 'lift'): ViewStyle {
  return kind === 'lift'
    ? { shadowColor: color, shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 }
    : { shadowColor: color, shadowOpacity: 0.5, shadowRadius: 40, shadowOffset: { width: 0, height: 0 }, elevation: 0 };
}
