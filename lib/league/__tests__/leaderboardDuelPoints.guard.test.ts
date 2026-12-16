// =============================================================
// The league leaderboard ships duel points beside total_points
// =============================================================
// `/api/pools/[id]/leaderboard` answers a league pool from `readLeagueLeaderboard`. The app's
// Banter "Share standings" posts that response's points, and it posted `total_points` — the
// picking half only — so in Showdown "#1 leads with 4,900 pts" sat beside a leaderboard 7,900
// (second full review, R2-03, the app half found 2026-12-15). The row now carries
// `duel_points`, read from the same `league_entry_totals` row as `total_points`.
//
// A text scan, like the duelPoints guard beside it: the honest test needs the pool read's
// whole graph. It proves the column is SELECTED and COPIED onto the row — the two places a
// rename or a narrowed select would silently zero it.

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = readFileSync(join(process.cwd(), 'lib/league/leaderboard.ts'), 'utf8')

describe('readLeagueLeaderboard carries duel_points', () => {
  it('selects duel_points from league_entry_totals', () => {
    const select = src.match(/\.from\('league_entry_totals'\)\s*\.select\('([^']+)'\)/)
    expect(select, 'the league_entry_totals select was found').not.toBeNull()
    expect(select![1].split(',').map((c) => c.trim())).toContain('duel_points')
  })

  it('copies it onto each row, 0 when the entry has no totals row yet', () => {
    expect(src).toContain('duel_points: t?.duel_points ?? 0,')
  })

  it('declares it on the row type, so a consumer cannot silently omit it', () => {
    expect(src).toMatch(/\n\s+duel_points: number\n/)
  })
})
