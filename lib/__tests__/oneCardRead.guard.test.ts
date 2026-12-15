// =============================================================
// Item 9, step 4: one pool card read for website Home and the Pools list.
// =============================================================
// The two pages each had a copy of the card code, and the copies drifted into
// three different points totals for one member in one pool. These keep them on
// the one read, and keep that read on the leaderboard's number.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

const PAGES: Array<[string, string[], string]> = [
  ['website Home', ['app', 'dashboard', 'page.tsx'], 'dashboard'],
  ['the Pools list', ['app', 'pools', 'page.tsx'], 'pools'],
]

describe.each(PAGES)('%s', (_name, path, label) => {
  const PAGE = read(...path)

  it('builds its cards through the shared read', () => {
    // `, {` since design review step 4: the app card's read options (`countFinishedPicks`).
    expect(PAGE).toMatch(new RegExp(`await readPoolCards\\(supabase, createAdminClient\\(\\), \\w+, '${label}'(\\)|, \\{)`))
  })

  it('does not build a card itself', () => {
    // The pieces of the old copy. Any of these back in a page is a second copy.
    expect(PAGE).not.toMatch(/readEntryScoring|readRecentForm|readLeagueCardFacts|pickBestEntry|resolveEntryLevel/)
    expect(PAGE).not.toMatch(/readPoolEntryFacts/)
    expect(PAGE).not.toMatch(/\.from\('pool_members'\)\s*\.select\('user_id, users!inner/)
  })

  it('never makes a points total out of its parts', () => {
    expect(PAGE).not.toMatch(/matchPoints \+ bonusPoints|match_points \+ .*bonus_points/)
    expect(PAGE).not.toMatch(/total_points: /)
  })
})

describe('Home no longer downloads what the cards stopped using', () => {
  const PAGE = read('app', 'dashboard', 'page.tsx')

  it('reads no teams, no match conduct and no full match list', () => {
    expect(PAGE).not.toMatch(/\.from\('teams'\)/)
    expect(PAGE).not.toMatch(/fetchMatchConductForTournaments/)
    expect(PAGE).not.toMatch(/\.select\('\*, home_team:teams/)
  })
})

describe('the shared read', () => {
  const CARDS = read('lib', 'pools', 'cardRead.ts')

  it('shows the leaderboard total', () => {
    expect(CARDS).toMatch(/total_points: cardTotalPoints\(scoring, best\)/)
    expect(CARDS).toMatch(/if \(scored\) return seasonTotalPoints\(scored\)/)
    expect(CARDS).not.toMatch(/match_points \+|matchPoints \+/)
  })

  it('counts picks with head counts, so no row cap can cut a count short', () => {
    expect(CARDS).toMatch(/countWorldCupPicks\(supabase, /)
    expect(read('lib', 'predictions', 'pickCounts.ts')).toMatch(
      /\.from\('predictions'\)\s*\.select\('entry_id', \{ count: 'exact', head: true \}\)/,
    )
  })

  it('reaches the confined tables only through their owning modules', () => {
    expect(CARDS).not.toMatch(/\.from\('(predictions|matches|pool_round_states)'\)/)
  })
})
