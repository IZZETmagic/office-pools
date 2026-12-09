// storedMemberLevels — Banter's levels and badges from what the scoring path stored, for a
// World Cup pool (recommendation 4, step 3). Pinned: the level is the leaderboard's (floored
// by the high-water mark, named the same way); badges are the current set PLUS every badge
// ever unlocked — the Form tab's and the app's rule — except Top Dog, which means "#1 now";
// newest unlock first, with unlock times for Banter's lines; the best entry speaks for a
// member; no stored row means Rookie on 0. And Banter's "unlocked a badge" / "hot streak"
// lines are dated by those unlock times.

import { describe, expect, it } from 'vitest'
import { storedMemberLevels } from '../memberLevels'
import { generateSystemEvents } from '../helpers'
import type { EntryStatsData, MemberData } from '../../types'

const member = (userId: string, entries: Array<{ entry_id: string; total_points: number; current_rank?: number }>) =>
  ({
    user_id: userId, member_id: `m-${userId}`, role: 'member',
    users: { username: userId, full_name: userId.toUpperCase() },
    entries: entries.map((e) => ({ ...e, current_rank: e.current_rank ?? 5, predictions_submitted_at: null })),
  }) as unknown as MemberData

const stats = (entry_id: string, over: Partial<EntryStatsData> = {}) =>
  ({
    entry_id, total_xp: 3200, current_level: 6, highest_level_reached: 6,
    earned_badge_ids: [], last_five: [], current_streak: { type: 'none', length: 0 },
    hit_rate: 0, exact_count: 0, total_completed: 0, contrarian_wins: 0, crowd_agreement_pct: 0,
    ...over,
  }) as EntryStatsData

const unlocks = (entry: string, rows: Record<string, string>) => new Map([[entry, new Map(Object.entries(rows))]])

describe('storedMemberLevels', () => {
  it("uses the leaderboard's level — floored by the high-water mark — and its XP", () => {
    const m = storedMemberLevels([member('mia', [{ entry_id: 'e1', total_points: 10 }])],
      [stats('e1', { current_level: 5, highest_level_reached: 7, total_xp: 2900 })], new Map())
    expect(m.get('mia')).toMatchObject({ level: 7, level_name: 'Scout', total_xp: 2900 })
  })

  it('shows the current set plus every badge ever unlocked, newest first, with times', () => {
    const m = storedMemberLevels([member('mia', [{ entry_id: 'e1', total_points: 10 }])],
      [stats('e1', { earned_badge_ids: ['dark_horse', 'oracle'] })],
      unlocks('e1', { oracle: '2026-06-20T20:00:00Z', dark_horse: '2026-07-02T20:00:00Z', legend: '2026-07-12T23:33:00Z' }))
    const level = m.get('mia')!
    expect(level.badges.map((b) => b.id)).toEqual(['legend', 'dark_horse', 'oracle'])
    expect(level.badgeUnlockedAt).toMatchObject({ dark_horse: '2026-07-02T20:00:00Z' })
  })

  it('shows Top Dog only while it is in the current set', () => {
    const was = storedMemberLevels([member('mia', [{ entry_id: 'e1', total_points: 10 }])],
      [stats('e1', { earned_badge_ids: [] })], unlocks('e1', { top_dog: '2026-07-01T00:00:00Z' }))
    expect(was.get('mia')!.badges.map((b) => b.id)).toEqual([])
    const is = storedMemberLevels([member('mia', [{ entry_id: 'e1', total_points: 10 }])],
      [stats('e1', { earned_badge_ids: ['top_dog'] })], unlocks('e1', { top_dog: '2026-07-01T00:00:00Z' }))
    expect(is.get('mia')!.badges.map((b) => b.id)).toEqual(['top_dog'])
  })

  it("speaks for a member's best entry", () => {
    const m = storedMemberLevels(
      [member('mia', [{ entry_id: 'weak', total_points: 3 }, { entry_id: 'best', total_points: 40, current_rank: 1 }])],
      [stats('weak', { total_xp: 100, current_level: 1, highest_level_reached: 1 }), stats('best')], new Map())
    expect(m.get('mia')).toMatchObject({ level: 6, total_xp: 3200, current_rank: 1 })
  })

  it('makes a member with no stored row, or no entry, a Rookie on 0', () => {
    const m = storedMemberLevels(
      [member('new', [{ entry_id: 'e9', total_points: 0 }]), member('none', [])], [], new Map())
    expect(m.get('new')).toMatchObject({ level: 1, level_name: 'Rookie', total_xp: 0, badges: [] })
    expect(m.get('none')).toMatchObject({ level: 1, badges: [] })
  })
})

describe("Banter's badge lines from stored levels", () => {
  it('dates a badge unlock and a hot streak by the unlock time', () => {
    const members = [member('mia', [{ entry_id: 'e1', total_points: 10 }])]
    const levels = storedMemberLevels(members, [stats('e1', { earned_badge_ids: ['on_fire'] })],
      unlocks('e1', { on_fire: '2026-07-04T21:00:00Z' }))
    const events = generateSystemEvents([], members, levels)
    expect(events.find((e) => e.event_type === 'badge_unlock')).toMatchObject({ timestamp: '2026-07-04T21:00:00Z' })
    expect(events.find((e) => e.event_type === 'streak_alert')).toMatchObject({ timestamp: '2026-07-04T21:00:00Z' })
  })
})
