/**
 * Accessibility A5 (2026-12-16): with Reduce Motion on, nothing travels, scales, shakes, flashes or
 * loops, on either platform. Source-text guards: they hold the wiring that was checked on screen.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = new URL('../../', import.meta.url).pathname
const read = (rel: string) => readFileSync(ROOT + rel, 'utf8')

describe('website', () => {
  const css = read('app/globals.css')
  const block = css.slice(css.lastIndexOf('REDUCE MOTION (accessibility A5'))

  it('one rule lands every animation and transition at its end', () => {
    expect(block).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
    expect(block).toMatch(/animation-duration: 0\.01ms !important;/)
    expect(block).toMatch(/animation-iteration-count: 1 !important;/)
    expect(block).toMatch(/transition-duration: 0\.01ms !important;/)
  })

  it('a spinner keeps turning, and data-motion="fade" may fade', () => {
    expect(block).toMatch(/\.animate-spin \{[^}]*animation-iteration-count: infinite !important;/)
    expect(block).toMatch(/\[data-motion='fade'\] \{[^}]*transition-property: opacity !important;/)
  })

  it('the Showdown reveal keeps its beats as fades: no corridor, no zoom, no flash', () => {
    const reveal = read('app/pools/[pool_id]/DuelRevealCeremony.tsx')
    expect(reveal).toMatch(/const reduced = usePrefersReducedMotion\(\)/)
    expect(reveal).toMatch(/const disc = reduced \? discMax :/)
    expect(reveal).toMatch(/speed=\{reduced \? 0 :/)
    expect(reveal).toMatch(/\{revealed && !reduced && \(/)
    expect(reveal).toMatch(/data-motion=\{reduced \? 'fade' : undefined\}/)
  })
})

describe('app', () => {
  function files(dir: string): string[] {
    const out: string[] = []
    for (const entry of readdirSync(ROOT + dir, { withFileTypes: true })) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue
      const rel = join(dir, entry.name)
      if (entry.isDirectory()) out.push(...files(rel))
      else if (/\.tsx?$/.test(entry.name)) out.push(rel)
    }
    return out
  }
  const APP = [...files('mobile/app'), ...files('mobile/components')]

  // React Native's older Animated and LayoutAnimation ignore the OS setting (Reanimated and the
  // gorhom sheets follow it on their own), so every file that uses them goes through lib/reduceMotion.
  it('every file using Animated or LayoutAnimation reads lib/reduceMotion', () => {
    const offenders = APP.filter((f) => {
      const s = read(f)
      const animates = /Animated\.(timing|spring|loop|decay)\(|LayoutAnimation\.configureNext/.test(s)
      return animates && !s.includes("from '@/lib/reduceMotion'")
    })
    expect(offenders).toEqual([])
  })

  it('LayoutAnimation goes through layoutAnimate', () => {
    expect(APP.filter((f) => read(f).includes('LayoutAnimation.configureNext('))).toEqual([])
  })

  it('the walkout keeps its timeline and drops what moves', () => {
    const walkout = read('mobile/components/pool-detail/ShowdownWalkout.tsx')
    expect(walkout).toMatch(/reduceMotion: ReduceMotion\.Never/)
    expect(walkout).toMatch(/const reduced = useReduceMotion\(\)/)
    expect(walkout).toMatch(/if \(reduced \|\| now < THRESHOLD_AT/) // no shake
    expect(walkout).toMatch(/opacity: Math\.min\(glow, 0\.6\)/) // no flare
  })
})
