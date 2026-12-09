// The Activity feed's XP rows, served from stored data (recommendation 5, step 2).
// Pinned: the same ids, titles, icons and metadata the phone built (mobile/lib/useActivity.ts,
// appendXPEvents), so the feed, its cache and its keys are unchanged; a row is dated by the match
// that paid it and dropped when that match has no completion time; a badge row uses a REAL unlock
// time, but the 12 July backfill timestamp is not real, so such a badge keeps the phone's dating
// (the tournament's last completed match); badges are the stored set plus every unlock, Top Dog
// only while held; league entries have no rows; and the whole answer is withheld (null) while any
// World Cup entry's events are not stored, so the app builds them itself.

import { describe, expect, it } from 'vitest'
import { buildXpRows, readXpItems, type XpRowEntry } from '../xpRows'
import { toXpEvents } from '../xpEvents'
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'

const times = new Map([
  ['wc:1', '2026-06-12T21:00:00Z'],
  ['wc:7', '2026-06-15T21:00:00Z'],
  ['wc:104', '2026-07-19T21:00:00Z'],
])
const entry = (over: Partial<XpRowEntry> = {}): XpRowEntry => ({
  entryId: 'e1', entryName: 'Mia 1', poolId: 'p1', poolName: 'Office', tournamentId: 'wc',
  predictionsSubmittedAt: '2026-06-01T00:00:00Z', entryCreatedAt: '2026-05-30T00:00:00Z', joinedAt: '2026-05-29T00:00:00Z',
  events: { match: [], bonus: [] }, badges: [], ...over,
})

describe('buildXpRows — the phone\'s rows, from stored events', () => {
  it('makes a match row exactly as the phone did', () => {
    const [row] = buildXpRows([entry({ events: { match: [{ n: 7, xp: 120, tier: 'exact' }], bonus: [] } })], times)
    expect(row).toEqual({
      activity_id: 'xp_gain-e1-match-7', pool_id: 'p1', activity_type: 'xp_gain',
      title: '+120 XP — Match 7', body: 'Mia 1 · Office', icon: 'chart.line.uptrend.xyaxis', color_key: 'success',
      metadata: { pool_name: 'Office', entry_name: 'Mia 1', xp_delta: 120, source: 'match', label: 'Match 7 · exact', match_number: 7 },
      is_read: true, created_at: '2026-06-15T21:00:00Z', link: { pathname: '/pool/[id]', params: { id: 'p1' } },
    })
  })

  it('makes a bonus row, and drops one whose match has no completion time', () => {
    const rows = buildXpRows([entry({ events: { match: [{ n: 50, xp: 80, tier: 'winner' }], bonus: [
      { type: 'streak', label: '3 in a row', xp: 50, n: 7 },
      { type: 'season', label: 'No match', xp: 25, n: null },
    ] } })], times)
    expect(rows.map((r) => r.activity_id)).toEqual(['xp_gain-e1-bonus-streak-7'])
    expect(rows[0]).toMatchObject({ title: '+50 XP bonus — 3 in a row', icon: 'sparkles', color_key: 'accent',
      metadata: { source: 'bonus', label: '3 in a row', match_number: 7 } })
  })

  it('dates a badge by its real unlock time', () => {
    const [row] = buildXpRows([entry({ badges: [{ id: 'dark_horse', unlockedAt: '2026-06-15T21:00:00Z' }] })], times)
    expect(row).toMatchObject({ activity_id: 'xp_gain-e1-badge-dark_horse', title: 'Dark Horse badge — +60 XP',
      icon: 'rosette', created_at: '2026-06-15T21:00:00Z', metadata: { source: 'badge', label: 'Dark Horse', xp_delta: 60 } })
  })

  it('does not trust the 12 July backfill time — it keeps the phone\'s date', () => {
    const [row] = buildXpRows([entry({ badges: [{ id: 'oracle', unlockedAt: '2026-07-12T23:33:35.501852+00:00' }] })], times)
    expect(row.created_at).toBe('2026-07-19T21:00:00Z')
  })

  it('falls back to the entry\'s own dates when the tournament has no completed match', () => {
    const [row] = buildXpRows([entry({ tournamentId: 'none', badges: [{ id: 'oracle', unlockedAt: null }] })], times)
    expect(row.created_at).toBe('2026-06-01T00:00:00Z')
  })

  it('skips events and badges that paid no XP', () => {
    expect(buildXpRows([entry({ events: { match: [{ n: 1, xp: 0, tier: 'miss' }], bonus: [] }, badges: [{ id: 'nope', unlockedAt: null }] })], times)).toEqual([])
  })
})

describe('toXpEvents', () => {
  it('keeps only events that paid XP', () => {
    expect(toXpEvents(
      [{ matchId: 'm1', matchNumber: 1, stage: 'group', matchDate: '', tier: 'exact', baseXP: 100, multiplier: 1, multipliedXP: 100 },
       { matchId: 'm2', matchNumber: 2, stage: 'group', matchDate: '', tier: 'miss', baseXP: 0, multiplier: 1, multipliedXP: 0 }] as never,
      [{ type: 'streak', label: 'Hot', emoji: '🔥', xp: 50, matchNumber: 1 }, { type: 'x', label: 'none', emoji: '', xp: 0 }],
    )).toEqual({ match: [{ n: 1, xp: 100, tier: 'exact' }], bonus: [{ type: 'streak', label: 'Hot', xp: 50, n: 1 }] })
  })
})

describe('readXpItems — from the database', () => {
  const memberships = [
    { joined_at: '2026-05-29T00:00:00Z', pools: { pool_id: 'p1', pool_name: 'Office', tournament_id: 'wc', league_season_id: null },
      pool_entries: [{ entry_id: 'e1', entry_name: 'Mia 1', predictions_submitted_at: null, created_at: '2026-05-30T00:00:00Z' }] },
    { joined_at: '2026-08-01T00:00:00Z', pools: { pool_id: 'pl', pool_name: 'Prem', tournament_id: 'placeholder', league_season_id: 's1' },
      pool_entries: [{ entry_id: 'l1', entry_name: 'Mia', predictions_submitted_at: null, created_at: '2026-08-01T00:00:00Z' }] },
  ]
  const db = (events: unknown) => fakeDb({
    entry_xp_state: [{ entry_id: 'e1', xp_events: events, earned_badge_ids: ['dark_horse'], total_xp: 420 }],
    badge_unlocks: [
      { entry_id: 'e1', badge_id: 'dark_horse', unlocked_at: '2026-06-15T21:00:00Z' },
      { entry_id: 'e1', badge_id: 'top_dog', unlocked_at: '2026-06-20T21:00:00Z' },
      { entry_id: 'e1', badge_id: 'legend', unlocked_at: '2026-07-12T23:33:35Z' },
    ],
    matches: [
      { tournament_id: 'wc', match_number: 7, match_date: '2026-06-15T19:00:00Z', completed_at: '2026-06-15T21:00:00Z', is_completed: true },
      { tournament_id: 'wc', match_number: 104, match_date: '2026-07-19T19:00:00Z', completed_at: '2026-07-19T21:00:00Z', is_completed: true },
    ],
  }).client as never

  it('serves a World Cup entry\'s rows — stored set plus unlocks, Top Dog only while held — and none for a league entry', async () => {
    const rows = await readXpItems(db({ match: [{ n: 7, xp: 120, tier: 'exact' }], bonus: [] }), memberships)
    expect(rows!.map((r) => r.activity_id).sort()).toEqual([
      'xp_gain-e1-badge-dark_horse', 'xp_gain-e1-badge-legend', 'xp_gain-e1-match-7',
    ])
  })

  it('withholds everything while an entry\'s events are not stored, so the app builds them', async () => {
    expect(await readXpItems(db(null), memberships)).toBeNull()
  })

  it('counts a zero-XP entry without events (no picks, or a bracket) as having none, not as not-yet-stored', async () => {
    const withZero = [
      ...memberships,
      { joined_at: '2026-06-01T00:00:00Z', pools: { pool_id: 'p2', pool_name: 'Brackets', tournament_id: 'wc', league_season_id: null },
        pool_entries: [{ entry_id: 'e2', entry_name: 'Mia 2', predictions_submitted_at: null, created_at: '2026-06-01T00:00:00Z' }] },
    ]
    const client = fakeDb({
      entry_xp_state: [
        { entry_id: 'e1', xp_events: { match: [{ n: 7, xp: 120, tier: 'exact' }], bonus: [] }, earned_badge_ids: [], total_xp: 120 },
        { entry_id: 'e2', xp_events: null, earned_badge_ids: [], total_xp: 0 },
      ],
      badge_unlocks: [],
      matches: [{ tournament_id: 'wc', match_number: 7, match_date: '2026-06-15T19:00:00Z', completed_at: '2026-06-15T21:00:00Z', is_completed: true }],
    }).client as never
    const rows = await readXpItems(client, withZero)
    expect(rows!.map((r) => r.activity_id)).toEqual(['xp_gain-e1-match-7'])

    // …but an entry that HAS XP and no events still withholds the lot.
    const stale = fakeDb({
      entry_xp_state: [
        { entry_id: 'e1', xp_events: { match: [], bonus: [] }, earned_badge_ids: [], total_xp: 0 },
        { entry_id: 'e2', xp_events: null, earned_badge_ids: [], total_xp: 30 },
      ],
      badge_unlocks: [],
      matches: [],
    }).client as never
    expect(await readXpItems(stale, withZero)).toBeNull()
  })
})
