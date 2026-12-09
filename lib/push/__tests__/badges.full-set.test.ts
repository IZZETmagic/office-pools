// =============================================================
// badges.ts — the stored badge set is the FULL set; a badge is announced once
// =============================================================
// 2026-12-09. See drafts/2026-12-09_store_the_full_badge_set_plan.md.
//
// THE BUG: earned_badge_ids held only the slim set this file re-derives for
// pushes — never Dark Horse (2,295 World Cup entries earned it), and Legend
// left from the old XP formula on 445 entries below Level 10. Storing the full
// set naively would then have announced Dark Horse to 2,295 people at the next
// recalculation, so a badge is announced only the first time it is ever
// unlocked (no badge_unlocks row) — and the catch-up records those first.
//
// THE CONTRACT:
//   · earned_badge_ids = what the XP calculation awards, + Top Dog by the slim
//     rule; the slim set only when the XP calculation is unavailable;
//   · a badge already in badge_unlocks is never pushed again;
//   · a genuinely new badge is pushed once.

import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({
  analytics: [] as Array<Record<string, unknown>>,
  snapshotBadges: [] as string[],
  unlocked: [] as string[],
  upserts: [] as Array<{ table: string; payload: any }>,
  pushes: [] as Array<{ title: string }>,
}))

vi.mock('@/lib/scoring/prodScoringFlag', () => ({ isProdScoringEnabled: vi.fn().mockResolvedValue(true) }))
vi.mock('../apns', () => ({
  sendPushToUser: vi.fn(async (_user: string, payload: { title: string }) => { h.pushes.push(payload) }),
}))
vi.mock('@/lib/analytics/entryAnalytics', () => ({
  computePoolEntryAnalytics: vi.fn(async () => h.analytics),
}))
vi.mock('@/lib/supabase/server', () => {
  const rowsFor = (table: string) => {
    switch (table) {
      case 'pools': return { pool_id: 'pool-1', pool_name: 'Test Pool', tournament_id: 'tour-1' }
      case 'pool_members': return [{ member_id: 'member-1', user_id: 'user-1' }]
      case 'pool_entries': return [{ entry_id: 'entry-1', entry_name: 'Entry One', member_id: 'member-1', current_rank: 3 }]
      case 'matches': return [
        { match_id: 'm1', match_number: 1, stage: 'group', group_letter: 'A', is_completed: true },
        { match_id: 'm2', match_number: 2, stage: 'group', group_letter: 'A', is_completed: true },
      ]
      case 'match_scores': return [
        { match_id: 'm1', match_number: 1, stage: 'group', score_type: 'exact', total_points: 10 },
        { match_id: 'm2', match_number: 2, stage: 'group', score_type: 'exact', total_points: 10 },
      ]
      case 'entry_xp_state': return { current_level: 3, earned_badge_ids: h.snapshotBadges, seeded: true }
      case 'badge_unlocks': return h.unlocked.map((badge_id) => ({ badge_id }))
      default: return []
    }
  }
  const makeChain = (table: string) => {
    const chain: any = {
      select: () => chain, eq: () => chain, in: () => chain, order: () => chain,
      single: () => Promise.resolve({ data: rowsFor(table), error: null }),
      maybeSingle: () => Promise.resolve({ data: rowsFor(table), error: null }),
      insert: () => Promise.resolve({ data: null, error: null }),
      upsert: (payload: any) => { h.upserts.push({ table, payload }); return Promise.resolve({ data: null, error: null }) },
      then: (resolve: any) => Promise.resolve({ data: rowsFor(table), error: null, count: 2 }).then(resolve),
    }
    return chain
  }
  return { createAdminClient: () => ({ from: (table: string) => makeChain(table) }) }
})

import { detectAndPushBadgesForPool } from '../badges'
import { badgesToAnnounce, storedBadgeIds } from '@/lib/badges/rules'

const analyticsRow = (badges: Array<{ id: string; earnedAt?: number }> | undefined) => ({
  entry_id: 'entry-1', total_xp: 900, current_level: 3, highest_level_reached: 3,
  last_five: ['exact', 'exact', 'no_pick', 'no_pick', 'no_pick'], current_streak: { type: 'hot', length: 2 },
  hit_rate: 100, total_completed: 2, exact_count: 2, contrarian_wins: 1, crowd_agreement_pct: 50,
  analytics_updated_at: '2026-12-09T00:00:00.000Z',
  xp_events: { match: [{ n: 1, xp: 120, tier: 'exact' }], bonus: [] },
  ...(badges ? { earned_badges: badges } : {}),
})
const stored = () => h.upserts.find((u) => u.table === 'entry_xp_state')!.payload.earned_badge_ids as string[]

beforeEach(() => {
  h.analytics = [analyticsRow([{ id: 'sharpshooter' }, { id: 'dark_horse', earnedAt: 2 }])]
  h.snapshotBadges = ['sharpshooter']
  h.unlocked = ['sharpshooter']
  h.upserts.length = 0
  h.pushes.length = 0
})

describe('what is stored', () => {
  it('stores the full set the XP calculation awards — Dark Horse included', async () => {
    await detectAndPushBadgesForPool('pool-1')
    expect(stored().sort()).toEqual(['dark_horse', 'sharpshooter'])
  })

  it('falls back to the slim set when the XP calculation gave no badges', async () => {
    h.analytics = [analyticsRow(undefined)]
    await detectAndPushBadgesForPool('pool-1')
    // The slim rules see two exact results (sharpshooter) — and can never award
    // dark_horse, which is the whole reason the full set exists.
    expect(stored()).toContain('sharpshooter')
    expect(stored()).not.toContain('dark_horse')
  })

  it('keeps Top Dog on the slim rule, which the full set never awards', () => {
    expect(storedBadgeIds(['oracle'], ['oracle', 'top_dog']).sort()).toEqual(['oracle', 'top_dog'])
    expect(storedBadgeIds(['oracle'], ['oracle'])).toEqual(['oracle'])
    expect(storedBadgeIds(null, ['sharpshooter', 'top_dog'])).toEqual(['sharpshooter', 'top_dog'])
  })

  it('drops a badge the full set no longer awards (a stale Legend)', () => {
    expect(storedBadgeIds(['oracle'], ['oracle', 'legend'])).toEqual(['oracle'])
  })
})

describe('the XP events (migration 201)', () => {
  it('stores the XP events with the analytics row, for the Activity feed', async () => {
    await detectAndPushBadgesForPool('pool-1')
    expect(h.upserts.find((u) => u.table === 'entry_xp_state')!.payload.xp_events)
      .toEqual({ match: [{ n: 1, xp: 120, tier: 'exact' }], bonus: [] })
  })
})

describe('what is announced', () => {
  it('stays silent about a badge already unlocked once — the catch-up case', async () => {
    h.unlocked = ['sharpshooter', 'dark_horse']
    await detectAndPushBadgesForPool('pool-1')
    expect(h.pushes).toEqual([])
  })

  it('announces a genuinely new badge, once', async () => {
    await detectAndPushBadgesForPool('pool-1')
    expect(h.pushes.map((p) => p.title)).toEqual(['🐴 Dark Horse unlocked!'])
  })

  it('does not announce a badge that dropped out of the snapshot and came back', () => {
    expect(badgesToAnnounce({ earned: ['oracle'], previous: [], everUnlocked: new Set(['oracle']) })).toEqual([])
    expect(badgesToAnnounce({ earned: ['oracle', 'on_fire'], previous: ['oracle'], everUnlocked: new Set(['oracle']) }))
      .toEqual(['on_fire'])
  })
})
