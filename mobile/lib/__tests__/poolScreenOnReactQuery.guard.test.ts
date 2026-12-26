// =============================================================
// The pool screen's reads are cached and shared (item 8, step 3).
// =============================================================
// The hooks pull in React Native, so this reads their source. Each must read
// one react-query entry (so copies share it and coming back is instant), and
// the reads whose numbers move with matches must re-read on mount when stale.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const MOBILE = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(MOBILE, ...p), 'utf8')

const SHARED: Array<[string, string, boolean]> = [
  // file, query key prefix, re-reads on mount when stale
  ['lib/usePoolRounds.ts', "'pool-rounds'", true],
  ['lib/useEntryAnalytics.ts', "'entry-analytics'", true],
  ['lib/useEntryBracketAnalytics.ts', "'entry-bracket-analytics'", true],
  ['lib/useDossier.ts', "'dossier'", true],
  ['lib/useLeagueForm.ts', "'league-form'", true],
  ['lib/usePoolSettings.ts', "'pool-settings'", false],
  ['lib/useMemberRoster.ts', "'member-roster'", false],
  ['components/pool-detail/FeesTab.tsx', "'pool-fees'", false],
]

describe('each read is one shared cache entry', () => {
  for (const [file, key, onMount] of SHARED) {
    it(`${file} reads ${key} through useScreenQuery`, () => {
      const src = read(...file.split('/'))
      expect(src).toContain('useScreenQuery')
      expect(src).toContain(key)
      if (onMount) expect(src).toMatch(/refetchOnMount: true/)
    })
  }

  it('no converted hook keeps its own loading state', () => {
    for (const file of SHARED.map(([f]) => f).filter((f) => f.startsWith('lib/'))) {
      expect(read(...file.split('/'))).not.toMatch(/useState/)
    }
  })
})

describe('usePoolDetail', () => {
  const SRC = read('lib', 'usePoolDetail.ts')

  it('is one cache entry per pool and member, re-read on mount when stale', () => {
    expect(SRC).toMatch(/\['pool-detail', poolId, authUserId\]/)
    expect(SRC).toMatch(/useQuery\(\{\s+queryKey,\s+enabled: !!poolId && !!authUserId,\s+refetchOnMount: true,/)
    expect(SRC).not.toMatch(/useState/)
  })

  it('patches live numbers into the cache without counting as a read', () => {
    expect(SRC).toMatch(/queryClient\.setQueryData<PoolDetailData>\(/)
    expect(SRC).toMatch(/\{ updatedAt: queryClient\.getQueryState\(key\)\?\.dataUpdatedAt \}/)
    expect(SRC).toMatch(/if \(active\) refetchUnlessNewer\(queryClient, key, heardAt\);/)
  })
})

describe('the member list', () => {
  const SRC = read('lib', 'useMemberRoster.ts')

  it('shares one re-read when several copies regain focus or hear a change', () => {
    expect(SRC).toMatch(/\{ cancelRefetch: false \}/)
    expect(SRC).toMatch(/refetchUnlessNewer\(queryClient, rosterQueryKey\(poolId\), heardAt\)/)
  })
})
