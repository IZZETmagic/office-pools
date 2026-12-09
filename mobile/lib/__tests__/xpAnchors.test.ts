// xpAnchors — which entries the app's Activity feed asks `/analytics` for XP.
// Pinned: every World Cup entry, with the context its XP and badge rows need; no league entry
// (the route has no league branch and always answers one with zero XP — 85 of this season's
// players' 106 entries, measured 9 Dec 2026); a membership with no pool row is skipped.
// Recommendation 5, step 1.

import { describe, expect, it } from 'vitest'
import { xpAnchors, type XpAnchorMembership } from '../xpAnchors'

const entry = (id: string) => ({
  entry_id: id, entry_name: `Entry ${id}`, predictions_submitted_at: '2026-06-01T00:00:00Z', created_at: '2026-05-20T00:00:00Z',
})
const membership = (poolId: string, league: boolean, ids: string[]): XpAnchorMembership => ({
  joined_at: '2026-05-19T00:00:00Z',
  pools: { pool_id: poolId, pool_name: `Pool ${poolId}`, tournament_id: league ? 'placeholder' : 'wc-2026', league_season_id: league ? 'pl-2026' : null },
  pool_entries: ids.map(entry),
})

describe('xpAnchors', () => {
  it('asks about every World Cup entry, carrying what its rows need', () => {
    const anchors = xpAnchors([membership('wc1', false, ['a', 'b'])])
    expect(anchors.map((a) => a.entryId)).toEqual(['a', 'b'])
    expect(anchors[0]).toEqual({
      poolId: 'wc1', entryId: 'a', entryName: 'Entry a', poolName: 'Pool wc1', tournamentId: 'wc-2026',
      predictionsSubmittedAt: '2026-06-01T00:00:00Z', entryCreatedAt: '2026-05-20T00:00:00Z', joinedAt: '2026-05-19T00:00:00Z',
    })
  })

  it('never asks about a league entry', () => {
    const anchors = xpAnchors([
      membership('pl', true, ['l1', 'l2', 'l3']),
      membership('wc1', false, ['w1']),
      membership('laliga', true, ['l4']),
    ])
    expect(anchors.map((a) => a.entryId)).toEqual(['w1'])
  })

  it('asks about nothing for a league-only member', () => {
    expect(xpAnchors([membership('pl', true, ['l1'])])).toEqual([])
  })

  it('skips a membership whose pool row did not come back', () => {
    expect(xpAnchors([{ joined_at: '2026-05-19T00:00:00Z', pools: null, pool_entries: [entry('x')] }])).toEqual([])
  })
})
