/**
 * Design system v2 step 2 (2026-12-16): grey text, blue words, and the tier, level and duel colours
 * all pass on both platforms, and nothing goes back to the colours that failed.
 *
 * The bars: 4.5:1 for words, 3:1 for a dot or mark that carries meaning on its own (WCAG 1.4.3 and
 * 1.4.11). Each pair is measured against every ground it sits on: the card (surface), the page
 * (snow), a grey tile (mist), and for words in a tier or brand colour, their own 12% tint.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { contrastRatio } from '../colourOnSurface'
import { palette } from '../tokens'

const ROOT = new URL('../../../', import.meta.url).pathname
const MODES = ['light', 'dark'] as const

/** `fg` at `alpha` over `bg`, as a solid hex: a tint as the eye sees it. */
function over(fg: string, alpha: number, bg: string): string {
  const parse = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const f = parse(fg)
  const b = parse(bg)
  return `#${f.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`
}

const grounds = (mode: (typeof MODES)[number]) => ({
  surface: palette.surface[mode],
  snow: palette.snow[mode],
  mist: palette.mist[mode],
})

describe('words pass 4.5:1 on every ground', () => {
  const WORDS = ['slate', 'primaryText', 'greenText', 'goldText', 'skyText', 'redText'] as const
  it.each(MODES.flatMap((m) => WORDS.map((w) => [w, m] as const)))('%s in %s', (token, mode) => {
    for (const [ground, hex] of Object.entries(grounds(mode))) {
      expect(contrastRatio(palette[token][mode], hex), `${token} on ${ground}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  // amberText is held to the website's warning-700 (tokens.test.ts), which is 4.44:1 on a grey tile.
  // It is only used on cards and on its own tint, so it is checked there.
  it.each(MODES)('amberText on cards, the page and its tint, in %s', (mode) => {
    const { surface, snow } = grounds(mode)
    for (const hex of [surface, snow, over(palette.amber[mode], 0.1, surface)]) {
      expect(contrastRatio(palette.amberText[mode], hex)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(MODES)('blue words on a blue chip, in %s', (mode) => {
    for (const hex of Object.values(grounds(mode))) {
      const chip = over(palette.primary[mode], 0.12, hex)
      expect(contrastRatio(palette.primaryText[mode], chip)).toBeGreaterThanOrEqual(4.5)
    }
  })

  const TIER_WORDS = [
    ['tierExactText', 'tierExact'],
    ['tierWinnerGdText', 'tierWinnerGd'],
    ['tierWinnerText', 'tierWinner'],
  ] as const
  it.each(MODES.flatMap((m) => TIER_WORDS.map(([t, f]) => [t, f, m] as const)))(
    '%s on its own tint (%s, %s)',
    (text, fill, mode) => {
      const chip = over(palette[fill][mode], 0.12, palette.surface[mode])
      expect(contrastRatio(palette[text][mode], chip)).toBeGreaterThanOrEqual(4.5)
    },
  )
})

// Status words on their own pale tints (error boxes, success chips): v2 step 2b.
describe('status words on their own tints', () => {
  const PAIRS = [
    ['greenText', 'green'],
    ['redText', 'red'],
    ['goldText', 'accent'],
  ] as const
  it.each(MODES.flatMap((m) => PAIRS.map(([t, f]) => [t, f, m] as const)))('%s on a %s tint, %s', (text, fill, mode) => {
    for (const alpha of [0.1, 0.15]) {
      const chip = over(palette[fill][mode], alpha, palette.surface[mode])
      expect(contrastRatio(palette[text][mode], chip), `${text} on ${alpha} ${fill}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('dots and marks pass 3:1 on every ground', () => {
  const MARKS = [
    'tierExact',
    'tierWinnerGd',
    'tierWinner',
    'tierNone',
    'duelWon',
    'duelTied',
    'hotStreak',
    'coldStreak',
    'red',
  ] as const
  it.each(MODES.flatMap((m) => MARKS.map((k) => [k, m] as const)))('%s in %s', (token, mode) => {
    for (const [ground, hex] of Object.entries(grounds(mode))) {
      expect(contrastRatio(palette[token][mode], hex), `${token} on ${ground}`).toBeGreaterThanOrEqual(3)
    }
  })
})

// ---------------------------------------------------------------------------------------------
// Nothing goes back to the failing colours.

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
  return out.sort()
}
const read = (rel: string) => readFileSync(ROOT + rel, 'utf8')
const lineOf = (s: string, i: number) => s.slice(0, i).split('\n').length

describe('website: blue words use primary-text', () => {
  // The brand blue as text is allowed only where it is large (3:1 is the bar there) or is the brand.
  const LARGE = /(?<![\w-])(text-(?:lg|xl|2xl|3xl|4xl|5xl|6xl)|text-\[(?:1[89]|[2-9]\d)px\]|t-page-title|t-section-header|t-display)/
  const BRAND_FILES = new Set(['components/ui/Wordmark.tsx'])

  it('no small text-primary-500/600', () => {
    const offenders: string[] = []
    for (const file of files(['app', 'components', 'lib'], ['.tsx', '.ts'])) {
      if (BRAND_FILES.has(file)) continue
      const source = read(file)
      for (const m of source.matchAll(/(?<![\w:/[-])text-primary-(?:500|600)(?![\w/-])/g)) {
        const at = m.index
        const open = Math.max(source.lastIndexOf('"', at), source.lastIndexOf("'", at), source.lastIndexOf('`', at))
        const ends = ['"', "'", '`'].map((q) => source.indexOf(q, at)).filter((i) => i !== -1)
        const cls = source.slice(open + 1, Math.min(...ends))
        const near = source.slice(Math.max(0, at - 60), at + 60)
        const brand = /Sport<span/.test(near) && near.includes('Pool')
        const titleAccent = file === 'app/activity/ActivityPage.tsx' && source.slice(at, at + 40).includes('Activity</span>')
        if (LARGE.test(cls) || brand || titleAccent) continue
        offenders.push(`${file}:${lineOf(source, at)}`)
      }
    }
    expect(offenders).toEqual([])
  })
})

describe('website: status words use the word shades (v2 step 2b)', () => {
  // Green, amber, gold and red ramp steps that fail 4.5:1 on white as words. Pages that sit on an
  // always-dark band (the landing hero, Showdown's band and reveal, branded landing pages, demo, TV)
  // keep the bright steps, which pass there.
  const FAILING = /(?<![\w:/[-])text-(success-(?:500|600|700)|warning-(?:500|600)|danger-(?:500|600)|accent-(?:400|500|600|700))(?![\w/-])/g
  const DARK_PAGES = /app\/tv\/|LiveBoard|DuelReveal|ShowdownBand|DuelDecision|DuelRecap|\/play\/|app\/dev\//
  it('no failing status shade as a text class', () => {
    const offenders: string[] = []
    for (const file of files(['app', 'components', 'lib'], ['.tsx', '.ts'])) {
      if (DARK_PAGES.test(file)) continue
      const source = read(file)
      for (const m of source.matchAll(FAILING)) offenders.push(`${file}:${lineOf(source, m.index)} ${m[0]}`)
    }
    expect(offenders).toEqual([])
  })
})

describe('app: status words use the word shades (v2 step 2b)', () => {
  it('no colors.green/amber/red/accent in a text colour', () => {
    const offenders: string[] = []
    for (const file of files(['mobile/app', 'mobile/components'], ['.tsx', '.ts'])) {
      if (/NextKickoffCard|onboarding\/concepts/.test(file)) continue
      const source = read(file)
      for (const m of source.matchAll(/(?<![A-Za-z])color: ?([^,\n}]*)/g)) {
        if (/\bcolors\.(green|amber|red|accent)\b(?!\w)/.test(m[1])) offenders.push(`${file}:${lineOf(source, m.index)}`)
      }
      for (const m of source.matchAll(/<Text\b[^>]*?\bcolor="(green|amber|red|accent)"/g)) {
        offenders.push(`${file}:${lineOf(source, m.index)} <Text color="${m[1]}">`)
      }
    }
    expect(offenders).toEqual([])
  })
})

describe('app: blue words use primaryText', () => {
  it('no small text in colors.primary', () => {
    const offenders: string[] = []
    for (const file of files(['mobile/app', 'mobile/components'], ['.tsx', '.ts'])) {
      const source = read(file)
      for (const m of source.matchAll(/\bcolor: ?(?:theme\.)?colors\.primary\b(?!\w)/g)) {
        // The style object this sits in: from the nearest `{` before to the next `}` after.
        const obj = source.slice(source.lastIndexOf('{', m.index), source.indexOf('}', m.index))
        const sizes = [...obj.matchAll(/fontSize: ?(\d+)/g)].map((s) => Number(s[1]))
        const line = source.slice(source.lastIndexOf('\n', m.index) + 1, source.indexOf('\n', m.index))
        if (sizes.some((s) => s >= 19) || line.includes('titleStyle')) continue
        offenders.push(`${file}:${lineOf(source, m.index)}`)
      }
      for (const m of source.matchAll(/<Text\b[^>]*?\bcolor="primary"/g)) {
        if (/variant="(pageTitle|sectionHeader)"/.test(m[0])) continue
        offenders.push(`${file}:${lineOf(source, m.index)} <Text color="primary">`)
      }
    }
    expect(offenders).toEqual([])
  })
})

describe('both: no hard-coded tier or duel colours', () => {
  // The old fixed values. Components read the palette (app) or the --sp-* variables (website),
  // which carry the light-mode shades; a copied hex would quietly bring back the pale dot.
  // The tier colours are only ever tier colours, so no file may hard-code them. The duel and
  // no-pick values (#22C55E, #F59E0B, #D4DAE8) are also the general green, amber and silver, so
  // they are checked only in the files that draw dots.
  const OLD = /#(E2B830|52D660|30B7FF)\b/i
  const OLD_DOTS = /#(E2B830|52D660|30B7FF|D4DAE8|22C55E|F59E0B)\b/i
  const DOT_FILES = [
    'components/pools/AppPoolCard.tsx',
    'lib/design/formDots.ts',
    'mobile/components/pools/PoolListItem.tsx',
    'mobile/components/pool-detail/leaderboard-shared.tsx',
    'mobile/components/pool-detail/LeaderboardLegend.tsx',
  ]
  // Every file, not a list: the first version of this check named four files and missed the app's
  // leaderboard legend, which still drew the old colours. The palettes themselves are the only
  // place the old dark-mode values may appear.
  const PALETTES = new Set(['mobile/theme/colors.ts', 'lib/design/tokens.ts'])
  // Comments may quote the old values (they explain the change); code may not.
  const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  it('no component hard-codes a tier, no-pick or duel colour', () => {
    const offenders: string[] = []
    for (const file of files(['app', 'components', 'lib', 'mobile/app', 'mobile/components', 'mobile/lib'], ['.tsx', '.ts'])) {
      if (PALETTES.has(file)) continue
      const source = code(read(file))
      for (const m of source.matchAll(new RegExp(OLD.source, 'gi'))) offenders.push(`${file}: ${m[0]}`)
    }
    expect(offenders).toEqual([])
  })

  it.each(DOT_FILES)('%s draws its dots from the theme', (file) => {
    expect(code(read(file))).not.toMatch(OLD_DOTS)
  })

  it('the no-pick dot is tier-none, not the silver border colour', () => {
    const dots = read('lib/design/formDots.ts')
    expect(dots).toMatch(/no_pick: 'bg-tier-none'/)
    expect(dots).not.toMatch(/'var\(--sp-silver\)'/)
  })
})
