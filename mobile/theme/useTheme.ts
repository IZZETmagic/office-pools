import { useAppColorScheme } from '@/lib/appearanceStore';

import { resolveColors, type ColorMode, type ColorToken } from './colors';
import { borders } from './borders';
import { radii } from './radii';
import { shadows } from './shadows';
import { spacing } from './spacing';
import { typography } from './typography';

export type Theme = {
  mode: ColorMode;
  colors: Record<ColorToken, string>;
  spacing: typeof spacing;
  radii: typeof radii;
  shadows: typeof shadows;
  borders: typeof borders;
  typography: typeof typography;
};

export function useTheme(): Theme {
  // ⚠ The APP's scheme, not the phone's: the member's Automatic / Light / Dark
  // choice (Decision 24) decides, and the phone only when it's Automatic.
  // See lib/appearanceStore.ts.
  const mode: ColorMode = useAppColorScheme();
  return {
    mode,
    colors: resolveColors(mode),
    spacing,
    radii,
    shadows,
    borders,
    typography,
  };
}

// Lives in colorMath.ts so tests can reach it without react-native.
export { withOpacity } from './colorMath';
