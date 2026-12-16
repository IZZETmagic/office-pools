// A colour, made visible ON a given surface: the website's copy of the app's `clubOnSurface`
// (mobile/lib/design/clubColors.ts). Same arithmetic, same answers; a mirror rather than an
// import because `mobile/**` is not in the deployed bundle. `__tests__/colourOnSurface.guard.test.ts`
// compares the two across every competition colour and both card surfaces.
//
// ⚠ IT LIFTS THE LIGHTNESS AND KEEPS THE HUE. The Premier League lifted on the dark card is still a
// purple. A colour with no hue to keep (near-black, near-grey) goes to the surface's own foreground.
// A colour that already clears `minRatio` comes back untouched.

const INK = '#1B2340'
const INK_DARK = '#E8EAF0'

function luminance(hex: string): number {
  const x = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255)
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export function colourOnSurface(colour: string, surface: string, minRatio = 4.5): string {
  if (contrastRatio(colour, surface) >= minRatio) return colour

  const lighten = luminance(surface) < 0.5
  const [h, sat, l] = toHsl(colour)

  if (sat < 0.15) return lighten ? INK_DARK : INK

  for (let i = 1; i <= 50; i++) {
    const next = lighten ? Math.min(1, l + i * 0.02) : Math.max(0, l - i * 0.02)
    const candidate = fromHsl(h, sat, next)
    if (contrastRatio(candidate, surface) >= minRatio) return candidate
    if (next === 1 || next === 0) break
  }

  return lighten ? INK_DARK : INK
}

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [(h * 60 + 360) % 360, s, l]
}

function fromHsl(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const seg = Math.floor(h / 60) % 6
  const rgb = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][seg]
  return (
    '#' +
    rgb
      .map((v) =>
        Math.round((v + m) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
      .toUpperCase()
  )
}
