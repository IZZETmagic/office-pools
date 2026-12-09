// =============================================================
// The Activity feed asks for XP through xpAnchors, with the league flag loaded.
// =============================================================
// useActivity pulls in the app's providers and React Native, which a Node test
// cannot import, so this guards its source: the fan-out must go through
// `xpAnchors` (which skips league entries — see lib/xpAnchors.ts), and the
// membership read must load `league_season_id`, or every pool would look like a
// World Cup pool and every league entry would be asked again.
// Recommendation 5, step 1.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = readFileSync(join(__dirname, '..', 'useActivity.ts'), 'utf8')

describe('the Activity feed scopes its XP calls', () => {
  it('builds its anchors with xpAnchors', () => {
    expect(SRC).toMatch(/const entryAnchors = xpAnchors\(memberships\)/)
  })

  it('loads league_season_id with each pool', () => {
    expect(SRC).toMatch(/pools\([^)]*\bleague_season_id\b[^)]*\)/)
  })
})
