// =============================================================
// Item 9, step 6 (part 2): the pool page refreshes when the pool changes.
// =============================================================
// Migration 209 raises a pool's version whenever a write changes what
// `getPoolDataUncached` returns, and the page cache keys on it. That only holds
// while EVERY table the read uses has a version trigger. A new read of a table
// without one would be cached for 15 minutes past its change, with nothing to
// say so. This file is what says so.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

const MIGRATION = read('lib', 'migrations', '209_a_pool_page_refreshes_when_the_pool_changes.sql')
const POOL_DATA = read('lib', 'poolData.ts')
const PAGE = read('app', 'pools', '[pool_id]', 'page.tsx')

// Tables the read uses that no trigger watches, and why that is safe.
const UNWATCHED: Record<string, string> = {
  teams: 'World Cup teams, edited by hand and rarely; the 15-minute timer covers it',
  sync_settings: 'admin flags (shadow read list, bracket provisional); the 15-minute timer covers them',
  league_match_scores: 'reached only for the Matchday MVP, which needs a completed World Cup fixture',
}

function watchedTables(): Set<string> {
  const out = new Set<string>()
  for (const m of MIGRATION.matchAll(/\['([a-z_]+)',\s*'(?:pool_id|entry_id|tournament_id|match_id)',\s*'(?:diff|rows)'\]/g)) {
    out.add(m[1])
  }
  if (/CREATE TRIGGER pool_read_users_upd\s+AFTER UPDATE ON public\.users/.test(MIGRATION)) out.add('users')
  return out
}

function tablesThePoolReadUses(): Set<string> {
  const start = POOL_DATA.indexOf('export async function getPoolDataUncached')
  const end = POOL_DATA.indexOf('// Per-pool cached wrapper')
  expect(start).toBeGreaterThan(-1)
  expect(end).toBeGreaterThan(start)
  const body = POOL_DATA.slice(start, end)
  const out = new Set<string>()
  for (const m of body.matchAll(/\.from\(\s*'([a-z_]+)'\s*\)/g)) out.add(m[1])
  // Embedded in the members select: users!inner(...), pool_entries(*).
  for (const m of body.matchAll(/\b(users|pool_entries)(?:!inner)?\(/g)) out.add(m[1])
  // readEntryScoring / readBonusScores / readMatchScoresNarrow, by source.
  const readSource = read('lib', 'scoring', 'readSource.ts')
  for (const m of readSource.matchAll(/'(pool_entries|(?:shadow|league)_(?:entry_totals|bonus_scores|match_scores)|bonus_scores|match_scores)'/g)) {
    out.add(m[1])
  }
  return out
}

describe('migration 209 watches every table the pool read uses', () => {
  const watched = watchedTables()
  const used = tablesThePoolReadUses()

  it('finds the tables on both sides (the parsers still work)', () => {
    expect(watched.size).toBeGreaterThanOrEqual(15)
    for (const t of ['pools', 'pool_members', 'pool_entries', 'pool_settings', 'entry_xp_state', 'matches']) {
      expect(used, t).toContain(t)
    }
  })

  it.each([...tablesThePoolReadUses()].sort())('%s has a version trigger, or a reason it needs none', (table) => {
    if (UNWATCHED[table]) return
    expect(watched, `${table} is read by the pool page but nothing raises the pool's version when it changes`).toContain(table)
  })

  it('every diffed UPDATE has its own diff', () => {
    const diffed = [...MIGRATION.matchAll(/\['([a-z_]+)',\s*'[a-z_]+',\s*'diff'\]/g)].map((m) => m[1])
    expect(diffed.length).toBeGreaterThan(0)
    for (const t of [...diffed, 'users']) {
      expect(MIGRATION, `pool_read_bump_updated has no WHEN '${t}'`).toContain(`WHEN '${t}' THEN`)
    }
  })
})

describe('a picks save does not re-read the pool', () => {
  it("leaves predictions_last_saved_at and one viewer's markers out of the entry diff", () => {
    expect(MIGRATION).toMatch(
      /to_jsonb\(n\) - ARRAY\['predictions_last_saved_at', 'last_recap_seen_at', 'last_reveal_seen_duel'\]/,
    )
  })

  it("so the page reads the viewer's own save time fresh, into new objects", () => {
    expect(PAGE).toMatch(/\.select\('entry_id, predictions_last_saved_at'\)/)
    expect(PAGE).toMatch(/members: sharedMembers/)
    expect(PAGE).toMatch(/\{ \.\.\.e, predictions_last_saved_at: savedAtByEntry\.get\(e\.entry_id\) \?\? null \}/)
  })

  it('and a member only raises the version for the columns the read returns', () => {
    expect(MIGRATION).toMatch(
      /\(n\.pool_id, n\.user_id, n\.role, n\.entry_fee_paid, n\.joined_at\)\s+IS DISTINCT FROM \(o\.pool_id, o\.user_id, o\.role, o\.entry_fee_paid, o\.joined_at\)/,
    )
  })
})

describe('no foreign key on the version tables', () => {
  // A pool delete cascades into members and entries, whose DELETE triggers
  // raise that pool's version. A foreign key would fail the delete.
  it.each(['pool_read_version', 'tournament_read_version'])('%s', (table) => {
    const create = MIGRATION.slice(MIGRATION.indexOf(`CREATE TABLE IF NOT EXISTS public.${table}`))
    const body = create.slice(0, create.indexOf(');'))
    expect(body).not.toMatch(/REFERENCES/i)
  })
})
