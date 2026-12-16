/**
 * The "this is you" treatment on a leaderboard row — one rule for every board.
 *
 * ⚠⚠ ONE RULE BECAUSE FOUR COPIES DRIFTED. `LeaderboardRow` learned in its own
 * code that the Android hex blended over WHITE looks near-white on a dark
 * screen, and gained a dark-mode branch. The three league boards (Pick'em,
 * Table, Last Man Standing) had copied it before that and kept the light hex
 * only — so on Android in dark mode, your own row was pale lavender with your
 * name in near-white on it, unreadable (found 2026-12-15 on the Pixel
 * emulator). Every board now asks this function, and a guard test fails if a
 * board types the colour itself again.
 *
 * ⚠ ANDROID GETS SOLID COLOURS, iOS GETS ALPHA. Alpha over a view with
 * elevation draws the shadow through the fill as a second ring on Android, so
 * there the tint is pre-blended over the surface it sits on — computed from
 * the theme, not typed, so it follows the theme. Android's are a notch
 * stronger (15% fill, 40% border, 2pt) so the row still reads as distinct;
 * iOS gets the same punch from its softer alpha values.
 *
 * ⚠ NO `react-native` IMPORT — the caller passes `Platform.OS`, so the repo's
 * vitest can check the colours (see theme/colorMath.ts).
 */
import { preBlend, withOpacity } from '../../theme/colorMath';

type RowTheme = {
  colors: { primary: string; surface: string };
  borders: { accent: number };
};

export type CurrentUserRowColours = {
  backgroundColor: string;
  borderWidth: number;
  borderColor: string;
};

export function currentUserRowColours(
  theme: RowTheme,
  isCurrentUser: boolean,
  os: string,
): CurrentUserRowColours {
  const { primary, surface } = theme.colors;
  if (!isCurrentUser) {
    return { backgroundColor: surface, borderWidth: 0, borderColor: 'transparent' };
  }
  if (os === 'android') {
    return {
      backgroundColor: preBlend(primary, surface, 0.15),
      borderWidth: 2,
      borderColor: preBlend(primary, surface, 0.4),
    };
  }
  return {
    backgroundColor: withOpacity(primary, 0.08),
    borderWidth: theme.borders.accent,
    borderColor: withOpacity(primary, 0.25),
  };
}
