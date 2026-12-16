/**
 * Colour arithmetic with no React Native in it.
 *
 * ⚠ KEPT FREE OF `react-native` ON PURPOSE. The repo's vitest config runs the
 * app's tests from the root and cannot resolve `react-native` (see the note in
 * vitest.config.ts), so anything a test has to check — a pre-blended colour,
 * say — has to live in a file like this one, not beside `useTheme`.
 */

/** `#RRGGBB` plus an alpha byte, as `#RRGGBBAA`. */
export function withOpacity(hex: string, opacity: number): string {
  const clamped = Math.max(0, Math.min(1, opacity));
  const alpha = Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${alpha}`;
}

function channels(hex: string): [number, number, number] {
  const h = hex.replace('#', '').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/**
 * `fg` laid over `bg` at `alpha`, as the solid `#RRGGBB` it would look like.
 *
 * ⚠ FOR ANDROID, WHERE ALPHA OVER ELEVATION DRAWS A RING. A translucent fill on
 * a view with a shadow composites the shadow through it, which reads as a
 * second border. The cure is a solid colour that looks like the translucent
 * one — and computing it from the theme, rather than typing the hex, is what
 * keeps it right when the theme changes. (The hand-typed one went stale twice:
 * it was blended over white only, and from a blue the theme no longer uses.)
 */
export function preBlend(fg: string, bg: string, alpha: number): string {
  const f = channels(fg);
  const b = channels(bg);
  const out = f.map((c, i) => Math.round(b[i] + (c - b[i]) * alpha));
  return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
