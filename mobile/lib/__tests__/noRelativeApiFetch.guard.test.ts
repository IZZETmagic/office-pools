// =============================================================
// The app never calls the API with a relative URL.
// =============================================================
// In React Native there is no page origin, so `fetch('/api/…')` has nothing to
// resolve against and never reaches the server. Until 2026-12-08 the app's
// stop-participating and leave flows each fired one at /recalculate, wrapped in
// `void`, so the failure was invisible and the pool was never re-ranked from
// the app. API calls go through `apiFetch` in mobile/lib/api.ts, which adds the
// base URL and the session.
// =============================================================

import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOTS = ['app', 'components', 'lib'].map((d) => join(__dirname, '..', '..', d))
const RELATIVE_API_FETCH = /\bfetch\(\s*[`'"]\/api\//

function sources(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__') continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...sources(p))
    else if (/\.(ts|tsx)$/.test(name)) out.push(p)
  }
  return out
}

describe('the app has no relative API fetch', () => {
  it('finds none outside comments', () => {
    const offenders: string[] = []
    for (const file of ROOTS.flatMap(sources)) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const code = line.trim()
        if (code.startsWith('//') || code.startsWith('*') || code.startsWith('/*')) return
        if (RELATIVE_API_FETCH.test(line)) offenders.push(`${file}:${i + 1}`)
      })
    }
    expect(offenders).toEqual([])
  })
})
