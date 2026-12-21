// =============================================================
// A card from `/api/me/pool-cards` -> the app's PoolSummary (item 9, step 5).
// =============================================================
// The route decides nearly everything. What the phone still decides is tested
// here: the initials, "needs predictions" (this app's rule, unchanged), and the
// default order.

import { describe, expect, it } from 'vitest';

import type { PoolCardWire } from '../api';
import { initialsOf, sortPools, toPoolSummary } from '../poolSummary';

const wire = (extra: Partial<PoolCardWire> = {}): PoolCardWire => ({
  poolId: 'p1',
  poolName: 'Office',
  poolCode: 'ABC',
  predictionMode: 'full_tournament',
  leagueMode: null,
  brandName: null,
  brandEmoji: null,
  brandColor: null,
  brandLogoUrl: null,
  status: 'open',
  predictionDeadline: null,
  tournamentId: 'wc',
  externalLeagueId: 1,
  isPrivate: false,
  role: 'member',
  joinedAt: '2026-05-01T00:00:00Z',
  memberCount: 4,
  members: [{ userId: 'u1', fullName: 'Ana Maria Bell', avatarBuild: null, avatarColour: null }],
  currentRank: 2,
  totalPoints: 100,
  level: { number: 3, name: 'Tactician' },
  totalEntries: 4,
  hasScoringStarted: true,
  hasSubmittedPredictions: true,
  entryCount: 1,
  bestEntrySubmitted: true,
  openRoundUnsubmitted: false,
  leagueHasSubmitted: null,
  picksDue: true,
  predictionsCompleted: 10,
  predictionsTotal: 104,
  isSingleDecision: false,
  league: null,
  formResults: ['exact'],
  accuracyStats: null,
  unreadBanterCount: 0,
  ...extra,
});

describe('toPoolSummary', () => {
  it('passes the decided fields through and adds initials', () => {
    const p = toPoolSummary(wire());
    expect(p.totalPoints).toBe(100);
    expect(p.level).toEqual({ number: 3, name: 'Tactician' });
    expect(p.members).toEqual([{ userId: 'u1', initials: 'AB', avatarBuild: null, avatarColour: null }]);
  });

  it('a World Cup pool needs picks when the card\'s entry has not submitted — not "any entry"', () => {
    expect(toPoolSummary(wire({ hasSubmittedPredictions: true, bestEntrySubmitted: false, entryCount: 2 })).needsPredictions).toBe(true);
    expect(toPoolSummary(wire({ bestEntrySubmitted: true })).needsPredictions).toBe(false);
  });

  it('a progressive pool needs picks when an open round is unsubmitted', () => {
    const prog = { predictionMode: 'progressive', bestEntrySubmitted: true };
    expect(toPoolSummary(wire({ ...prog, openRoundUnsubmitted: true })).needsPredictions).toBe(true);
    expect(toPoolSummary(wire({ ...prog, openRoundUnsubmitted: false })).needsPredictions).toBe(false);
  });

  it("a league pool takes the server's answer for the open matchweek", () => {
    const league = { predictionMode: 'league_pickem', bestEntrySubmitted: false };
    expect(toPoolSummary(wire({ ...league, leagueHasSubmitted: true })).needsPredictions).toBe(false);
    expect(toPoolSummary(wire({ ...league, leagueHasSubmitted: false })).needsPredictions).toBe(true);
  });

  it('no entries, nothing to pick', () => {
    expect(toPoolSummary(wire({ entryCount: 0, bestEntrySubmitted: false })).needsPredictions).toBe(false);
  });
});

describe('initialsOf', () => {
  it.each([
    ['Ana Maria Bell', 'AB'],
    ['ana', 'AN'],
    [null, '?'],
    ['', '?'],
  ])('%s -> %s', (name, out) => expect(initialsOf(name)).toBe(out));
});

describe('sortPools — the one order (lib/poolOrder.ts)', () => {
  it('picks wanted first, then name; a designed pool gets no place of its own; finished last', () => {
    const pools = [
      toPoolSummary(wire({ poolId: 'b', poolName: 'B', totalPoints: 5 })),
      toPoolSummary(wire({ poolId: 'a', poolName: 'A', totalPoints: 5 })),
      toPoolSummary(wire({ poolId: 'done', poolName: 'D', status: 'completed', brandName: 'Acme' })),
      toPoolSummary(wire({ poolId: 'todo', poolName: 'T', entryCount: 1, bestEntrySubmitted: false, picksDue: true })),
      toPoolSummary(wire({ poolId: 'brand', poolName: 'Q', brandName: 'Acme' })),
    ];
    expect(sortPools(pools).map((p) => p.poolId)).toEqual(['todo', 'a', 'b', 'brand', 'done']);
  });
});
