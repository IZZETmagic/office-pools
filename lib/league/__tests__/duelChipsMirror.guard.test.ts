// Both apps say the same thing about a chip. `mobile/` cannot import the website's `lib/`, so the rules are a
// copy, and this fails when the two part company. The files differ in their banner and nothing else.
// If this fails: edit lib/league/duelChips.ts, then copy everything from its first import down.

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

const body = (path: string) => {
  const src = readFileSync(resolve(process.cwd(), path), 'utf8')
  const at = src.search(/^import /m)
  expect(at, `${path} has no imports`).toBeGreaterThan(-1)
  return src.slice(at)
}

describe('the app’s copy of duelChips', () => {
  it('is the website’s, word for word', () => {
    expect(body('mobile/lib/duelChips.ts') === body('lib/league/duelChips.ts'), 'mobile/lib/duelChips.ts has drifted').toBe(true)
  })
  it('imports nothing the app has not got', () => {
    const imports = [...body('mobile/lib/duelChips.ts').matchAll(/from '([^']+)'/g)].map((m) => m[1])
    expect(imports).toEqual(['./duelPoints'])
  })
})
