// The app's Profile hub (mobile/app/(tabs)/profile.tsx), item 9 step 8 follow-ups. Pinned:
//   - its Pools count is every NON-ARCHIVED pool, finished ones included (Ryan, 2026-12-13: "All
//     non-archived"), the same set the website Profile counts — `allPools`, never the active-only
//     `pools`;
//   - the archived pools are read once: `usePodium` takes the caller's list instead of reading its own.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const MOBILE = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(MOBILE, ...p), 'utf8')

describe('the app Profile hub', () => {
  const HUB = read('app', '(tabs)', 'profile.tsx')
  const PODIUM = read('lib', 'usePodium.ts')

  it('counts non-archived pools, finished ones included', () => {
    expect(HUB).toMatch(/const pools = useMemo\(\(\) => data\?\.allPools \?\? \[\], \[data\?\.allPools\]\)/)
    expect(HUB).not.toMatch(/data\?\.pools \?\? \[\]/)
  })

  it('reads the archived pools once, and hands them to usePodium', () => {
    expect(HUB.match(/useArchivedPools\(\)/g) ?? []).toHaveLength(1)
    expect(HUB).toMatch(/usePodium\(archived\)/)
    // A type import of the row shape is fine; the hook itself must not be imported.
    expect(PODIUM).not.toMatch(/import \{[^}]*\buseArchivedPools\b[^}]*\}/)
  })
})
