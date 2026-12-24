// The footer sits on the bottom edge of a short page (Ryan, 2026-12-19: "the footer section is not
// sticky at the bottom on pages that are less than the screen size"). It is done once, in the root
// layout: a column at least a window tall, the page filling what is left above the footer. Page
// wrappers stay `min-h-screen`; the layout turns that into "fill the space" for a direct child.
// The TV boards opt out with `min-h-dvh` so the board keeps the whole screen.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

describe('the footer sits at the bottom of a short page', () => {
  const layout = read('app', 'layout.tsx')

  it('the body is a column at least a window tall, the footer last in it', () => {
    expect(layout).toMatch(/<div className="flex min-h-dvh flex-col">\s*<div className="[^"]*\bgrow\b[^"]*">\s*\{children\}\s*<\/div>\s*<Footer \/>\s*<\/div>/)
  })

  it('a page wrapper fills the space instead of a full window, and never shrinks below its content', () => {
    expect(layout).toMatch(/\[&>\.min-h-screen\]:min-h-0/)
    expect(layout).toMatch(/\[&>\.min-h-screen\]:grow/)
    expect(layout).toMatch(/\[&>\.min-h-screen\]:shrink-0/)
    expect(layout).not.toMatch(/\[&>\.min-h-screen\]:flex-1/)
  })

  // ⚠ The column made a centred page (`max-w-… mx-auto` at its root) shrink to its content:
  // the avatar editor collapsed to 300px on desktop (Ryan, 2026-12-23). A direct child with auto
  // side margins takes the full width again, capped by its own max width, as it was in a block.
  it('a centred page keeps its full width (auto margins do not stretch in a column)', () => {
    expect(layout).toMatch(/\[&>\.mx-auto\]:w-full/)
  })

  it.each(['app/tv/demo/page.tsx', 'app/tv/[slug]/TVLeaderboardClient.tsx'])(
    'the TV board %s keeps the whole screen (opts out with min-h-dvh)',
    (rel) => {
      const src = read(rel)
      expect(src).toMatch(/className="min-h-dvh overflow-hidden/)
      expect(src).not.toMatch(/min-h-screen/)
    },
  )
})
