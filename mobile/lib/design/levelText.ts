/**
 * The colour of a level when it is written as WORDS (design system v2 step 2).
 *
 * The level ladder (gold 10+, amber 8–9, blue 6–7, sky 4–5, green below) colours rings, bars and
 * tints, where 3:1 is the bar. As small text the same colours were 1.6–2.3:1 on white, so words
 * take the matching text shade, which passes 4.5 in light and keeps the bright hue in dark. The
 * website's `levelTextColor` in `lib/design/levels.ts` reads the same palette entries.
 */
type LevelTextColors = {
  goldText: string;
  amberText: string;
  primaryText: string;
  skyText: string;
  greenText: string;
};

export function levelTextColor(colors: LevelTextColors, level: number): string {
  if (level >= 10) return colors.goldText;
  if (level >= 8) return colors.amberText;
  if (level >= 6) return colors.primaryText;
  if (level >= 4) return colors.skyText;
  return colors.greenText;
}
