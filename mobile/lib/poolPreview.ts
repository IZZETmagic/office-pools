// =============================================================
// WHAT THE POOL PREVIEW TELLS SOMEONE ABOUT TO JOIN
// =============================================================
// Preview A (Ryan, 2026-10-09): the Discover card at the top, then "How it
// works" in plain lines, then the pool's own points, then Share and Join.
//
// ⚠ IT USED TO DESCRIBE A WORLD CUP POOL WHATEVER IT OPENED ON. A Premier
// League Pick'em pool got "Group Stage" and "Penalty Shootout" scoring, a
// deadline that was the season's last kick-off, a mode pill reading "Pool",
// and a Share button that said "Join MY World Cup prediction pool" — sent by
// somebody who was not in it.
//
// ⚠ EVERY NUMBER IS READ. Prices come from `pool_settings.group_*` (readable
// by any signed-in member — the same columns the league engine prices
// against), lock timing from the open matchweek, match counts from the
// matchweek. The in-pool rules screen (`LeaguePickemScoring`) cannot be reused
// here: its endpoint answers members only.
//
// ⚠ THE WEBSITE HAS A COPY (lib/pools/poolPreview.ts, 2026-12-24) and
// lib/pools/__tests__/discoverMirror.guard.test.ts holds the two together.
//
// ⚠ NO REACT NATIVE IMPORTS — the root vitest reaches this file.
// =============================================================

import { LEAGUE_MODES as LEAGUE_MODE_OPTIONS, WC_MODES } from './createPool';
import {
  discoverCardFacts,
  openRound,
  predictionStyleOf,
  stageOf,
  STAGES,
  type GameFacts,
  type SeasonClock,
  type TableFacts,
} from './discoverCard';
import { getCompetitionName } from './design/competition';
import { DUEL_LOSS, DUEL_TIE, DUEL_WIN } from './duelPoints';
import { poolTypeOf, type PoolType } from './poolsFilter';

export type PreviewPool = {
  poolName: string;
  poolCode: string;
  predictionMode: string | null;
  leagueMode: string | null;
  leagueDepth: string | null;
  leagueStartMatchweek: number | null;
  leagueTableLockAt: string | null;
  predictionDeadline: string | null;
  externalLeagueId: number | null;
  seasonClock: SeasonClock | null;
  /** Migration 222's facts about this pool's game. */
  gameFacts?: GameFacts | null;
};

/** The game's full name — "Matchweek Pick’em", not the card pill's "Pick’em". */
export function longModeName(type: PoolType | null): string | null {
  if (!type) return null;
  return [...LEAGUE_MODE_OPTIONS, ...WC_MODES].find((m) => m.value === type)?.label ?? null;
}

function titleCase(name: string): string {
  return name
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** The league or cup in ordinary letters: "Premier League". Null for one nobody has named. */
export function competitionNameOf(pool: { externalLeagueId: number | null }): string | null {
  const name = getCompetitionName(pool.externalLeagueId);
  if (!name) return null;
  // One short word is initials (NHL, MLS), and stays as it is.
  return /^\S{1,4}$/.test(name) ? name : titleCase(name);
}

function lockLine(clock: SeasonClock | null): string {
  const lead = clock?.openLockLeadMinutes;
  if (lead == null) return 'Picks for each matchweek lock before its first kick-off.';
  if (lead === 0) return 'Picks for each matchweek lock at its first kick-off.';
  if (lead === 60) return 'Picks for each matchweek lock an hour before its first kick-off.';
  return `Picks for each matchweek lock ${lead} minutes before its first kick-off.`;
}

/**
 * When a joiner's first picks would be — the season's facts only. ⚠ It does
 * not say what the others have scored, because that depends on when THIS pool
 * started, which a NULL `league_start_matchweek` does not record.
 */
function firstPicksLine(pool: PreviewPool, now: Date): string | null {
  const facts = discoverCardFacts(pool, pool.seasonClock, now);
  if (!facts.matchweek) return null;
  const { current, startsAt } = facts.matchweek;
  if (startsAt != null) return `This pool starts at matchweek ${startsAt} — your first picks would be for that week.`;
  if (current <= 1) return 'Your first picks would be for matchweek 1.';
  const closed = current === 2 ? 'Picks for matchweek 1 have closed.' : `Picks for matchweeks 1–${current - 1} have closed.`;
  return `${closed} Your first picks would be for matchweek ${current}.`;
}

/** Showdown: the week you first have an opponent, when that is later than the week you first pick. */
function firstDuelLine(pool: PreviewPool, now: Date): string | null {
  const facts = discoverCardFacts(pool, pool.seasonClock, now);
  const duel = pool.gameFacts?.firstDuel;
  if (duel == null || !facts.matchweek) return null;
  const picks = facts.matchweek.startsAt ?? facts.matchweek.current;
  if (duel <= picks) return null;
  return `Matchweek ${picks}’s pairs are already drawn. Your first duel would be in matchweek ${duel}.`;
}

/** "How it works", one sentence a line. */
export function howItWorks(pool: PreviewPool, now: Date): string[] {
  const type = poolTypeOf(pool);
  const competition = competitionNameOf(pool);
  const clock = pool.seasonClock;
  const matches = clock?.openFixtureCount
    ? `all ${clock.openFixtureCount}${competition ? ` ${competition}` : ''} matches`
    : `every${competition ? ` ${competition}` : ''} match`;

  switch (type) {
    case 'pickem':
    case 'showdown': {
      const lines = [
        predictionStyleOf(pool) === 'results'
          ? `Each matchweek, call ${matches} — home win, draw or away win.`
          : `Each matchweek, predict the score of ${matches}.`,
      ];
      if (type === 'showdown') {
        lines.push(
          `Each week you are also paired with one other player — beat their total for ${DUEL_WIN} points, tie it for ${DUEL_TIE}.`,
        );
      }
      lines.push(lockLine(clock));
      const first = firstPicksLine(pool, now);
      if (first) lines.push(first);
      const duel = type === 'showdown' ? firstDuelLine(pool, now) : null;
      if (duel) lines.push(duel);
      return lines;
    }
    case 'last_man_standing': {
      // ⚠ A late joiner enters the NEXT round, by design — never one already
      // under way (see the league start-matchweek notes).
      const round = openRound(pool, now);
      // With no matchweek left to pick there is no next round to promise.
      const seasonDone = round != null && !discoverCardFacts(pool, pool.seasonClock, now).matchweek;
      return [
        'Each matchweek, pick one club to win. If they draw or lose, you are out.',
        'You cannot pick the same club twice in a round.',
        'Last one standing wins the round, then everyone goes back in. Most rounds won leads the pool.',
        lockLine(clock),
        ...(seasonDone
          ? []
          : [
              !round
                ? 'If a round is already under way, you join the next one.'
                : round.underWay
                  ? `Round ${round.number} is under way, so you join at round ${round.joins}.`
                  : `You join at round ${round.number}, which starts in matchweek ${round.startsAt}.`,
            ]),
      ];
    }
    case 'table': {
      const lock = discoverCardFacts(pool, clock, now).lockAt;
      return [
        `One decision: put ${pool.gameFacts?.table?.clubs ? `all ${pool.gameFacts.table.clubs} clubs` : 'every club'} in the order you think they will finish.`,
        'It is scored against the real table all season.',
        lock ? 'Your table locks at the deadline shown above.' : 'The deadline has passed, so you could not enter a table.',
      ];
    }
    case 'full_tournament':
      return [
        'Predict the score of every match before the tournament starts.',
        'Your group results decide which teams you have in the knockout rounds.',
      ];
    case 'progressive': {
      const stage = stageOf(pool);
      return [
        'Predict the score of every match, one stage at a time.',
        'When a stage ends, the next one opens with the teams that went through.',
        ...(stage ? [`Your first picks would be for ${stage.phrase}.`] : []),
      ];
    }
    case 'bracket_picker':
      return ['Put every group in order, then pick the winner of each knockout match.', 'There are no scores to predict.'];
    default:
      return [];
  }
}

/** Every line under "How it works": the game's own, then this pool's entry and size limits. */
export function previewLines(
  pool: PreviewPool,
  limits: { maxEntriesPerUser: number | null; maxParticipants: number | null; memberCount: number },
  now: Date,
): string[] {
  const lines = howItWorks(pool, now);
  if (limits.maxEntriesPerUser && limits.maxEntriesPerUser > 1) {
    lines.push(`You can have up to ${limits.maxEntriesPerUser} entries in this pool.`);
  }
  if (limits.maxParticipants && limits.maxParticipants > 0) {
    lines.push(`Open to ${limits.maxParticipants} players — ${limits.memberCount} so far.`);
  }
  return lines;
}

export type PointsCard = {
  title: string;
  /** A price, or a rule about one: "−20", "×2". */
  rows: Array<{ label: string; points: number | string }>;
  footnote?: string;
};

/** Every column `pointsCards` prices from. */
export const POINTS_COLUMNS =
  'group_exact_score, group_correct_difference, group_correct_result, round_32_multiplier, round_16_multiplier, quarter_final_multiplier, semi_final_multiplier, third_place_multiplier, final_multiplier, pso_enabled, pso_exact_score, pso_correct_difference, pso_correct_result, bp_group_correct_1st, bp_group_correct_2nd, bp_group_correct_3rd, bp_group_correct_4th, bp_third_correct_qualifier, bp_third_correct_eliminated, bp_third_all_correct_bonus, bp_r32_correct, bp_r16_correct, bp_qf_correct, bp_sf_correct, bp_third_place_match_correct, bp_final_correct, bp_champion_bonus, bp_penalty_correct';

/** What a point is worth here — a row of `pool_settings`, which any signed-in member can read. */
export type PointsSettings = {
  group_exact_score: number;
  group_correct_difference: number;
  group_correct_result: number;
} & Partial<Record<CupColumn, number | null>> & { pso_enabled?: boolean | null };

type CupColumn =
  | 'round_32_multiplier' | 'round_16_multiplier' | 'quarter_final_multiplier' | 'semi_final_multiplier'
  | 'third_place_multiplier' | 'final_multiplier'
  | 'pso_exact_score' | 'pso_correct_difference' | 'pso_correct_result'
  | 'bp_group_correct_1st' | 'bp_group_correct_2nd' | 'bp_group_correct_3rd' | 'bp_group_correct_4th'
  | 'bp_third_correct_qualifier' | 'bp_third_correct_eliminated' | 'bp_third_all_correct_bonus'
  | 'bp_r32_correct' | 'bp_r16_correct' | 'bp_qf_correct' | 'bp_sf_correct'
  | 'bp_third_place_match_correct' | 'bp_final_correct' | 'bp_champion_bonus' | 'bp_penalty_correct';

const row = (label: string, points: number | string) => ({ label, points });

/** The three tiers, in the words every points card uses. */
const tiers = (exact: number, margin: number, winner: number) => [
  row('Exact score', exact),
  row('Right winner, right margin', margin),
  row('Right winner', winner),
];

/**
 * What the pool pays for, as cards. Empty for Last Man Standing, which has no points, and wherever the
 * prices could not be read: the preview explains the rules without numbers rather than guess at them.
 *
 * ⚠⚠ A RESULTS-DEPTH CALL IS WORTH `group_exact_score`, NOT `group_correct_result`. Migration 066:
 * getting the outcome right is the most a results pick can achieve, so it is charged at the top price.
 */
export function pointsCards(pool: PreviewPool, settings: PointsSettings | null): PointsCard[] {
  switch (poolTypeOf(pool)) {
    case 'pickem':
      return settings ? [matchCard(pool, settings)] : [];
    case 'showdown':
      return settings
        ? [
            matchCard(pool, settings),
            {
              title: 'Points per duel',
              rows: [row('Win', DUEL_WIN), row('Tie', DUEL_TIE), row('Loss', DUEL_LOSS)],
              footnote: 'Added to your points from the matches.',
            },
          ]
        : [];
    case 'table':
      return pool.gameFacts?.table ? tableCards(pool.gameFacts.table) : [];
    case 'full_tournament':
    case 'progressive':
      return settings ? cupCards(settings) : [];
    case 'bracket_picker':
      return settings ? bracketCards(settings) : [];
    default:
      return [];
  }
}

function matchCard(pool: PreviewPool, s: PointsSettings): PointsCard {
  if (predictionStyleOf(pool) === 'results') {
    return { title: 'Points per match', rows: [row('Right result', s.group_exact_score)] };
  }
  return {
    title: 'Points per match',
    rows: tiers(s.group_exact_score, s.group_correct_difference, s.group_correct_result),
    footnote: 'Only the best one counts.',
  };
}

/** The per-club price, then the places that pay extra. A band the competition does not have is not listed. */
function tableCards(t: TableFacts): PointsCard[] {
  const cards: PointsCard[] = [];
  if (!t.bandsOnly) {
    cards.push(
      t.step > 0
        ? {
            title: 'Points per club',
            rows: [row('Exactly right', t.exact), row('Each place out', `−${t.step}`)],
            footnote: 'A club never scores below 0.',
          }
        : { title: 'Points per club', rows: [row('Wherever it finishes', t.exact)] },
    );
  }
  const bonuses: Array<[string, number | null]> = [
    ['The champion', t.champion],
    [`Each of the top ${t.topN}`, t.topN > 0 ? t.top : null],
    [`All ${t.topN}, as a set`, t.topN > 0 ? t.topSet : null],
    ['Each Europa place', t.europa],
    ['Each Conference place', t.conference],
    [`Each of the bottom ${t.relegationN}`, t.relegationN > 0 ? t.relegation : null],
  ];
  const rows = bonuses.filter(([, points]) => points).map(([label, points]) => row(label, points!));
  if (rows.length) cards.push({ title: t.bandsOnly ? 'Points' : 'Bonus points', rows });
  return cards;
}

/**
 * A cup scored match by match. Every stage pays the same base times its own multiplier — the
 * `knockout_*` columns were retired by migration 042. The fallbacks are `shadow_score_match`'s.
 */
function cupCards(s: PointsSettings): PointsCard[] {
  const times: Record<string, number> = {
    round_32: (s.round_32_multiplier ?? 1) || 1,
    round_16: (s.round_16_multiplier ?? 2) || 1,
    quarter_final: (s.quarter_final_multiplier ?? 3) || 1,
    semi_final: (s.semi_final_multiplier ?? 1) || 1,
    third_place: (s.third_place_multiplier ?? 1) || 1,
    final: (s.final_multiplier ?? 1) || 1,
  };
  const cards: PointsCard[] = [
    {
      title: 'Points per match',
      rows: tiers(s.group_exact_score, s.group_correct_difference, s.group_correct_result),
      footnote: 'Only the best one counts.',
    },
  ];
  if (Object.values(times).some((n) => n !== 1)) {
    cards.push({
      title: 'Later stages count for more',
      rows: STAGES.map((stage) => row(stage.label, `×${times[stage.key] ?? 1}`)),
    });
  }
  if (s.pso_enabled) {
    cards.push({
      title: 'Penalty shootout',
      rows: tiers(s.pso_exact_score ?? 0, s.pso_correct_difference ?? 0, s.pso_correct_result ?? 0),
    });
  }
  return cards;
}

/** Bracket Picker has no match scores. The fallbacks are lib/bracketPickerScoring.ts's DEFAULTS. */
function bracketCards(s: PointsSettings): PointsCard[] {
  return [
    {
      title: 'Group positions',
      rows: [
        row('Correct 1st place', s.bp_group_correct_1st ?? 4),
        row('Correct 2nd place', s.bp_group_correct_2nd ?? 3),
        row('Correct 3rd place', s.bp_group_correct_3rd ?? 2),
        row('Correct 4th place', s.bp_group_correct_4th ?? 1),
      ],
    },
    {
      title: 'Third-place qualifiers',
      rows: [
        row('Correct qualifier', s.bp_third_correct_qualifier ?? 2),
        row('Correct elimination', s.bp_third_correct_eliminated ?? 1),
        row('All correct bonus', s.bp_third_all_correct_bonus ?? 10),
      ],
    },
    {
      title: 'Knockout winners',
      rows: [
        row('Last 32', s.bp_r32_correct ?? 1),
        row('Last 16', s.bp_r16_correct ?? 2),
        row('Quarter-finals', s.bp_qf_correct ?? 4),
        row('Semi-finals', s.bp_sf_correct ?? 8),
        row('Third place', s.bp_third_place_match_correct ?? 10),
        row('Final', s.bp_final_correct ?? 20),
      ],
    },
    {
      title: 'Bonus picks',
      rows: [row('Champion bonus', s.bp_champion_bonus ?? 50), row('Correct penalty call', s.bp_penalty_correct ?? 1)],
    },
  ];
}

/**
 * What Share sends.
 *
 * ⚠ NOT "JOIN MY POOL". The person sharing from Discover is not in it — they
 * are passing it on — and it is not a World Cup pool unless it is one.
 */
export function shareMessage(pool: PreviewPool): { message: string; url: string } {
  const url = `https://sportpool.io/join/${pool.poolCode}`;
  const game = longModeName(poolTypeOf(pool));
  const competition = competitionNameOf(pool);
  const what = [competition, game].filter(Boolean).join(' ');
  const intro = what ? `${pool.poolName} — a ${what} pool on SportPool.` : `${pool.poolName} — a pool on SportPool.`;
  return { message: `${intro}\n\nJoin with code ${pool.poolCode}: ${url}`, url };
}
