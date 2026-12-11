// =============================================================
// Item 9, step 3: Last Man Standing shows no rank anywhere.
// =============================================================
// LMS has no rank: survival is binary. The engine still writes `final_rank`
// for every LMS entry (in entry-id order), so any surface that reads it ranks
// players by accident. Two leaks were found:
//   1. the website's pool read copied `final_rank` back onto LMS entries after
//      `readEntryScoring` had nulled it, which fed the admin member list, the
//      Banter sidebar's leaderboard, member levels and "Drop Standings";
//   2. "Drop Standings" / "Share standings" had no game check on web or app.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { hasStandings } from '@/lib/leagueModeInfo'
import { hasStandings as appHasStandings } from '../../mobile/lib/leagueStandings'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

describe('hasStandings', () => {
  it.each([
    [null, true],
    [undefined, true],
    ['pickem', true],
    ['showdown', true],
    ['table', true],
    ['last_man_standing', false],
  ] as const)('%s → %s, on web and app alike', (mode, expected) => {
    expect(hasStandings(mode)).toBe(expected)
    expect(appHasStandings(mode)).toBe(expected)
  })
})

describe('the website pool read leaves an LMS rank null', () => {
  const POOL_DATA = read('lib', 'poolData.ts')

  // Step 3 skipped the restore for LMS; step 6 removed it. `readEntryScoring`'s
  // league arm is the one place a league rank is read, so a second read of
  // `league_entry_totals` here could only ever put an LMS rank back.
  it('has no second league rank read to put an LMS rank back', () => {
    expect(POOL_DATA).not.toMatch(/from\(\s*'league_entry_totals'\s*\)/)
    expect(POOL_DATA).not.toMatch(/leagueRanks/)
  })

  it('and the scoring read still nulls it too', () => {
    expect(read('lib', 'scoring', 'readSource.ts')).toMatch(
      /current_rank: lmsPoolIds\.has\(r\.pool_id\) \? null : \(r\.final_rank \?\? null\)/,
    )
  })
})

describe('website Banter offers no standings in Last Man Standing', () => {
  const TAB = read('app', 'pools', '[pool_id]', 'community', 'CommunityTab.tsx')

  it('knows the game', () => {
    expect(read('app', 'pools', '[pool_id]', 'PoolDetail.tsx')).toMatch(/leagueMode=\{pool\.league_mode\}/)
    expect(TAB).toMatch(/const showsStandings = hasStandings\(leagueMode\)/)
  })

  it('hides the empty-chat button, the + menu row and the sidebar leaderboard', () => {
    expect(TAB).toMatch(/\{showsStandings && \(\s+<button\s+onClick=\{handleDropStandings\}/)
    expect(TAB).toMatch(/onDropStandings=\{showsStandings \? handleDropStandings : undefined\}/)
    expect(TAB).toMatch(/showStandings=\{showsStandings\}/)
    expect(read('app', 'pools', '[pool_id]', 'community', 'QuickActions.tsx')).toMatch(
      /\(a\.key !== 'standings' \|\| onDropStandings\)/,
    )
    expect(read('app', 'pools', '[pool_id]', 'community', 'DesktopSidebar.tsx')).toMatch(
      /\{showStandings && \(\s+<LeaderboardSnapshotSection/,
    )
  })

  it('refuses in the handler too', () => {
    expect(TAB).toMatch(/const handleDropStandings = useCallback\(async \(\) => \{\s+if \(!showsStandings\) return/)
  })
})

describe('app Banter offers no standings in Last Man Standing', () => {
  it('the pool screen passes the game to the sheet', () => {
    expect(read('mobile', 'app', 'pool', '[id].tsx')).toMatch(/isAdmin=\{pool\.isAdmin\}\s+leagueMode=\{pool\.leagueMode\}/)
  })

  it('the sheet drops the row and refuses in the handler', () => {
    const SHEET = read('mobile', 'components', 'pool-detail', 'BanterSheet.tsx')
    expect(SHEET).toMatch(/const showsStandings = hasStandings\(leagueMode\);/)
    expect(SHEET).toMatch(/actions=\{quickActions\}/)
    expect(SHEET).not.toMatch(/actions=\{VISIBLE_QUICK_ACTIONS\}/)
    expect(SHEET).toMatch(/key === 'standings'\) \{\s+if \(!showsStandings\) return;/)
  })

  it('the full-screen Banter drops the row and the empty + button', () => {
    const PAGE = read('mobile', 'app', 'pool', '[id]', 'banter.tsx')
    expect(PAGE).toMatch(/const quickActions: QuickAction\[\] = showsStandings/)
    expect(PAGE).toMatch(/onQuickActions=\{quickActions\.length > 0 \? toggleQuickActions : undefined\}/)
    expect(PAGE).toMatch(/if \(key === 'standings' && showsStandings\)/)
  })
})
