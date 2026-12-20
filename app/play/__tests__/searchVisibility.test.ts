import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { LANDING_PAGE_ROBOTS, DEMO_PAGE_ROBOTS } from '../searchVisibility'

// Pool landing pages are hidden from search engines by default (Ryan, 2026-12-20).
// Source-text guards, per vitest.config: no rendering here.
const read = (rel: string) => readFileSync(path.join(__dirname, '..', rel), 'utf8')
const robotsTxt = readFileSync(path.join(__dirname, '..', '..', 'robots.ts'), 'utf8')

describe('landing pages are hidden from search engines', () => {
  it('says noindex and nofollow', () => {
    expect(LANDING_PAGE_ROBOTS).toEqual({ index: false, follow: false })
  })

  it('is set on the /play layout, so every pool page under it inherits it', () => {
    const layout = read('layout.tsx')
    expect(layout).toMatch(/robots:\s*LANDING_PAGE_ROBOTS/)
  })

  it('the demo, which is marketing, opts back in', () => {
    expect(DEMO_PAGE_ROBOTS).toEqual({ index: true, follow: true })
    expect(read('demo/layout.tsx')).toMatch(/robots:\s*DEMO_PAGE_ROBOTS/)
  })

  it('no pool page sets its own robots that could undo the default', () => {
    for (const rel of ['[slug]/page.tsx', '[slug]/join/page.tsx']) {
      expect(read(rel), rel).not.toMatch(/robots\s*:/)
    }
  })

  it('the TV board, which shows the same names, is hidden the same way', () => {
    const tv = readFileSync(path.join(__dirname, '..', '..', 'tv', 'layout.tsx'), 'utf8')
    expect(tv).toMatch(/robots:\s*LANDING_PAGE_ROBOTS/)
    expect(readFileSync(path.join(__dirname, '..', '..', 'tv', '[slug]', 'page.tsx'), 'utf8')).not.toMatch(/robots\s*:/)
  })

  it('robots.txt still lets crawlers fetch /play/, or they would never read the tag', () => {
    const disallow = robotsTxt.match(/disallow:\s*\[([^\]]*)\]/)?.[1] ?? ''
    expect(disallow).not.toMatch(/['"]\/play/)
  })
})
