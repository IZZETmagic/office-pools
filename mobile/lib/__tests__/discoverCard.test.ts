import { describe, expect, it } from 'vitest';

import {
  discoverCardFacts,
  discoverCells,
  formatCountdown,
  hasGameFacts,
  seasonClocks,
  type CardPool,
  type MatchweekRow,
} from '../discoverCard';

// 2026-10-09 19:45 UTC: Premier League matchweek 6 locks the next morning.
const NOW = new Date('2026-10-09T19:45:00Z');

const rows: MatchweekRow[] = [
  { season_id: 'pl', matchweek_number: 5, lock_at: '2026-10-03T10:30:00Z' },
  { season_id: 'pl', matchweek_number: 7, lock_at: '2026-10-17T10:30:00Z' },
  { season_id: 'pl', matchweek_number: 6, lock_at: '2026-10-10T10:30:00Z' },
  { season_id: 'pl', matchweek_number: 38, lock_at: '2027-05-23T14:00:00Z' },
  { season_id: 'over', matchweek_number: 1, lock_at: '2026-01-01T00:00:00Z' },
];

const league = (over: Partial<CardPool> = {}): CardPool => ({
  predictionMode: 'league_pickem',
  leagueMode: null,
  leagueStartMatchweek: null,
  leagueTableLockAt: null,
  predictionDeadline: '2027-05-30T15:00:00Z',
  ...over,
});

describe('seasonClocks', () => {
  const clocks = seasonClocks(rows, NOW);

  it('the open matchweek is the first whose lock is still ahead — whatever order the rows came in', () => {
    expect(clocks.get('pl')).toMatchObject({ openMatchweek: 6, openLockAt: '2026-10-10T10:30:00Z', total: 38 });
  });

  it('a finished season has no open matchweek', () => {
    expect(clocks.get('over')?.openMatchweek).toBeNull();
  });
});

describe('discoverCardFacts', () => {
  const pl = seasonClocks(rows, NOW).get('pl')!;

  it('a weekly league pool: the open matchweek and its lock', () => {
    expect(discoverCardFacts(league(), pl, NOW)).toEqual({
      matchweek: { current: 6, total: 38, startsAt: null },
      lockAt: '2026-10-10T10:30:00Z',
    });
  });

  it('never uses a league pool’s prediction_deadline — that is the season’s last kickoff', () => {
    expect(discoverCardFacts(league(), pl, NOW).lockAt).not.toBe('2027-05-30T15:00:00Z');
  });

  it('a pool that starts later counts down to ITS first lock', () => {
    expect(discoverCardFacts(league({ leagueStartMatchweek: 7 }), pl, NOW)).toEqual({
      matchweek: { current: 6, total: 38, startsAt: 7 },
      lockAt: '2026-10-17T10:30:00Z',
    });
  });

  it('a start matchweek already reached is no start at all', () => {
    expect(discoverCardFacts(league({ leagueStartMatchweek: 2 }), pl, NOW).matchweek?.startsAt).toBeNull();
  });

  it('Predict the Table counts down to its own deadline, and says nothing once it has passed', () => {
    const lock = '2026-10-12T12:00:00Z';
    expect(discoverCardFacts(league({ leagueMode: 'table', leagueTableLockAt: lock }), pl, NOW).lockAt).toBe(lock);
    expect(
      discoverCardFacts(league({ leagueMode: 'table', leagueTableLockAt: '2026-08-01T00:00:00Z' }), pl, NOW).lockAt,
    ).toBeNull();
  });

  it('a tournament pool has no matchweek and counts down to its deadline', () => {
    const pool = league({ predictionMode: 'full_tournament', predictionDeadline: '2026-10-12T00:00:00Z' });
    expect(discoverCardFacts(pool, null, NOW)).toEqual({ matchweek: null, lockAt: '2026-10-12T00:00:00Z' });
  });

  it('a league pool with no clock, or a season that is over, shows neither', () => {
    expect(discoverCardFacts(league(), null, NOW)).toEqual({ matchweek: null, lockAt: null });
    expect(discoverCardFacts(league(), seasonClocks(rows, NOW).get('over')!, NOW)).toEqual({ matchweek: null, lockAt: null });
  });
});

describe('formatCountdown', () => {
  const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
  const H = 3_600_000;

  it('minutes, hours, then days', () => {
    expect(formatCountdown(at(25 * 60_000), NOW)).toEqual({ text: '25m', soon: true });
    expect(formatCountdown(at(14.75 * H), NOW)).toEqual({ text: '14h', soon: true });
    expect(formatCountdown(at(30 * H), NOW)).toEqual({ text: '30h', soon: false });
    expect(formatCountdown(at(75 * H), NOW)).toEqual({ text: '3d', soon: false });
  });

  it('nothing for a lock that has passed or does not exist', () => {
    expect(formatCountdown(at(-1), NOW)).toBeNull();
    expect(formatCountdown(null, NOW)).toBeNull();
  });
});

describe('discoverCells — the strip, per game', () => {
  const pl = seasonClocks(rows, NOW).get('pl')!;
  const strip = (over: Partial<CardPool>, clock = pl) =>
    discoverCells({ ...league(over), memberCount: 12, seasonClock: clock }, NOW).map((c) => `${c.value} ${c.label}`);
  const round = { number: 3, startsAt: 5, lockAt: '2026-10-03T10:30:00Z', entries: 12, standing: 7 };

  it('Pick’em: players, matchweek, picks lock', () => {
    expect(strip({})).toEqual(['12 Players', '6/38 Matchweek', '14h Picks lock']);
    expect(strip({ leagueStartMatchweek: 7 })).toEqual(['12 Players', '7/38 Starts', '7d Picks lock']);
  });

  it('Showdown: the first duel a joiner can be drawn in', () => {
    expect(strip({ leagueMode: 'showdown', gameFacts: { firstDuel: 7 } })).toEqual(['12 Players', 'MW7 First duel', '14h Picks lock']);
  });

  it('Last Man Standing under way: who is left, the round, and the round you join — nothing for you to lock', () => {
    const pool = { leagueMode: 'last_man_standing', gameFacts: { round } };
    expect(strip(pool)).toEqual(['7 of 12 Still in', '3 Round', 'Round 4 You join']);
    expect(discoverCardFacts(league(pool), pl, NOW).lockAt).toBeNull();
  });

  it('⚠ a round whose first lock has not passed takes a joiner now, and locks then (212)', () => {
    const lockAt = '2026-10-10T10:30:00Z';
    expect(strip({ leagueMode: 'last_man_standing', gameFacts: { round: { ...round, number: 4, startsAt: 6, lockAt, standing: 12 } } })).toEqual([
      '12 Players', '4 Round', '14h Picks lock',
    ]);
    // The database's test is `lock_at <= now()`, so the instant itself is too late.
    expect(strip({ leagueMode: 'last_man_standing', gameFacts: { round: { ...round, lockAt: NOW.toISOString() } } })).toContain('Round 4 You join');
  });

  it('a big pool’s count is short enough for a phone, and a season with no weeks left has no next round', () => {
    const big = { ...round, entries: 192, standing: 104 };
    expect(strip({ leagueMode: 'last_man_standing', gameFacts: { round: big } })[0]).toBe('104/192 Still in');
    expect(strip({ leagueMode: 'last_man_standing', gameFacts: { round } }, seasonClocks(rows, NOW).get('over')!)).toEqual(['7 of 12 Still in', '3 Round']);
  });

  it('Predict the Table: one deadline, no matchweek, and it says when it has closed', () => {
    expect(strip({ leagueMode: 'table', leagueTableLockAt: '2026-10-16T19:45:00Z' })).toEqual(['12 Players', '7d Table locks']);
    expect(strip({ leagueMode: 'table', leagueTableLockAt: '2026-08-01T00:00:00Z' })).toEqual(['12 Players', 'Closed Table']);
    // Its deadline is the pool's own, so it counts down even when the season's dates are missing.
    const noClock = { ...league({ leagueMode: 'table', leagueTableLockAt: '2026-10-16T19:45:00Z' }), memberCount: 12, seasonClock: null };
    expect(discoverCells(noClock, NOW).map((c) => c.label)).toEqual(['Players', 'Table locks']);
  });

  it('a round-by-round cup: the stage, and that stage’s lock', () => {
    const cup = { predictionMode: 'progressive', predictionDeadline: '2026-06-11T00:00:00Z' };
    expect(strip({ ...cup, gameFacts: { stage: { key: 'round_16', lockAt: '2026-10-12T00:00:00Z' } } })).toEqual(['12 Players', 'Last 16 Stage', '2d Picks lock']);
    expect(strip(cup)).toEqual(['12 Players']);
  });

  it('⚠ without the server’s facts every game still has a true strip', () => {
    for (const leagueMode of ['showdown', 'last_man_standing']) {
      expect(strip({ leagueMode, gameFacts: null })).toEqual(['12 Players', '6/38 Matchweek', '14h Picks lock']);
    }
  });

  it('asks the server only for the games that have facts', () => {
    expect(['pickem', null, 'showdown', 'last_man_standing', 'table'].filter((m) => hasGameFacts('league_pickem', m))).toEqual(['showdown', 'last_man_standing', 'table']);
    expect(['full_tournament', 'bracket_picker', 'progressive'].filter((m) => hasGameFacts(m, null))).toEqual(['progressive']);
  });
});
