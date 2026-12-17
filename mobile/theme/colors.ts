export type ColorMode = 'light' | 'dark';

type ModeValues = { light: string; dark: string };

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
  // Amber as TEXT (design review Decision 22, 2026-12-14). `amber` is a fill: as small text on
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
} satisfies Record<string, ModeValues>;

export type ColorToken = keyof typeof palette;

export function resolveColors(mode: ColorMode): Record<ColorToken, string> {
  const out = {} as Record<ColorToken, string>;
  (Object.keys(palette) as ColorToken[]).forEach((k) => {
    out[k] = palette[k][mode];
  });
  return out;
}
