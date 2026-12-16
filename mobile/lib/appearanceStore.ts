/**
 * Where the appearance choice lives on the phone, and the ONE place that hands
 * it to the phone.
 *
 * ## One switch for the whole app
 *
 * React Native 0.81's `Appearance.setColorScheme` overrides the phone's light /
 * dark setting for this app alone. Everything that asks the phone follows it —
 * and so do the phone's own parts drawn inside the app: the status bar, the
 * keyboard, alerts, date pickers. `null` hands control back to the phone.
 *
 * ⚠⚠ ONLY THIS FILE CALLS IT. A second caller would be a second switch, and
 * the two would fight. `lib/__tests__/appearance.test.ts` fails if another
 * file calls `Appearance.setColorScheme`.
 *
 * ## Why the app's own theme reads the choice too
 *
 * The override reaches `useColorScheme()` only when the phone reports the
 * change back — a beat later, and after the first frame at launch. So
 * `useAppColorScheme()` reads the CHOICE directly and only asks the phone when
 * the choice is Automatic (see `resolveScheme`). The theme, the navigation
 * theme and the splash all read that, so a switch is instant and the app never
 * opens in the wrong mode and flips.
 *
 * ## Why MMKV, in its own box
 *
 * - It reads SYNCHRONOUSLY, so the saved choice is known before the first
 *   screen draws (an async store would draw once in the phone's mode first).
 * - Its OWN instance, not the cold-start cache's: sign-out empties that cache
 *   (`sessionReset.ts`), and the theme is this phone's choice, not the
 *   account's. It must survive a sign-out.
 * - ⚠ MMKV is a native module and a binary without it must still launch, so
 *   the require is inline and guarded, exactly as in `cache/persistentCache.ts`.
 *   Without it the choice is Automatic and can't be saved — which is exactly
 *   the app's behaviour before this setting existed.
 */
import { useSyncExternalStore } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import {
  APPEARANCE_KEY,
  parseAppearanceChoice,
  resolveScheme,
  schemeOverride,
  type AppearanceChoice,
  type ColorScheme,
} from './appearance';

type KVStore = {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
};

let store: KVStore | null = null;
let storeResolved = false;

function getStore(): KVStore | null {
  if (storeResolved) return store;
  storeResolved = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { MMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    store = new MMKV({ id: 'sportpool-device-prefs' });
  } catch (err) {
    store = null;
    console.warn('[appearance] MMKV unavailable — the choice stays Automatic and is not saved.', err);
  }
  return store;
}

let current: AppearanceChoice | null = null;
const listeners = new Set<() => void>();

/** The saved choice, read once from the phone and then held in memory. */
export function getAppearanceChoice(): AppearanceChoice {
  if (current !== null) return current;
  let raw: string | undefined;
  try {
    raw = getStore()?.getString(APPEARANCE_KEY);
  } catch {
    raw = undefined;
  }
  current = parseAppearanceChoice(raw);
  return current;
}

function applyToPhone(choice: AppearanceChoice): void {
  try {
    Appearance.setColorScheme(schemeOverride(choice));
  } catch (err) {
    console.warn('[appearance] could not apply the choice to the phone', err);
  }
}

/**
 * Apply the saved choice at launch. Called once, at module load in the root
 * layout, before anything draws.
 *
 * ⚠ AUTOMATIC DOES NOTHING HERE, on purpose: a phone that never chose behaves
 * exactly as it did before this setting existed — no override is ever set.
 */
export function applySavedAppearance(): void {
  const choice = getAppearanceChoice();
  if (choice !== 'automatic') applyToPhone(choice);
}

/** Save a new choice, hand it to the phone, and redraw everything that reads it. */
export function setAppearanceChoice(choice: AppearanceChoice): void {
  current = choice;
  try {
    getStore()?.set(APPEARANCE_KEY, choice);
  } catch (err) {
    console.warn('[appearance] could not save the choice', err);
  }
  applyToPhone(choice);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current choice, kept live across every screen that shows it. */
export function useAppearanceChoice(): AppearanceChoice {
  return useSyncExternalStore(subscribe, getAppearanceChoice, getAppearanceChoice);
}

/**
 * The scheme the app draws in. Use this, never `useColorScheme()` directly —
 * see the header for why.
 */
export function useAppColorScheme(): ColorScheme {
  const choice = useAppearanceChoice();
  const phone = useColorScheme();
  return resolveScheme(choice, phone);
}
