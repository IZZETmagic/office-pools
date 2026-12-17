/**
 * Motion (design system v2 step 3): three speeds and two curves, the same on both platforms.
 * Before this neither platform had any; the app used 15 durations and the website 20.
 *
 * - fast 150 ms: state and colour changes, exits.
 * - base 220 ms: fades and backdrops.
 * - slow 300 ms: a sheet or pop-up opening, a list fading up. (The website's pop-ups take 500 ms
 *   today; they move to `slow` in step 6, decision D12.)
 * Showdown's ceremony and count-ups run longer on purpose and are allowed to.
 *
 * `enter` is ease-out (fast then settling), `exit` is ease-in. They are the curves `Easing.out(cubic)`
 * and `Easing.in(cubic)` already used across the app, written as cubic-beziers so the website can use
 * the same numbers. Mirrored in `lib/design/tokens.ts` and as `--motion-*` in `app/globals.css`.
 *
 * With Reduce Motion on, nothing travels, scales, shakes, flashes or loops: see `useReduceMotion`.
 */
export const durations = {
  fast: 150,
  base: 220,
  slow: 300,
} as const;

export const easings = {
  enter: [0.33, 1, 0.68, 1],
  exit: [0.32, 0, 0.67, 0],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export type DurationToken = keyof typeof durations;
