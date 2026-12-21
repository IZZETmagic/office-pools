import { describe, expect, it } from 'vitest';

import { LEAGUE_ID } from '../design/competition';
import {
  applyFilters,
  clearFilters,
  competitionOptions,
  countActiveFilters,
  DEFAULT_FILTERS,
  poolTypeOf,
  showsCompetitionRow,
  showsTypeRow,
  typeOptions,
  withCompetition,
  type FilterablePool,
  type PoolsFilters,
} from '../poolsFilter';

/** A World Cup Full Tournament pool, open, picked. Each test names only what it changes. */
function pool(over: Partial<FilterablePool> = {}): FilterablePool {
  return {
    status: 'open',
    predictionMode: 'full_tournament',
    leagueMode: null,
    needsPredictions: false,
    picksDue: true,
    externalLeagueId: LEAGUE_ID.worldCup,
    joinedAt: '2026-06-01T00:00:00Z',
    poolName: 'Pool',
    totalPoints: 0,
    predictionsCompleted: 0,
    predictionDeadline: null,
    pinnedAt: null,
    ...over,
  };
}

const league = (leagueMode: string | null, over: Partial<FilterablePool> = {}) =>
  pool({
    predictionMode: 'league_pickem',
    leagueMode,
    externalLeagueId: LEAGUE_ID.premierLeague,
    ...over,
  });

const f = (over: Partial<PoolsFilters>): PoolsFilters => ({ ...DEFAULT_FILTERS, ...over });

describe('poolTypeOf', () => {
  it('names a league pool by its league mode, never by league_pickem', () => {
    expect(poolTypeOf(league('showdown'))).toBe('showdown');
    expect(poolTypeOf(league('last_man_standing'))).toBe('last_man_standing');
  });

  it('reads a league pool with no league mode as Pick’em, as the card does', () => {
    expect(poolTypeOf(league(null))).toBe('pickem');
  });

  it('names a bracket pool by its prediction mode', () => {
    expect(poolTypeOf(pool({ predictionMode: 'progressive' }))).toBe('progressive');
  });

  it('returns null for a mode it does not know, so no type filter matches it', () => {
    expect(poolTypeOf(pool({ predictionMode: 'something_new' }))).toBeNull();
    expect(poolTypeOf(pool({ predictionMode: null }))).toBeNull();
  });
});

describe('applyFilters', () => {
  it('a league type shows league pools — the bug this filter once had', () => {
    const pools = [league('showdown', { poolName: 'S' }), league('pickem', { poolName: 'P' }), pool()];
    expect(applyFilters(pools, f({ type: 'showdown' })).map((p) => p.poolName)).toEqual(['S']);
  });

  it('filters by competition', () => {
    const pools = [league('pickem', { poolName: 'PL' }), pool({ poolName: 'WC' })];
    expect(
      applyFilters(pools, f({ competition: LEAGUE_ID.premierLeague })).map((p) => p.poolName),
    ).toEqual(['PL']);
  });

  it('never matches a pool with no competition to a chosen competition', () => {
    expect(applyFilters([pool({ externalLeagueId: null })], f({ competition: LEAGUE_ID.worldCup }))).toEqual([]);
  });

  it('Picks reads needsPredictions both ways', () => {
    const owes = pool({ poolName: 'owes', needsPredictions: true });
    const done = pool({ poolName: 'done' });
    expect(applyFilters([owes, done], f({ predictions: 'pending' }))).toEqual([owes]);
    expect(applyFilters([owes, done], f({ predictions: 'submitted' }))).toEqual([done]);
  });

  it('⚠ a pool not asked for yet is neither Pending nor Submitted (185)', () => {
    // Owes next week's picks while this week is being played. Home's banner
    // does not count it, and the banner opens Pending — so Pending must not
    // either. Submitted would claim picks nobody has made.
    const waiting = league('pickem', { poolName: 'waiting', needsPredictions: true, picksDue: false });
    const asked = league('pickem', { poolName: 'asked', needsPredictions: true });
    const done = league('pickem', { poolName: 'done' });
    expect(applyFilters([waiting, asked, done], f({ predictions: 'pending' }))).toEqual([asked]);
    expect(applyFilters([waiting, asked, done], f({ predictions: 'submitted' }))).toEqual([done]);
    expect(applyFilters([waiting, asked, done], f({}))).toHaveLength(3);
  });

  it('the smart sort leads on what is ASKED, not on what is owed', () => {
    const waiting = league('pickem', { poolName: 'a-waiting', needsPredictions: true, picksDue: false });
    const asked = league('pickem', { poolName: 'b-asked', needsPredictions: true });
    expect(applyFilters([waiting, asked], f({ sort: 'smart' })).map((p) => p.poolName)).toEqual([
      'b-asked',
      'a-waiting',
    ]);
  });

  it('combines every axis', () => {
    const hit = league('showdown', { status: 'open', needsPredictions: true, poolName: 'hit' });
    const pools = [
      hit,
      league('showdown', { status: 'completed', needsPredictions: true }),
      league('showdown', { status: 'open', needsPredictions: false }),
      league('pickem', { status: 'open', needsPredictions: true }),
      pool({ needsPredictions: true }),
    ];
    const filters = f({
      status: 'open',
      type: 'showdown',
      predictions: 'pending',
      competition: LEAGUE_ID.premierLeague,
    });
    expect(applyFilters(pools, filters)).toEqual([hit]);
  });

  it('puts finished pools last under every sort (designed pools no longer lead)', () => {
    const done = pool({ poolName: 'Abe', status: 'completed', totalPoints: 900 });
    const open = pool({ poolName: 'Zed', totalPoints: 0 });
    for (const sort of ['smart', 'newest', 'name', 'points'] as const) {
      expect(applyFilters([done, open], f({ sort }))[0]).toBe(open);
    }
  });

  it('smart puts picks wanted now first, then the next to lock, then name', () => {
    const soon = new Date(Date.now() + 86_400_000).toISOString();
    const later = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const a = pool({ poolName: 'a', totalPoints: 10, predictionDeadline: later });
    const b = pool({ poolName: 'b', totalPoints: 50, predictionDeadline: soon });
    const c = pool({ poolName: 'c', totalPoints: 0, needsPredictions: true });
    const d = pool({ poolName: 'd', totalPoints: 99 });
    expect(applyFilters([a, b, c, d], f({ sort: 'smart' })).map((p) => p.poolName)).toEqual(['c', 'b', 'a', 'd']);
  });

  it('newest is the pool joined last', () => {
    const old = pool({ poolName: 'old', joinedAt: '2026-01-01T00:00:00Z' });
    const recent = pool({ poolName: 'recent', joinedAt: '2026-09-01T00:00:00Z' });
    expect(applyFilters([old, recent], f({ sort: 'newest' }))[0]).toBe(recent);
  });

  it('does not reorder the array it was given', () => {
    const pools = [pool({ poolName: 'b' }), pool({ poolName: 'a' })];
    applyFilters(pools, f({ sort: 'name' }));
    expect(pools.map((p) => p.poolName)).toEqual(['b', 'a']);
  });
});

describe('countActiveFilters / clearFilters', () => {
  it('counts the four narrowing axes and not the sort', () => {
    expect(countActiveFilters(DEFAULT_FILTERS)).toBe(0);
    expect(countActiveFilters(f({ sort: 'name' }))).toBe(0);
    expect(
      countActiveFilters(
        f({ status: 'open', type: 'pickem', predictions: 'pending', competition: LEAGUE_ID.premierLeague }),
      ),
    ).toBe(4);
  });

  it('clearing keeps the sort the member chose', () => {
    expect(clearFilters(f({ status: 'open', sort: 'name' }))).toEqual(f({ sort: 'name' }));
  });
});

describe('competitionOptions', () => {
  it('lists each named competition once, alphabetically, in title case', () => {
    const pools = [pool(), league('pickem'), league('showdown'), pool({ externalLeagueId: LEAGUE_ID.laLiga })];
    expect(competitionOptions(pools)).toEqual([
      { id: LEAGUE_ID.laLiga, name: 'La Liga', monogram: 'LL' },
      { id: LEAGUE_ID.premierLeague, name: 'Premier League', monogram: 'PL' },
      { id: LEAGUE_ID.worldCup, name: 'World Cup', monogram: 'WC' },
    ]);
  });

  it('skips pools with no competition or an unnamed one', () => {
    expect(competitionOptions([pool({ externalLeagueId: null }), pool({ externalLeagueId: 99999 })])).toEqual([]);
  });

  it('the row only shows when there are two competitions to choose between', () => {
    expect(showsCompetitionRow([pool(), pool()])).toBe(false);
    expect(showsCompetitionRow([pool(), league('pickem')])).toBe(true);
  });
});

describe('typeOptions', () => {
  const pools = [
    pool(),
    pool({ predictionMode: 'progressive' }),
    league('showdown'),
    league('table'),
  ];

  it('offers league games first, then the bracket modes', () => {
    expect(typeOptions(pools, DEFAULT_FILTERS)).toEqual(['showdown', 'table', 'full_tournament', 'progressive']);
  });

  it('under a competition, offers only the games played there', () => {
    expect(typeOptions(pools, f({ competition: LEAGUE_ID.premierLeague }))).toEqual(['showdown', 'table']);
  });

  it('is not narrowed by status or picks, so the row holds still', () => {
    const narrowed = f({ status: 'completed', predictions: 'pending' });
    expect(typeOptions(pools, narrowed)).toEqual(typeOptions(pools, DEFAULT_FILTERS));
  });

  it('always offers the selected game, so it can be tapped off', () => {
    expect(typeOptions([league('pickem')], f({ type: 'progressive' }))).toEqual(['pickem', 'progressive']);
  });

  it('the row only shows when there are two games to choose between', () => {
    expect(showsTypeRow([league('pickem'), league(null)])).toBe(false);
    expect(showsTypeRow(pools)).toBe(true);
  });
});

describe('withCompetition', () => {
  const pools = [pool({ predictionMode: 'progressive' }), league('showdown')];

  it('drops a chosen game that cannot exist in the new competition', () => {
    const next = withCompetition(pools, f({ type: 'progressive' }), LEAGUE_ID.premierLeague);
    expect(next).toEqual(f({ competition: LEAGUE_ID.premierLeague }));
  });

  it('keeps a chosen game that the new competition has', () => {
    const next = withCompetition(pools, f({ type: 'showdown' }), LEAGUE_ID.premierLeague);
    expect(next).toEqual(f({ type: 'showdown', competition: LEAGUE_ID.premierLeague }));
  });

  it('going back to all competitions keeps the game', () => {
    const next = withCompetition(pools, f({ type: 'showdown', competition: LEAGUE_ID.premierLeague }), 'all');
    expect(next).toEqual(f({ type: 'showdown' }));
  });
});
