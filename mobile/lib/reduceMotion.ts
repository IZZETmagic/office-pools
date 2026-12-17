/**
 * Reduce Motion (accessibility A5, 2026-12-16): with the phone's Reduce Motion on, nothing travels,
 * scales, shakes, flashes or loops. A fade may stay.
 *
 * Reanimated (`withTiming`, `withSpring`) and the gorhom sheets already follow the setting on their
 * own: they jump to the end value. React Native's older `Animated` and `LayoutAnimation` do not, so
 * every use of them reads this file:
 * - `travel(ms)` for a duration that MOVES something (a sheet sliding up, a menu growing): 0 with
 *   Reduce Motion on, so it is simply there. Fades keep their own duration.
 * - `isReduceMotion()` to skip a loop or a press bounce.
 * - `layoutAnimate(preset)` in place of `LayoutAnimation.configureNext`.
 * - `useReduceMotion()` where a component's render depends on it.
 *
 * The value is read once at start and kept current by the OS's change event, so it follows the
 * setting if it changes while the app is open.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, LayoutAnimation, type LayoutAnimationConfig } from 'react-native';

let reduced = false;
const listeners = new Set<(value: boolean) => void>();

void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
  reduced = value;
  listeners.forEach((l) => l(value));
});
AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
  reduced = value;
  listeners.forEach((l) => l(value));
});

export function isReduceMotion(): boolean {
  return reduced;
}

/** A duration for movement: 0 with Reduce Motion on. */
export function travel(ms: number): number {
  return reduced ? 0 : ms;
}

/** `LayoutAnimation.configureNext`, skipped with Reduce Motion on (the layout just changes). */
export function layoutAnimate(config: LayoutAnimationConfig): void {
  if (!reduced) LayoutAnimation.configureNext(config);
}

export function useReduceMotion(): boolean {
  const [value, setValue] = useState(reduced);
  useEffect(() => {
    listeners.add(setValue);
    setValue(reduced);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}
