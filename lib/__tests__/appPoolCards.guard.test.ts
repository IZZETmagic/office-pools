// =============================================================
// The app's cards come from the website's card read (item 9, step 5).
// =============================================================
// Three things this guards:
//
//   1. The wire shape is written out twice — `AppPoolCard` in
//      lib/pools/appCards.ts and `PoolCardWire` in mobile/lib/api.ts — because
//      the app cannot import the website's lib/. A field added on one side and
//      not the other arrives as `undefined` on the phone, silently.
//   2. The app's Home builds no card from Supabase itself any more. Its own
//      copy of the reads is how the two cards drifted apart.
//   3. `poolSummary.ts` stays free of React Native, so it stays testable.
// =============================================================

import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

/** Code only: block comments and comment lines removed. */
function code(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !l.trimStart().startsWith('//'))
    .join('\n')
}

/** The top-level field names of `export type <name> = { ... }`. */
function fieldsOf(src: string, name: string): string[] {
  const s = code(src)
  const start = s.indexOf(`export type ${name} = {`)
  if (start < 0) throw new Error(`type ${name} not found`)
  let depth = 0
  let body = ''
  for (let i = s.indexOf('{', start); i < s.length; i++) {
    const ch = s[i]
    if (ch === '{') depth++
    if (ch === '}') depth--
    if (depth === 0) break
    // Keep depth-1 text only; nested object types are blanked out.
    body += depth === 1 ? ch : ch === '\n' ? '\n' : ''
  }
  return Array.from(body.matchAll(/^\s*(\w+)\??\s*:/gm), (m) => m[1]).sort()
}

describe('the app card wire shape is one shape', () => {
  const web = read('lib', 'pools', 'appCards.ts')
  const app = read('mobile', 'lib', 'api.ts')

  it('AppPoolCard (website) and PoolCardWire (app) have the same fields', () => {
    expect(fieldsOf(app, 'PoolCardWire')).toEqual(fieldsOf(web, 'AppPoolCard'))
  })

  it('AppLeagueFacts (website) and HomeLeagueFacts (app) have the same fields', () => {
    expect(fieldsOf(app, 'HomeLeagueFacts')).toEqual(fieldsOf(web, 'AppLeagueFacts'))
  })

  it('AppPoolCards (website) and PoolCardsResponse (app) have the same fields', () => {
    expect(fieldsOf(app, 'PoolCardsResponse')).toEqual(fieldsOf(web, 'AppPoolCards'))
  })

  it('the fields are found at all (the parser is not vacuous)', () => {
    expect(fieldsOf(web, 'AppPoolCard')).toContain('totalPoints')
    expect(fieldsOf(web, 'AppPoolCard')).toContain('unreadBanterCount')
    expect(fieldsOf(web, 'AppPoolCard')).not.toContain('userId') // nested, in `members`
  })
})

describe("the app's Home reads its cards from the route", () => {
  const hook = code(read('mobile', 'lib', 'useHomeData.ts'))

  it('calls fetchPoolCards', () => {
    expect(hook).toMatch(/\bfetchPoolCards\(\)/)
  })

  it('makes no Supabase reads of its own', () => {
    expect(hook).not.toMatch(/\.from\(/)
    expect(hook).not.toMatch(/from '\.\/supabase'/)
    expect(hook).not.toMatch(/fetchHomeScoring/)
  })

  it('the route is the website\'s card read', () => {
    const route = code(read('lib', 'pools', 'appCards.ts'))
    expect(route).toMatch(/readPoolCards\(supabase, admin, memberships, 'app-cards', \{/)
  })
})

describe('poolSummary.ts stays testable', () => {
  it('imports nothing that needs React Native or Supabase', () => {
    const src = read('mobile', 'lib', 'poolSummary.ts')
    const imports = Array.from(src.matchAll(/^import\s+(type\s+)?[^;]*from\s+'([^']+)'/gm), (m) => ({
      typeOnly: Boolean(m[1]),
      from: m[2],
    }))
    for (const i of imports.filter((i) => !i.typeOnly)) {
      // ./poolOrder has no imports at all (it is the website's order, mirrored).
      expect(['./needsPredictions', './poolOrder']).toContain(i.from)
    }
  })
})
