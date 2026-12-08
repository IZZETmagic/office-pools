// =============================================================
// The app's group table is one tournament's group, never a letter's.
// =============================================================
// `loadGroupStandings` (useMatchDetail) used to read every group-stage match
// with the same group letter, from ANY tournament. Production held one such
// tournament (2026-12-08), so nothing was mixed yet; the second would put two
// tournaments' "Group A" in one table.
//
// A source guard, because useMatchDetail pulls in the app's providers and
// React Native, which a Node test cannot import.
// =============================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = readFileSync(join(__dirname, '..', 'useMatchDetail.ts'), 'utf8')

function body(name: string): string {
  const start = SRC.indexOf(`async function ${name}(`)
  expect(start, `${name} not found`).toBeGreaterThan(-1)
  const end = SRC.indexOf('\n}\n', start)
  return SRC.slice(start, end)
}

describe('loadGroupStandings is scoped to the match\'s tournament', () => {
  const fn = body('loadGroupStandings')

  it('filters the matches it reads by tournament', () => {
    expect(fn).toMatch(/\.eq\('tournament_id', tournamentId\)/)
  })

  it('draws no table rather than a mixed one when the tournament is unknown', () => {
    expect(fn).toMatch(/if \(!tournamentId\) \{\s*set\(\[\]\);\s*return;/)
  })

  it('the match read loads the tournament, and the caller passes it on', () => {
    const select = SRC.slice(SRC.indexOf('const MATCH_SELECT'), SRC.indexOf('`;', SRC.indexOf('const MATCH_SELECT')))
    expect(select).toMatch(/\btournament_id\b/)
    expect(SRC).toMatch(/loadGroupStandings\(\s*m\.groupLetter,\s*\(matchRow as \{ tournament_id\?: string \| null \}\)\.tournament_id \?\? null,/)
  })
})
