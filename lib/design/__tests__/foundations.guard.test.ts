/**
 * Design system v2 step 3 (2026-12-16): the foundations are written down once, on both platforms,
 * and the raw values they replace can only go down from here.
 *
 * Two kinds of check:
 * - MIRRORS: tints, motion and the 4px corner are the same numbers in the app's theme, the website's
 *   `lib/design/tokens.ts` and `app/globals.css`.
 * - RATCHETS: the counts of hand-written sizes, tints and speeds measured when the foundations landed.
 *   Moving a screen onto the tokens (step 6) lowers them; lower the ceiling in the same change. A new
 *   raw value pushes a count over its ceiling and fails here.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { durations as appDurations, easings as appEasings } from '@/mobile/theme/motion'
import { radii as appRadii } from '@/mobile/theme/radii'
import { tints as appTints } from '@/mobile/theme/tints'

import { durations, easings, radii, tints } from '../tokens'

const ROOT = new URL('../../../', import.meta.url).pathname
const css = readFileSync(ROOT + 'app/globals.css', 'utf8')

describe('mirrors', () => {
  it('tints: app, website tokens and the stylesheet agree', () => {
    expect(tints).toEqual(appTints)
    for (const [name, alpha] of Object.entries(appTints)) {
      expect(css, `--tint-${name}`).toContain(`--tint-${name}:`)
      const declared = css.match(new RegExp(`--tint-${name}:\\s*(\\d+)%;`))![1]
      expect(Number(declared) / 100).toBeCloseTo(alpha, 5)
    }
  })

  it('motion: app, website tokens and the stylesheet agree', () => {
    expect(durations).toEqual(appDurations)
    expect(easings).toEqual(appEasings)
    for (const [name, ms] of Object.entries(appDurations)) {
      expect(css).toContain(`--motion-${name}: ${ms}ms;`)
    }
    for (const [name, curve] of Object.entries(appEasings)) {
      expect(css).toMatch(new RegExp(`--motion-ease-${name}:\\s*cubic-bezier\\(${curve.join(',\\s*')}\\);`))
    }
  })

  it('the 4px corner is the same on both', () => {
    expect(radii.tiny).toBe(appRadii.tiny)
    expect(css).toContain(`--radius-tiny:     ${appRadii.tiny}px;`)
  })
})

// ---------------------------------------------------------------------------------------------

const SKIP = new Set(['__tests__', 'node_modules', 'dev-harness'])
function files(dirs: string[], exts: string[]): string[] {
  const out: string[] = []
  const walk = (rel: string) => {
    for (const entry of readdirSync(ROOT + rel, { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue
      const next = join(rel, entry.name)
      if (entry.isDirectory()) walk(next)
      else if (/ \d\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) continue
      else if (exts.some((e) => entry.name.endsWith(e))) out.push(next)
    }
  }
  dirs.forEach(walk)
  return out
}
const count = (fs: string[], rx: RegExp) =>
  fs.reduce((n, f) => n + (readFileSync(ROOT + f, 'utf8').match(rx)?.length ?? 0), 0)

const APP = files(['mobile/app', 'mobile/components'], ['.tsx', '.ts'])
const WEB = files(['app', 'components'], ['.tsx'])

describe('ratchets: raw values may only go down', () => {
  // Ceilings as measured on 2026-12-16. Lower them as screens move onto the tokens; never raise them.
  it.each([
    ['app: hand-written fontSize', APP, /fontSize: ?\d/g, 998],
    ['app: hand-written tint alpha', APP, /withOpacity\([^()]*?,\s*0?\.\d+\s*\)/g, 404],
    ['app: hand-written animation duration', APP, /duration: ?\d/g, 44],
    // 533 → 528 (2026-12-19): the Profile's Statistics and Prediction History tabs, removed.
    // 528 → 523 (2026-12-19): the old Trophy Case grid, replaced by the app's Trophy Room on tokens.
    // 523 → 506 (2026-12-20): /play/sargasso-sea and /tv/sargasso-sea retired (Customize Design step 7).
    // 506 → 501 (2026-12-20): the World-Cup-only landing page rebuilt on tokens, and the TV board's
    // three fixed columns became the game's own (step 7).
    // 501 → 494 (2026-12-24): Discover's two old inline cards, replaced by the app's card on the scale.
    // 494 → 490 (2026-12-26): the Showdown header rebuilt as the app's, on the scale.
    ['website: text-[Npx] sizes', WEB, /text-\[\d+(?:\.\d+)?px\]/g, 490],
    ['website: duration classes', WEB, /(?<![\w-])duration-(?:\d+|\[[^\]]+\])/g, 36],
  ] as const)('%s', (_label, fs, rx, ceiling) => {
    expect(count(fs as unknown as string[], rx)).toBeLessThanOrEqual(ceiling)
  })

  it('website: stock rounded-xl / -md / -full are gone (they are rounded-chip / -inset / -pill)', () => {
    expect(count(WEB, /(?<![\w[-])rounded(?:-(?:t|b|l|r|tl|tr|bl|br))?-(?:xl|md|full)(?![\w/-])/g)).toBe(0)
  })
})
