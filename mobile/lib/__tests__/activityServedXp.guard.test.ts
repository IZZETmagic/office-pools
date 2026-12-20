// =============================================================
// The app asks for the served XP rows, and uses them instead of /analytics.
// =============================================================
// Recommendation 5, step 2: `/activity?xp=1` returns the feed's "+XP" and badge
// rows from stored data, so the phone need not call `/analytics` once per
// entry. When the server sends none (an older server, or an entry not yet
// backfilled), the phone builds them as before. useActivity pulls in React
// Native, so this guards its source.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const api = readFileSync(join(__dirname, '..', 'api.ts'), 'utf8')
const feed = readFileSync(join(__dirname, '..', 'useActivity.ts'), 'utf8')

describe('served XP rows', () => {
  it('the feed request asks for them', () => {
    expect(api).toMatch(/\/activity\?v=2&crews=1&xp=1(&pp=1)?\$\{cursor\}/)
  })
  it('the feed uses them, before any per-entry call', () => {
    const served = feed.indexOf('if (res.xp_items) {')
    const fanOut = feed.indexOf('await appendXPEvents(memberships, xpItems)')
    expect(served).toBeGreaterThan(-1)
    expect(fanOut).toBeGreaterThan(served)
    expect(feed).toMatch(/xpItems: res\.xp_items\.map\(fromRaw\)/)
  })
})
