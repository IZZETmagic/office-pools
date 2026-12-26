// The app's Form tab counts the way the website's does.
//
// `lib/league/formTab.ts` is canonical and `mobile/lib/leagueForm.ts` is a hand copy: `mobile/` is a
// separate npm project and cannot import the website's `lib/`. A copy that drifts is two apps giving one
// member two hit rates, with both looking right. Only the banners may differ.
//
// If this fails: copy everything below the canonical file's banner over the app's. Never the other way
// round unless you are moving canon.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')
const WEB = read('lib/league/formTab.ts')
const APP = read('mobile/lib/leagueForm.ts')

/** Everything from the first type on. */
function body(src: string): string {
  const i = src.indexOf('/** `pending`: the pick is in')
  expect(i, 'the first type moved; update this marker').toBeGreaterThan(-1)
  return src.slice(i)
}

describe('the app’s copy of the Form rules', () => {
  it('is the website’s, byte for byte below the banner', () => {
    expect(body(APP) === body(WEB), 'mobile/lib/leagueForm.ts has drifted from lib/league/formTab.ts').toBe(true)
  })

  it('says which of the two to edit', () => {
    expect(APP).toContain('THIS IS THE COPY')
    expect(WEB).toContain('THIS FILE IS CANONICAL')
  })

  it('imports nothing, so the pool tab list that reads it stays testable', () => {
    expect(APP).not.toMatch(/^import /m)
  })
})
