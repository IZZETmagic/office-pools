import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

// Recommendation 6 (drafts/2026-12-09_presence_off_the_change_feed_plan.md):
// presence keeps its heartbeats and its 10-second read, and nothing listens
// to `user_presence` through the change feed — decoding every heartbeat for
// such a listener was most of presence's database cost. Migration 202 takes
// the table off the feed; a listener added back would silently get nothing.
const src = readFileSync(resolve(__dirname, '../PresenceProvider.tsx'), 'utf8')
const code = src.replace(/^\s*\/\/.*$/gm, '') // comments may mention it

describe('website presence — no change feed', () => {
  it('opens no postgres_changes listener', () => {
    expect(code).not.toMatch(/postgres_changes/)
    expect(code).not.toMatch(/user-presence-changes/)
  })

  it('reads only the members online now, not the whole pool', () => {
    expect(code).toMatch(/user_presence!inner\(/)
    expect(code).toMatch(/\.eq\('users\.user_presence\.is_active', true\)/)
    expect(code).toMatch(/\.gt\('users\.user_presence\.last_seen_at',/)
  })

  it('keeps the heartbeat and the poll', () => {
    expect(code).toMatch(/const HEARTBEAT_MS = 25_000/)
    expect(code).toMatch(/const POLL_MS = 10_000/)
    expect(code).toMatch(/setInterval\(fetchAllInterested, POLL_MS\)/)
  })
})
