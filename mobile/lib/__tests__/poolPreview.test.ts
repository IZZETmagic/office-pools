import { describe, expect, it } from 'vitest';

import { seasonClocks, type TableFacts } from '../discoverCard';
import { LEAGUE_ID } from '../design/competition';
import { DUEL_TIE, DUEL_WIN } from '../duelPoints';
import { competitionNameOf, howItWorks, longModeName, pointsCards, shareMessage, type PreviewPool } from '../poolPreview';

// 2026-10-09 19:45 UTC: matchweek 6 (10 matches) locks 10:30, kicks off 11:30.
const NOW = new Date('2026-10-09T19:45:00Z');
const clock = seasonClocks(
  [
    { season_id: 'pl', matchweek_number: 6, lock_at: '2026-10-10T10:30:00Z', first_kickoff_at: '2026-10-10T11:30:00Z', fixture_count: 10 },
    { season_id: 'pl', matchweek_number: 7, lock_at: '2026-10-17T10:30:00Z', first_kickoff_at: '2026-10-17T11:30:00Z', fixture_count: 10 },
    { season_id: 'pl', matchweek_number: 38, lock_at: '2027-05-23T14:00:00Z', first_kickoff_at: '2027-05-23T15:00:00Z', fixture_count: 10 },
  ],
  NOW,
).get('pl')!;

/** galacticoco on 2026-10-09: Premier League Pick'em, NULL league_mode and depth. */
function pool(over: Partial<PreviewPool> = {}): PreviewPool {
  return {
    poolName: 'galacticoco',
    poolCode: 'ABC123',
    predictionMode: 'league_pickem',
    leagueMode: null,
    leagueDepth: null,
    leagueStartMatchweek: null,
    leagueTableLockAt: null,
    predictionDeadline: '2027-05-30T15:00:00Z',
    externalLeagueId: LEAGUE_ID.premierLeague,
    seasonClock: clock,
    ...over,
  };
}

const PRICES = { group_exact_score: 100, group_correct_difference: 75, group_correct_result: 50 };

describe('howItWorks', () => {
  it('Pick’em by score: the match count, the lock read off the data, and where you would start', () => {
    expect(howItWorks(pool(), NOW)).toEqual([
      'Each matchweek, predict the score of all 10 Premier League matches.',
      'Picks for each matchweek lock an hour before its first kick-off.',
      'Picks for matchweeks 1–5 have closed. Your first picks would be for matchweek 6.',
    ]);
  });

  it('Pick’em by result says call, not predict the score', () => {
    expect(howItWorks(pool({ leagueDepth: 'results' }), NOW)[0]).toBe(
      'Each matchweek, call all 10 Premier League matches — home win, draw or away win.',
    );
  });

  it('Showdown adds the duel, with the real duel points', () => {
    expect(howItWorks(pool({ leagueMode: 'showdown' }), NOW)[1]).toBe(
      `Each week you are also paired with one other player — beat their total for ${DUEL_WIN} points, tie it for ${DUEL_TIE}.`,
    );
  });

  it('a pool that starts later says so', () => {
    expect(howItWorks(pool({ leagueStartMatchweek: 7 }), NOW)).toContain(
      'This pool starts at matchweek 7 — your first picks would be for that week.',
    );
  });

  it('the lock line follows the data, not an assumption', () => {
    const atKickoff = seasonClocks(
      [{ season_id: 's', matchweek_number: 2, lock_at: '2026-10-10T11:30:00Z', first_kickoff_at: '2026-10-10T11:30:00Z', fixture_count: 10 }],
      NOW,
    ).get('s')!;
    expect(howItWorks(pool({ seasonClock: atKickoff }), NOW)).toContain('Picks for each matchweek lock at its first kick-off.');
  });

  it('Last Man Standing: one club a week, and a late joiner waits for the next round', () => {
    const lines = howItWorks(pool({ leagueMode: 'last_man_standing' }), NOW);
    expect(lines[0]).toBe('Each matchweek, pick one club to win. If they draw or lose, you are out.');
    expect(lines).toContain('If a round is already under way, you join the next one.');
  });

  it('Last Man Standing names the round a joiner would play, once the server says where it is', () => {
    const at = (lockAt: string, number: number, startsAt: number) =>
      howItWorks(pool({ leagueMode: 'last_man_standing', gameFacts: { round: { number, startsAt, lockAt, entries: 12, standing: 7 } } }), NOW).at(-1);
    expect(at('2026-10-03T10:30:00Z', 3, 5)).toBe('Round 3 is under way, so you join at round 4.');
    expect(at('2026-10-10T10:30:00Z', 4, 6)).toBe('You join at round 4, which starts in matchweek 6.');
    // Nothing left to pick this season, so no next round is promised.
    const over = seasonClocks([{ season_id: 's', matchweek_number: 38, lock_at: '2026-10-01T00:00:00Z' }], NOW).get('s')!;
    const gameFacts = { round: { number: 9, startsAt: 36, lockAt: '2026-09-20T00:00:00Z', entries: 12, standing: 2 } };
    expect(howItWorks(pool({ leagueMode: 'last_man_standing', seasonClock: over, gameFacts }), NOW).join(' ')).not.toMatch(/you join/i);
  });

  it('Showdown says when the first duel is, only if it is later than the first picks', () => {
    const last = (firstDuel: number) => howItWorks(pool({ leagueMode: 'showdown', gameFacts: { firstDuel } }), NOW).at(-1);
    expect(last(7)).toBe('Matchweek 6’s pairs are already drawn. Your first duel would be in matchweek 7.');
    expect(last(6)).toMatch(/Your first picks would be for matchweek 6\.$/);
  });

  it('Predict the Table: one decision, and an honest line once its deadline has gone', () => {
    expect(howItWorks(pool({ leagueMode: 'table', leagueTableLockAt: '2026-08-01T00:00:00Z' }), NOW)).toContain(
      'The deadline has passed, so you could not enter a table.',
    );
  });

  it('a cup speaks to the person joining, and a round-by-round one names the stage', () => {
    const cup = (over: Partial<PreviewPool>) => howItWorks(pool({ seasonClock: null, externalLeagueId: LEAGUE_ID.worldCup, ...over }), NOW);
    expect(cup({ predictionMode: 'progressive', gameFacts: { stage: { key: 'quarter_final', lockAt: null } } }).at(-1)).toBe(
      'Your first picks would be for the quarter-finals.',
    );
    for (const predictionMode of ['full_tournament', 'progressive', 'bracket_picker']) {
      expect(cup({ predictionMode }).length).toBeGreaterThan(1);
      expect(cup({ predictionMode }).join(' ')).not.toMatch(/[Mm]embers|They /);
    }
  });
});

describe('pointsCards', () => {
  it('predict the score: three tiers from the pool’s own settings, and they do not stack', () => {
    expect(pointsCards(pool(), PRICES)).toEqual([
      {
        title: 'Points per match',
        rows: [
          { label: 'Exact score', points: 100 },
          { label: 'Right winner, right margin', points: 75 },
          { label: 'Right winner', points: 50 },
        ],
        footnote: 'Only the best one counts.',
      },
    ]);
  });

  it('⚠ a results call is worth the TOP price, not the result price (066)', () => {
    expect(pointsCards(pool({ leagueDepth: 'results' }), PRICES)[0].rows).toEqual([
      { label: 'Right result', points: 100 },
    ]);
  });

  it('Showdown adds the duel card', () => {
    const cards = pointsCards(pool({ leagueMode: 'showdown' }), PRICES);
    expect(cards[1].rows).toEqual([
      { label: 'Win', points: DUEL_WIN },
      { label: 'Tie', points: DUEL_TIE },
      { label: 'Loss', points: 0 },
    ]);
  });

  it('nothing to price for Last Man Standing, missing settings, or a Table whose prices did not arrive', () => {
    expect(pointsCards(pool({ leagueMode: 'last_man_standing' }), PRICES)).toEqual([]);
    expect(pointsCards(pool({ leagueMode: 'table' }), PRICES)).toEqual([]);
    expect(pointsCards(pool(), null)).toEqual([]);
  });

  const TABLE: TableFacts = {
    clubs: 20, bandsOnly: false, exact: 100, step: 20, champion: 500, top: 100, topSet: 250,
    europa: 50, conference: null, relegation: 100, topN: 4, relegationN: 3,
  };
  const tablePoints = (over: Partial<TableFacts> = {}) =>
    pointsCards(pool({ leagueMode: 'table', gameFacts: { table: { ...TABLE, ...over } } }), PRICES);

  it('Predict the Table: the price of a club, then the places that pay extra', () => {
    expect(tablePoints()).toEqual([
      {
        title: 'Points per club',
        rows: [{ label: 'Exactly right', points: 100 }, { label: 'Each place out', points: '−20' }],
        footnote: 'A club never scores below 0.',
      },
      {
        title: 'Bonus points',
        rows: [
          { label: 'The champion', points: 500 },
          { label: 'Each of the top 4', points: 100 },
          { label: 'All 4, as a set', points: 250 },
          { label: 'Each Europa place', points: 50 },
          { label: 'Each of the bottom 3', points: 100 },
        ],
      },
    ]);
  });

  it('a bands-only Table pool never quotes a price per club, and an absent band is not listed', () => {
    const cards = tablePoints({ bandsOnly: true, europa: null });
    expect(cards.map((c) => c.title)).toEqual(['Points']);
    expect(cards[0].rows.map((r) => r.label)).not.toContain('Each Europa place');
  });

  it('⚠ a cup pays one base times each stage’s own multiplier, never the retired knockout prices (042)', () => {
    const cup = pool({ predictionMode: 'progressive', seasonClock: null });
    const settings = {
      ...PRICES, knockout_exact_score: 200, round_32_multiplier: 2, round_16_multiplier: 4, quarter_final_multiplier: 6,
      semi_final_multiplier: 8, third_place_multiplier: 8, final_multiplier: 16,
      pso_enabled: true, pso_exact_score: 100, pso_correct_difference: 75, pso_correct_result: 50,
    };
    const cards = pointsCards(cup, settings);
    expect(cards.map((c) => c.title)).toEqual(['Points per match', 'Later stages count for more', 'Penalty shootout']);
    expect(cards[1].rows.map((r) => r.points)).toEqual(['×1', '×2', '×4', '×6', '×8', '×8', '×16']);
    expect(JSON.stringify(cards)).not.toContain('200');
    const flat = { ...PRICES, round_32_multiplier: 1, round_16_multiplier: 1, quarter_final_multiplier: 1 };
    expect(pointsCards(cup, flat).map((c) => c.title)).toEqual(['Points per match']);
  });
});

describe('shareMessage', () => {
  it('names the pool, competition and game — never “my”, never World Cup for a league pool', () => {
    const { message, url } = shareMessage(pool());
    expect(message).toBe(
      'galacticoco — a Premier League Matchweek Pick’em pool on SportPool.\n\nJoin with code ABC123: https://sportpool.io/join/ABC123',
    );
    expect(url).toBe('https://sportpool.io/join/ABC123');
    expect(message).not.toMatch(/\bmy\b|World Cup/i);
  });

  it('a World Cup pool says World Cup', () => {
    expect(shareMessage(pool({ predictionMode: 'full_tournament', externalLeagueId: LEAGUE_ID.worldCup })).message).toMatch(
      /^galacticoco — a World Cup Full Tournament pool on SportPool\./,
    );
  });
});

describe('longModeName', () => {
  it('uses the create flow’s labels', () => {
    expect(longModeName('last_man_standing')).toBe('Last Man Standing');
    expect(longModeName(null)).toBeNull();
  });
});

describe('competitionNameOf', () => {
  it('is in ordinary letters, and null for a competition nobody has named', () => {
    expect(competitionNameOf({ externalLeagueId: LEAGUE_ID.premierLeague })).toBe('Premier League');
    expect(competitionNameOf({ externalLeagueId: LEAGUE_ID.serieA })).toBe('Serie A');
    expect(competitionNameOf({ externalLeagueId: 999999 })).toBeNull();
  });
});
