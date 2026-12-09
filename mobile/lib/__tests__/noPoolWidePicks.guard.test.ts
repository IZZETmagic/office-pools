// =============================================================
// The app never downloads every pick in a pool.
// =============================================================
// Until 2026-12-08 the app read `GET /api/pools/:id/bulk` — every revealed pick
// in the pool, for the whole season — on every Showdown pool open once
// matchweek 1 had locked, to draw one week's team sheet. The screens now read
// one matchweek (`/matchweek-picks`) or one entry (`/entries/:id/predictions`),
// both reveal-gated on the server. Recommendation 4, step 1
// (drafts/2026-12-08_all_picks_download_plan.md).
//
// The website still uses `/bulk` for Banter, Results and Members; this guard is
// about the app only.
// =============================================================

import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOTS = ['app', 'components', 'lib'].map((d) => join(__dirname, '..', '..', d))
const BULK_ROUTE = /\/api\/pools\/[^'"`\s]*\/bulk\b/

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

describe('the app reads other members’ picks one week or one entry at a time', () => {
  it('never calls the pool-wide /bulk route', () => {
    const offenders: string[] = []
    for (const file of ROOTS.flatMap(sources)) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const code = line.trim()
        if (code.startsWith('//') || code.startsWith('*') || code.startsWith('/*')) return
        if (BULK_ROUTE.test(line)) offenders.push(`${file}:${i + 1}`)
      })
    }
    expect(offenders).toEqual([])
  })
})
