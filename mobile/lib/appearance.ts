/**
 * The appearance choice — Automatic, Light or Dark — and its rules.
 *
 * ⭐ DECISION 24 (2026-12-14, Ryan: "A, same choices"): both platforms offer
 * the same three choices, under Settings, with Automatic as the default. Each
 * device remembers its own. The website's labels and order are the same
 * (app/profile/ProfilePage.tsx), so the two read as one setting.
 *
 * ⚠ PURE ON PURPOSE — no `react-native` here, so the repo's vitest can check
 * it. Storing the choice and handing it to the phone live in
 * `appearanceStore.ts`.
 */

export type AppearanceChoice = 'automatic' | 'light' | 'dark';
export type ColorScheme = 'light' | 'dark';

/** The order and wording shown in Settings — the same as the website's. */
export const APPEARANCE_CHOICES: readonly {
  value: AppearanceChoice;
  label: string;
  description: string;
  icon: string;
}[] = [
  { value: 'automatic', label: 'Automatic', description: 'Follows this phone', icon: 'iphone' },
  { value: 'light', label: 'Light', description: 'Always light', icon: 'sun.max' },
  { value: 'dark', label: 'Dark', description: 'Always dark', icon: 'moon' },
];

/** Where the choice is kept on the phone. */
export const APPEARANCE_KEY = 'appearance';

/**
 * A stored value, read back.
 *
 * ⚠ ANYTHING UNEXPECTED MEANS AUTOMATIC — a missing value (never chosen), a
 * value a future build wrote, or garbage. Automatic is exactly what the app did
 * before this setting existed, so the worst a bad read can do is change nothing.
 */
export function parseAppearanceChoice(raw: unknown): AppearanceChoice {
  return raw === 'light' || raw === 'dark' || raw === 'automatic' ? raw : 'automatic';
}

/**
 * What to hand the phone. `null` means "stop overriding, follow the phone".
 */
export function schemeOverride(choice: AppearanceChoice): ColorScheme | null {
  return choice === 'automatic' ? null : choice;
}

/**
 * The scheme the app draws in, given the choice and what the phone reports.
 *
 * ⚠ THE CHOICE WINS WHEN IT IS NOT AUTOMATIC, without waiting for the phone.
 * React Native's override reaches `useColorScheme()` only once the phone
 * reports the change back, a beat later — so reading the choice directly is
 * what makes a switch instant and keeps the first frame at launch right.
 */
export function resolveScheme(
  choice: AppearanceChoice,
  phone: string | null | undefined,
): ColorScheme {
  if (choice !== 'automatic') return choice;
  return phone === 'dark' ? 'dark' : 'light';
}
