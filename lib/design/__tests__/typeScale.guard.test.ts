/**
 * Design system v2 step 3 (2026-12-16): the type is one system on both platforms.
 *
 * Until now the website's `t-*` styles were "a 1:1 port" of the app's text variants by hand, and no
 * test read both. This one does, and also holds the website's `text-10` … `text-24` scale to the app's
 * `textScale`.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { fontFamilies, textScale, typography } from '@/mobile/theme/typography'

const css = readFileSync(new URL('../../../app/globals.css', import.meta.url), 'utf8')

/** The body of `@utility <name> { … }`. */
function utility(name: string): string {
  const m = css.match(new RegExp(`@utility ${name} \\{([\\s\\S]*?)\\n\\}`))
  if (!m) throw new Error(`no @utility ${name}`)
  return m[1]
}

const px = (value: string) => (value.endsWith('rem') ? parseFloat(value) * 16 : parseFloat(value))

/** The weight each app font family stands for (the face IS the weight in the app). */
const WEIGHT: Record<string, number> = {
  [fontFamilies.black]: 900,
  [fontFamilies.bold]: 700,
  [fontFamilies.semibold]: 600,
  [fontFamilies.medium]: 500,
  [fontFamilies.regular]: 400,
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

describe('the website type styles match the app text variants', () => {
  // `num` is the number face; on the website `t-num` sets the face and weight but leaves the size to
  // the caller, as the app's number styles mostly do.
  const VARIANTS = (Object.keys(typography) as (keyof typeof typography)[]).filter((v) => v !== 'num')

  it.each(VARIANTS)('t-%s', (variant) => {
    const app = typography[variant] as { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing?: number; textTransform?: string }
    const web = utility(`t-${kebab(variant)}`)
    expect(px(web.match(/font-size:\s*([\d.]+(?:rem|px))/)![1])).toBe(app.fontSize)
    expect(px(web.match(/line-height:\s*([\d.]+(?:rem|px))/)![1])).toBe(app.lineHeight)
    expect(Number(web.match(/font-weight:\s*(\d+)/)![1])).toBe(WEIGHT[app.fontFamily])
    if (app.letterSpacing !== undefined) {
      expect(px(web.match(/letter-spacing:\s*([\d.]+px)/)![1])).toBe(app.letterSpacing)
    }
    if (app.textTransform) expect(web).toContain(`text-transform: ${app.textTransform}`)
  })
})

describe('one type scale', () => {
  it('the website declares exactly the app scale as text-NN', () => {
    const declared = [...css.matchAll(/--text-(\d+):\s*(\d+)px;/g)].map((m) => {
      expect(Number(m[1]), `--text-${m[1]} is ${m[2]}px`).toBe(Number(m[2]))
      return Number(m[1])
    })
    expect(declared).toEqual([...textScale])
  })

  it('every text variant sits on the scale (or is display: 28 and up)', () => {
    for (const [name, style] of Object.entries(typography)) {
      const size = (style as { fontSize: number }).fontSize
      expect((textScale as readonly number[]).includes(size) || size >= 28, `${name} ${size}`).toBe(true)
    }
  })
})
