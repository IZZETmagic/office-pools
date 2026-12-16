export type ColorMode = 'light' | 'dark';

type ModeValues = { light: string; dark: string };

export const palette = {
  snow: { light: '#F7F8FC', dark: '#121520' },
  surface: { light: '#FFFFFF', dark: '#1C2030' },
  mist: { light: '#EEF1F8', dark: '#232840' },
  silver: { light: '#D4DAE8', dark: '#2E3448' },
  slate: { light: '#7B87A8', dark: '#8B97B8' },
  ink: { light: '#1B2340', dark: '#E8EAF0' },
  midnight: { light: '#0B0F1A', dark: '#0B0F1A' },

  primary: { light: '#3B6EFF', dark: '#5B8AFF' },
  primaryLight: { light: '#F7F9FF', dark: '#1A2440' },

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

  tierExact: { light: '#E2B830', dark: '#E2B830' },
  tierWinnerGd: { light: '#52D660', dark: '#52D660' },
  tierWinner: { light: '#30B7FF', dark: '#30B7FF' },
  tierMiss: { light: '#A1A6A0', dark: '#A1A6A0' },
  hotStreak: { light: '#F4C41B', dark: '#F4C41B' },
  coldStreak: { light: '#8DE2FF', dark: '#8DE2FF' },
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
