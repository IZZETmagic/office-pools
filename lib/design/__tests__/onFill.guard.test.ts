import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { palette } from '../tokens'

// Text on a coloured fill (colour fixes, 2026-12-16; Ryan chose option A).
//
// White text on the brand colours fails the 4.5:1 text bar: on blue 4.32 light / 3.22 dark, on red
// 3.76 / 2.77, on green 2.28, on gold 1.63. So a fill that carries text paints from a FILL shade and
// its text from an ON shade:
//
//   app      backgroundColor: theme.colors.primaryFill   color: theme.colors.onPrimary
//   website  bg-primary-fill hover:bg-primary-fill-pressed text-on-primary
//
// (dangerFill/onDanger, successFill/onSuccess; gold and amber fills take onAccent, dark text.)
//
// ⚠ THESE ARE HEURISTICS, AND SAY SO. The website check reads one class string at a time, so a
// `text-white` in the base classes with the fill in a ternary branch slips past it; the app check
// looks for white text within a few lines of a raw fill. Both catch the shapes that were actually
// in the code on 2026-12-16 — every one of which was fixed — and the common way of writing a new
// one. A failure names the file and line.

const ROOT = new URL('../../../', import.meta.url).pathname

const SKIP = new Set(['__tests__', 'node_modules', 'dev-harness'])

/**
 * Every .tsx (and .ts, where `withTs`) under the given folders, relative to the repo root; tests and
 * dev harnesses left out. `.ts` counts on the website because class strings live in `lib/` too: the
 * level ladder in `lib/design/levels.ts` kept white on gold after the first version of this test,
 * which read only `app/` and `components/` .tsx files.
 */
function files(dirs: string[], withTs = false): string[] {
  const out: string[] = []
  const walk = (rel: string) => {
    for (const entry of readdirSync(ROOT + rel, { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue
      const next = join(rel, entry.name)
      if (entry.isDirectory()) walk(next)
      else if (/\.test\.tsx?$/.test(entry.name)) continue
      else if (entry.name.endsWith('.tsx') || (withTs && entry.name.endsWith('.ts'))) out.push(next)
    }
  }
  dirs.forEach(walk)
  return out.sort()
}

describe('website: no white text on a raw coloured fill', () => {
  const RAW_FILL = String.raw`(?<![:\w/-])bg-(?:primary|danger|success|accent|warning)-\d{3}(?![/\w])`
  const WHITE = String.raw`(?<![:\w/-])text-white(?![/\w])`
  const pattern = new RegExp(String.raw`${RAW_FILL}[^"'\`]*${WHITE}|${WHITE}[^"'\`]*${RAW_FILL}`, 'g')

  it('every class string pairs a fill with its on-colour', () => {
    const offenders: string[] = []
    for (const file of files(['app', 'components', 'lib'], true)) {
      const source = readFileSync(ROOT + file, 'utf8')
      for (const m of source.matchAll(pattern)) {
        const line = source.slice(0, m.index).split('\n').length
        offenders.push(`${file}:${line}  ${m[0].slice(0, 80)}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('the stylesheet gives Tailwind every fill and on-colour', () => {
    const css = readFileSync(ROOT + 'app/globals.css', 'utf8')
    for (const name of [
      'primary-fill',
      'primary-fill-pressed',
      'on-primary',
      'danger-fill',
      'danger-fill-pressed',
      'on-danger',
      'success-fill',
      'success-fill-pressed',
      'on-success',
      'on-accent',
      'green-text',
    ]) {
      expect(css).toContain(`--color-${name}:`)
    }
  })
})

describe('app: no white text on a raw coloured fill', () => {
  const RAW_FILL = /backgroundColor:[^\n]*\btheme\.colors\.(?:primary|red|green|accent|amber)\b(?![A-Za-z])/
  const WHITE_TEXT = /(?:\bcolor|\btint)\s*[:=]\s*[^\n]*?['"]#(?:FFFFFF|FFF|fff|ffffff)['"]/

  it('white text sits on primaryFill / dangerFill / successFill, never on the brand colour', () => {
    const offenders: string[] = []
    for (const file of files(['mobile/app', 'mobile/components'])) {
      const lines = readFileSync(ROOT + file, 'utf8').split('\n')
      lines.forEach((line, i) => {
        if (!RAW_FILL.test(line) || line.includes('withOpacity(')) return
        const near = lines.slice(Math.max(0, i - 6), i + 14)
        if (near.some((l) => WHITE_TEXT.test(l))) offenders.push(`${file}:${i + 1}  ${line.trim().slice(0, 80)}`)
      })
    }
    expect(offenders).toEqual([])
  })
})

describe('the fills pass with their on-colour', () => {
  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    const f = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const ratio = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)]
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
  }

  it.each([
    ['primaryFill', 'onPrimary'],
    ['dangerFill', 'onDanger'],
    ['successFill', 'onSuccess'],
    ['accent', 'onAccent'],
    ['amber', 'onAccent'],
  ] as const)('%s with %s clears 4.5:1 in both themes', (fill, on) => {
    for (const mode of ['light', 'dark'] as const) {
      expect(ratio(palette[fill][mode], palette[on][mode])).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('greenText reads on the COMPLETED chip in both themes', () => {
    const tint = (fg: string, bg: string, a: number) =>
      '#' +
      [1, 3, 5]
        .map((i) => {
          const f = parseInt(fg.slice(i, i + 2), 16)
          const b = parseInt(bg.slice(i, i + 2), 16)
          return Math.round(b + (f - b) * a)
            .toString(16)
            .padStart(2, '0')
        })
        .join('')
    for (const mode of ['light', 'dark'] as const) {
      const chip = tint(palette.green[mode], palette.surface[mode], 0.14)
      expect(ratio(palette.greenText[mode], chip)).toBeGreaterThanOrEqual(4.5)
    }
  })
})
