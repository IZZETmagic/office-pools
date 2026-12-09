// =============================================================
// /activity serves the XP rows only to a build that asks, on the first page.
// =============================================================
// Recommendation 5, step 2. The rows come from stored data
// (lib/activity/xpRows.ts) so the app stops calling `/analytics` once per entry.
// `xp=1` is a capability flag like `crews=1`: the website and older app builds
// must get today's response byte for byte. The rows are all-time, so only the
// first page carries them (the app windows them itself), and a failure to build
// them must not take the feed down. A source guard: the route reads ten tables.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = readFileSync(join(__dirname, '..', 'route.ts'), 'utf8')

describe('/activity xp_items', () => {
  it('only for v2 with xp=1', () => {
    expect(SRC).toMatch(/const withXp = v2 && search\.get\('xp'\) === '1'/)
  })
  it('only on the first page, and a failure is caught', () => {
    expect(SRC).toMatch(/withXp && !before\s*\?\s*await readXpItems\(adminClient, memberships\)\.catch\(/)
  })
  it('only when there are rows to send', () => {
    expect(SRC).toMatch(/\.\.\.\(xpItems \? \{ xp_items: xpItems \} : \{\}\)/)
  })
})
