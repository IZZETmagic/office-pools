// The Trophy Room on the website must say what the Trophy Room in the app says (Profile hub step 4,
// 2026-12-19). The app keeps its own copy of the rules (mobile/lib/profileHub.ts); this runs both
// over the same rows — Top Dog, one badge in several pools, missing names and dates, every podium
// edge (LMS, 1st of 1, 3rd of 3, live pools, archived) — and fails if they ever differ.

import { describe, expect, it } from 'vitest'

import {
  badgeSource as appSource,
  earnedIn as appEarnedIn,
  formatBadgeName as appName,
  podiumFinishes as appPodium,
  tallyBadges as appTally,
  trophyTeaser as appTeaser,
} from '@/mobile/lib/profileHub'

import { trophyTeaser } from '../doors'
import { badgeSource, earnedIn, formatBadgeName, podiumFinishes, tallyBadges, type BadgeUnlockRow, type PodiumPoolInput } from '../trophies'

const ROWS: BadgeUnlockRow[] = [
  { badgeId: 'oracle', poolId: 'a', poolName: 'Football Daddies', unlockedAt: '2026-07-01T10:00:00Z', entryName: 'The B Team' },
  { badgeId: 'oracle', poolId: 'b', poolName: 'The Road To Glory', unlockedAt: '2026-07-03T10:00:00Z', entryName: 'IZZETmagic' },
  { badgeId: 'oracle', poolId: 'a', poolName: 'Football Daddies', unlockedAt: '2026-06-20T10:00:00Z', entryName: 'The A Team' },
  { badgeId: 'top_dog', poolId: 'a', poolName: 'Football Daddies', unlockedAt: '2026-07-04T10:00:00Z' },
  { badgeId: 'lightning_rod', poolId: 'b', poolName: null, unlockedAt: null },
  { badgeId: 'bp_world_map', poolId: 'c', poolName: 'Bracket Night', unlockedAt: '2026-07-10T10:00:00Z' },
  { badgeId: 'stadium_regular', poolId: 'a', poolName: 'Football Daddies' },
]

const pool = (over: Partial<PodiumPoolInput> & Pick<PodiumPoolInput, 'poolId' | 'poolName'>): PodiumPoolInput => ({
  status: 'completed',
  leagueMode: null,
  currentRank: 1,
  totalEntries: 6,
  memberCount: 6,
  ...over,
})
const POOLS: PodiumPoolInput[] = [
  pool({ poolId: 'w1', poolName: 'Football Daddies', currentRank: 2, totalEntries: 3 }),
  pool({ poolId: 'w2', poolName: 'Net Asset Value', currentRank: 2 }),
  pool({ poolId: 'w3', poolName: 'Bracket Night', currentRank: 1, totalEntries: 4 }),
  pool({ poolId: 'solo', poolName: 'Alone', currentRank: 1, totalEntries: 1, memberCount: 1 }),
  pool({ poolId: 'last', poolName: 'Three of three', currentRank: 3, totalEntries: 3 }),
  pool({ poolId: 'live', poolName: 'Still going', status: 'open', currentRank: 1 }),
  pool({ poolId: 'lms', poolName: 'Last Man', leagueMode: 'last_man_standing', currentRank: 1 }),
  pool({ poolId: 'arch', poolName: 'Archived', currentRank: 1 }),
  pool({ poolId: 'fallback', poolName: 'No entries count', currentRank: 3, totalEntries: 0, memberCount: 8 }),
  pool({ poolId: 'seventh', poolName: 'The Road To Glory', currentRank: 7, totalEntries: 42 }),
]
const ARCHIVED = new Set(['arch'])

describe('Trophy Room: the website and the app agree', () => {
  it('tally the same badges, counts, pools and unlock order', () => {
    expect(tallyBadges(ROWS)).toEqual(appTally(ROWS))
  })

  it('name each badge and say where it came from the same way', () => {
    for (const t of tallyBadges(ROWS)) {
      expect(formatBadgeName(t.id)).toBe(appName(t.id))
      expect(badgeSource(t)).toBe(appSource(t))
    }
  })

  it("list the same pools in a badge's sheet", () => {
    for (const t of tallyBadges(ROWS)) {
      expect(earnedIn(t)).toEqual(appEarnedIn(t))
    }
  })

  it('count the same podium finishes', () => {
    expect(podiumFinishes(POOLS, ARCHIVED)).toEqual(appPodium(POOLS, ARCHIVED))
  })

  it('word the tile the same with titles', () => {
    for (const [badges, titles] of [[33, 0], [33, 1], [33, 2], [0, 1], [null, 1]] as const) {
      expect(trophyTeaser(badges, titles)).toBe(appTeaser(badges, titles))
    }
  })
})

describe('what the Trophy Room shows (on its own terms)', () => {
  it('Top Dog is not a trophy; one badge in two pools says "2 pools"', () => {
    const t = tallyBadges(ROWS)
    expect(t.some((b) => b.id === 'top_dog')).toBe(false)
    const oracle = t.find((b) => b.id === 'oracle')!
    expect(oracle.count).toBe(3)
    expect(badgeSource(oracle)).toBe('2 pools')
    expect(oracle.unlocks.map((u) => u.unlockedAt)).toEqual(['2026-07-03T10:00:00Z', '2026-07-01T10:00:00Z', '2026-06-20T10:00:00Z'])
  })

  it("a badge's sheet: one row per pool, newest first, entries named only when there are two", () => {
    const oracle = tallyBadges(ROWS).find((b) => b.id === 'oracle')!
    expect(earnedIn(oracle)).toEqual([
      { poolId: 'b', poolName: 'The Road To Glory', unlockedAt: '2026-07-03T10:00:00Z', entryNames: [] },
      { poolId: 'a', poolName: 'Football Daddies', unlockedAt: '2026-07-01T10:00:00Z', entryNames: ['The A Team', 'The B Team'] },
    ])
    const rod = tallyBadges(ROWS).find((b) => b.id === 'lightning_rod')!
    expect(earnedIn(rod)).toEqual([{ poolId: 'b', poolName: null, unlockedAt: null, entryNames: [] }])
  })

  it('no title for 1st of 1, 3rd of 3, a live pool, Last Man Standing or an archived pool', () => {
    const p = podiumFinishes(POOLS, ARCHIVED)
    expect(p.finishes.map((f) => f.poolId)).toEqual(['w3', 'w1', 'w2', 'fallback'])
    expect([p.first, p.second, p.third]).toEqual([1, 2, 1])
  })
})
