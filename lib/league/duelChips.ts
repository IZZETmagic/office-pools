// What a screen says about Showdown's three chips. PURE.
//
// The database decides everything: whether a chip may be played, what it does to a duel and when it comes back
// (migration 238). This turns its rows into the words and states every chip screen shows, so that no two
// screens tell a member different things.
//
// ⚠ `mobile/lib/duelChips.ts` IS A COPY, held to this one by `duelChipsMirror.guard.test.ts`. Edit this file,
// then copy everything from the first import down. It is written with the app's semicolons for that reason.

import { type DuelResult } from './duelPoints';

export type ChipKey = 'stakes' | 'room' | 'call';
/** The order they are always shown in. */
export const CHIP_ORDER: ChipKey[] = ['stakes', 'room', 'call'];
export const CHIP_NAMES: Record<ChipKey, string> = {
  stakes: 'Double Stakes',
  room: 'Take the Room',
  call: 'The Call-Out',
};
/** What each one does, for its sheet. */
export const CHIP_EFFECTS: Record<ChipKey, string> = {
  stakes: 'Win and you get 1,000 instead of 500. Draw or lose and you get nothing.',
  room: 'Your score in this duel is the pool’s middle score. Your own picks still count for your season, so make them too.',
  call: 'Name one match. Whoever scores more on it gets those points again. If you score the same, nothing happens.',
};

/** The same three in the Scoring Rules, where there is room for what happens around them. */
export const CHIP_RULES: Record<ChipKey, string> = {
  stakes: 'Win and you get 1,000 instead of 500. Draw or lose and you get nothing. Your opponent’s points don’t change.',
  room: 'Your score in the duel is the pool’s middle score that week. Your own picks still count for your season. Needs four members.',
  call: 'Name one match. Whoever scores more on it gets those points again in the duel. If you score the same, nothing happens.',
};
export const CHIP_LIMITS =
  'One chip per matchweek, activated before picks lock. It can’t be taken back, and the whole pool can see it.';
export const CHIP_RETURNS =
  'You get a chip back if your opponent leaves, if they make no picks (except Take the Room), or if the match you called out is moved.';

/** Take the Room compares you with the pool, so it needs this many in it. */
const ROOM_MEMBERS = 4;

export type PlayedChip = {
  chipId: string;
  duelId: string;
  matchweek: number;
  half: 1 | 2;
  entryId: string;
  chip: ChipKey;
  /** The called-out match: its number in the matchweek, and 'EVE v AST'. */
  fixture: number | null;
  fixtureLabel: string | null;
  returned: 'opponent_left' | 'match_moved' | 'opponent_no_picks' | 'no_result' | null;
  /** What it did: points paid, the room's score, or bonus points and who got them. Null until the duel settles. */
  effect: number | null;
  effectEntryId: string | null;
};

export type PoolChips = {
  /** The first matchweek with chips, or null in a pool without them. */
  startsAt: number | null;
  lastMatchweek: number;
  memberCount: number;
  /** The matchweek being picked, and the moment its picks lock. */
  open: { matchweek: number; lockAt: string } | null;
  played: PlayedChip[];
};

export const NO_CHIPS: PoolChips = { startsAt: null, lastMatchweek: 0, memberCount: 0, open: null, played: [] };

/** One side of a duel, as the database works it out during the matches and settles it afterwards. */
export type DuelSideScore = {
  picks: number;
  room: number | null;
  call: number;
  score: number;
  effect: number | null;
  effectEntryId: string | null;
};
export type DuelScore = { a: DuelSideScore; b: DuelSideScore | null };

/** Which half of the season a matchweek is in. The same sum as `league_season_half`. */
export function halfOf(matchweek: number, lastMatchweek: number): 1 | 2 {
  return matchweek * 2 <= lastMatchweek ? 1 : 2;
}

/** The last matchweek of that half, and of its chips. */
const halfEnd = (matchweek: number, lastMatchweek: number) =>
  (halfOf(matchweek, lastMatchweek) === 1 ? Math.floor(lastMatchweek / 2) : lastMatchweek);

/** When chips can be played, for the Scoring Rules: this pool's own matchweeks. */
export function chipsRules(startsAt: number, lastMatchweek: number): string {
  const weeks = (from: number, to: number) => (from === to ? `Matchweek ${from}` : `Matchweeks ${from} to ${to}`);
  if (halfOf(startsAt, lastMatchweek) === 2) return `One of each for ${weeks(startsAt, lastMatchweek)}.`;
  const half = Math.floor(lastMatchweek / 2);
  return `One of each per half of the season: ${weeks(startsAt, half)}, then ${half + 1} to ${lastMatchweek}. Unused chips don’t carry over.`;
}

/** An admin's switch, as the database reads it (`league_pool_chips`, migration 239). */
export type ChipsSwitch = {
  /** The first matchweek with chips, or null while they are off. */
  from: number | null;
  /** A draw with chips has opened, so they are on for the season. */
  locked: boolean;
  /** Where they would start if they were turned on now, or null when no matchweek is left. */
  next: number | null;
};

/** What the Settings card says about it. */
export function chipsSwitch(s: ChipsSwitch): { on: boolean; disabled: boolean; line: string } {
  if (s.from === null) return { on: false, disabled: s.next === null, line: 'Off' };
  return { on: true, disabled: s.locked, line: s.locked ? 'On for the season' : `Start at Matchweek ${s.from}` };
}

/** The answer to pressing it: `PATCH /api/pools/:id/chips`. */
export type ChipsAnswer = { ok?: boolean; told?: boolean; chips?: ChipsSwitch | null };

/** What keeps the confirm sheet open, or null when it is finished with. An answer of null is no answer at all. */
export function chipsTurned(a: ChipsAnswer | null): string | null {
  // Pressing again is what tells them: the switch stays where it is and the notice is queued again.
  if (a?.ok) return a.told ? null : 'Saved. Members could not be told. Try again.';
  // Too late, or no matchweek left. The card now says which, and its switch is off limits.
  if (a?.chips && chipsSwitch(a.chips).disabled) return null;
  return 'Could not change chips. Try again.';
}

/**
 * May this member see the chips in a duel?
 *
 * ⚠ ASKED OF THE DUEL, NEVER OF `opponentVisible`. With last week's recap still unread that one says yes about
 * this week's opponent too, and a chip would then give away a walk-out nobody has watched.
 */
export function chipsVisible(i: {
  duelId: string;
  settled: boolean;
  inPlay: boolean;
  revealSeenDuel: string | null;
}): boolean {
  return i.settled || i.inPlay || i.revealSeenDuel === i.duelId;
}

/** Have picks closed for this matchweek? Only the open matchweek can still be picked. */
export function picksClosed(chips: PoolChips, matchweek: number, now: number): boolean {
  return chips.open?.matchweek !== matchweek || Date.parse(chips.open.lockAt) <= now;
}

/** The longest a timer can wait. A longer one fires at once. */
const LONGEST_TIMER = 2 ** 31 - 1;

/**
 * How long a screen waits before looking at the clock again, or null when it already knows `at` has passed.
 *
 * ⚠ COUNTED FROM THE CLOCK, NOT FROM `seen`, the time the screen last looked. A page left open is days behind
 * by the time a new matchweek gives it a new lock, and would notice that one days late.
 */
export function timerTo(at: string | null, seen: number, clock: number): number | null {
  if (at === null || seen >= Date.parse(at)) return null;
  return Math.min(Math.max(Date.parse(at) - clock, 0), LONGEST_TIMER);
}

export type ChipTile = {
  chip: ChipKey;
  state: 'ready' | 'active' | 'used' | 'idle';
  /** The line its sheet shows instead of the button. Null when it can be activated. */
  why: { label: string; value?: string } | null;
};

const points = (n: number) => n.toLocaleString('en-GB');
const RESULT_WORDS: Record<DuelResult, string> = { won: 'Won', tied: 'Drew', lost: 'Lost' };

/** The *Your chips* card, or null when it is not on the page: a pool without chips, or picks have closed. */
export function chipCard(i: {
  chips: PoolChips;
  entryId: string;
  matchweek: number;
  now: number;
  /** Has the member watched this matchweek's walk-out? */
  met: boolean;
  /** Null while the draw is sealed. */
  duel: { duelId: string; opponentId: string | null } | null;
  /** How a duel of theirs ended and what it paid, or null before it settles. */
  outcome: (duelId: string) => { result: DuelResult | 'none'; points: number } | null;
}): { meta: string; warn: boolean; tiles: ChipTile[] } | null {
  const { chips, matchweek } = i;
  if (chips.startsAt === null || picksClosed(chips, matchweek, i.now)) return null;

  if (matchweek < chips.startsAt) {
    const label = `Start at Matchweek ${chips.startsAt}`;
    return { meta: label, warn: false, tiles: CHIP_ORDER.map((chip) => ({ chip, state: 'idle', why: { label } })) };
  }

  const half = halfOf(matchweek, chips.lastMatchweek);
  const end = halfEnd(matchweek, chips.lastMatchweek);
  const mine = chips.played.filter((c) => c.entryId === i.entryId && c.half === half && c.returned === null);
  const active = mine.find((c) => c.matchweek === matchweek);

  const blocked = (chip: ChipKey): ChipTile['why'] => {
    if (active) return { label: 'One chip per matchweek', value: `${CHIP_NAMES[active.chip]} is active` };
    // ⚠ Before "no opponent": that is news too, and the walk-out is where they hear it.
    if (!i.duel || !i.met) return { label: 'Your opponent is still hidden' };
    if (i.duel.opponentId === null) return { label: 'No opponent this week' };
    if (chip === 'room' && chips.memberCount < ROOM_MEMBERS) return { label: 'Needs four members' };
    return null;
  };

  const tiles = CHIP_ORDER.map((chip): ChipTile => {
    const played = mine.find((c) => c.chip === chip);
    if (played && played === active) {
      const label = 'Active this matchweek';
      return { chip, state: 'active', why: played.fixtureLabel ? { label, value: played.fixtureLabel } : { label } };
    }
    if (played) {
      const label = `Used in Matchweek ${played.matchweek}`;
      const o = i.outcome(played.duelId);
      const value = o && o.result !== 'none' ? `${RESULT_WORDS[o.result]}, +${points(o.points)}` : null;
      return { chip, state: 'used', why: value ? { label, value } : { label } };
    }
    const why = blocked(chip);
    return { chip, state: why ? 'idle' : 'ready', why };
  });

  const warn = matchweek === end;
  return { meta: `${CHIP_ORDER.length - mine.length} left · ${warn ? 'last week' : `to MW${end}`}`, warn, tiles };
}

/** One of somebody's three: still theirs to play, on this matchweek's duel, or used in an earlier one. */
export type ChipMark = { chip: ChipKey; state: 'left' | 'active' | 'used'; matchweek: number | null };

type OpponentRow = { entryId: string; name: string; thisWeek: boolean; marks: ChipMark[] };

/** *Opponents' chips*: everyone else's three, this week's opponent first. Null when it is not on the page. */
export function opponentsCard(i: {
  chips: PoolChips;
  /** Everyone in the pool except the member, and where they are on the leaderboard. */
  players: { entryId: string; name: string; rank: number | null }[];
  openMatchweek: number | null;
  inPlayMatchweek: number | null;
  /** Played, but not settled until a postponed match is. */
  waitingMatchweeks: number[];
  /** The member's own duels, and whether the chips in each may be shown yet (`chipsVisible`). */
  mine: { matchweek: number; opponentId: string | null; shown: boolean }[];
}): { meta: string; warn: boolean; rows: OpponentRow[] } | null {
  const { chips } = i;
  const week = i.inPlayMatchweek ?? i.openMatchweek;
  if (week === null || chips.startsAt === null || week < chips.startsAt || i.players.length === 0) return null;

  /**
   * ⚠ ASKED OF THE MEMBER'S OWN DUEL THAT WEEK: a chip played this week is news from a walk-out they may not have
   * watched. With no duel in it, the matchweek has to have started. The list of chips can be newer than the page,
   * and then the duel it gives away is the one that has not arrived.
   */
  const told = (matchweek: number) => {
    if (matchweek === i.inPlayMatchweek || i.waitingMatchweeks.includes(matchweek)) return true;
    return i.mine.find((d) => d.matchweek === matchweek)?.shown ?? matchweek < week;
  };
  const half = halfOf(week, chips.lastMatchweek);
  const played = chips.played.filter((c) => c.half === half && c.returned === null && told(c.matchweek));
  const opponentId = told(week) ? i.mine.find((d) => d.matchweek === week)?.opponentId ?? null : null;

  const last = Number.MAX_SAFE_INTEGER;
  const rows = [...i.players]
    .sort((a, b) =>
      Number(b.entryId === opponentId) - Number(a.entryId === opponentId)
      || (a.rank ?? last) - (b.rank ?? last)
      || a.name.localeCompare(b.name))
    .map(({ entryId, name }) => ({
      entryId,
      name,
      thisWeek: entryId === opponentId,
      marks: CHIP_ORDER.map((chip): ChipMark => {
        const c = played.find((x) => x.entryId === entryId && x.chip === chip);
        return { chip, state: !c ? 'left' : c.matchweek === week ? 'active' : 'used', matchweek: c?.matchweek ?? null };
      }),
    }));

  const end = halfEnd(week, chips.lastMatchweek);
  return { meta: week === end ? 'Last week' : `To MW${end}`, warn: week === end, rows };
}

/** One of those, read aloud. */
export function chipMarkLabel({ chip, state, matchweek }: ChipMark): string {
  return `${CHIP_NAMES[chip]}, ${state === 'used' ? `used in Matchweek ${matchweek}` : state}`;
}

type OnDuel = { chips: PoolChips; duelId: string; youEntry: string; themEntry: string | null; themName: string };

/** The chips on this duel, yours first. */
const onDuel = (i: OnDuel, entryId: string | null) =>
  i.chips.played.filter((c) => c.duelId === i.duelId && c.entryId === entryId);

/** Who played what: only the opponent's until picks close, then both. */
export function playedLines(i: OnDuel & { closed: boolean }): { who: string; chip: ChipKey; value: string | null }[] {
  const line = (who: string, entryId: string | null) => {
    const theirs = onDuel(i, entryId);
    // One that came back may have been followed by another. The one still played is the one that matters.
    const c = theirs.find((x) => x.returned === null) ?? (i.closed ? theirs[0] : undefined);
    if (!c) return [];
    const value = c.returned ? 'Came back' : c.chip === 'stakes' ? '1,000 or 0' : c.fixtureLabel;
    return [{ who, chip: c.chip, value }];
  };
  return [...(i.closed ? line('You', i.youEntry) : []), ...line(i.themName, i.themEntry)];
}

/** The match the opponent has called out in this duel. Nobody else can call it, so its row says whose it is. */
export function takenMatch(i: OnDuel): { fixture: number; by: string } | null {
  const c = onDuel(i, i.themEntry).find((x) => x.chip === 'call' && x.returned === null);
  return c && c.fixture !== null ? { fixture: c.fixture, by: i.themName } : null;
}

/** The matches The Call-Out may name. One that is off is refused by the database, so it is not offered. */
export function callable<T extends { status: string | null }>(matches: T[]): T[] {
  return matches.filter((m) => m.status === 'scheduled');
}

/** The button in a chip's sheet. `match` is the one chosen for The Call-Out, as 'EVE v AST'. */
export function chipButton(chip: ChipKey, i: { locked: boolean; match: string | null }): { label: string; ready: boolean } {
  if (i.locked || chip !== 'call') return { label: `Activate ${CHIP_NAMES[chip]}`, ready: !i.locked };
  return i.match ? { label: `Activate on ${i.match}`, ready: true } : { label: 'Choose a match', ready: false };
}

/** What the sheet says when the database turns a chip down. `takenBy` is the opponent. */
export function refusalLine(reason: string | undefined, takenBy: string): string {
  switch (reason) {
    case 'closed': return 'Picks are locked';
    case 'already_played': return 'One chip per matchweek';
    case 'match_taken': return `${takenBy} called it`;
    case 'wrong_match': return 'Choose another match';
    case 'needs_four': return 'Needs four members';
    case 'no_opponent': return 'No opponent this week';
    default: return 'That didn’t work. Try again.';
  }
}

/** The chip a member has on a duel, for the badge beside their face. One that came back is not on it. */
export function chipOn(chips: PoolChips, duelId: string, entryId: string | null): ChipKey | null {
  if (entryId === null) return null;
  return chips.played.find((c) => c.duelId === duelId && c.entryId === entryId && c.returned === null)?.chip ?? null;
}

/** Whose score is the pool's middle score, and so whose picks this duel does not count. */
export function tookRoom(i: OnDuel): { you: boolean; them: boolean } {
  return {
    you: chipOn(i.chips, i.duelId, i.youEntry) === 'room',
    them: chipOn(i.chips, i.duelId, i.themEntry) === 'room',
  };
}

/** A duel's score, turned to face one of the two. */
export type FacingScore = { you: DuelSideScore; them: DuelSideScore | null };

export function facing(score: DuelScore | null | undefined, youAreA: boolean): FacingScore | null {
  if (!score) return null;
  if (youAreA) return { you: score.a, them: score.b };
  return score.b ? { you: score.b, them: score.a } : null;
}

/**
 * The marks on called-out matches, by match number: who called it, then what it was worth, and to whom when
 * that was not the one who called it.
 *
 * `youName` is for The Room, where every duel has two names and nobody is "you".
 */
export function callMarks(i: OnDuel & { youName?: string; score: FacingScore | null }): Map<number, string> {
  const marks = new Map<number, string>();
  const mark = (entryId: string | null, side: DuelSideScore | null, name: string | null, other: string) => {
    const c = onDuel(i, entryId).find((x) => x.chip === 'call' && x.returned === null);
    if (!c || c.fixture === null) return;
    const bonus = side?.effect ?? 0;
    marks.set(c.fixture, bonus > 0
      ? `${name === null ? 'Your' : `${name}’s`} Call-Out +${bonus}${side?.effectEntryId === entryId ? '' : ` to ${other}`}`
      : `${name ?? 'You'} called it out`);
  };
  mark(i.youEntry, i.score?.you ?? null, i.youName ?? null, i.themName);
  mark(i.themEntry, i.score?.them ?? null, i.themName, i.youName ?? 'you');
  return marks;
}

export type TotalLine = {
  label: string;
  you: string;
  them: string;
  /** Picks that do not count here, because that side took the room. */
  off?: { you: boolean; them: boolean };
};

/** How both sides got to their score, once a chip has changed one. The last line is the header's score. */
export function totalLines(score: FacingScore | null): TotalLine[] {
  if (!score?.them) return [];
  const { you, them } = score;
  const room = you.room !== null || them.room !== null;
  const call = you.call > 0 || them.call > 0;
  if (!room && !call) return [];
  const line = (label: string, of: (s: DuelSideScore) => string): TotalLine => ({ label, you: of(you), them: of(them) });
  return [
    { ...line('Picks', (s) => `${s.picks}`), off: { you: you.room !== null, them: them.room !== null } },
    ...(room ? [line('The room', (s) => (s.room === null ? '—' : `${s.room}`))] : []),
    ...(call ? [line('The Call-Out', (s) => (s.call > 0 ? `+${s.call}` : '—'))] : []),
    line('Duel score', (s) => `${s.score}`),
  ];
}

/** What each chip did, for the recap and the duel page. */
export function chipResults(i: OnDuel): { chip: ChipKey; label: string; value: string }[] {
  const lines = (entryId: string | null, who: string, whose: string) =>
    onDuel(i, entryId).flatMap((c) => {
      if (c.returned === null && c.effect === null) return [];
      const label =
        c.chip === 'stakes' ? `${whose} Double Stakes`
          : c.chip === 'room' ? `${who} took the room`
            : `${whose} Call-Out${c.fixtureLabel ? `, ${c.fixtureLabel}` : ''}`;
      const value =
        c.returned !== null ? 'Came back'
          : c.chip !== 'call' ? points(c.effect ?? 0)
            : !c.effect ? 'No change'
              : `+${points(c.effect)} to ${c.effectEntryId === i.youEntry ? 'you' : i.themName}`;
      return [{ chip: c.chip, label, value }];
    });
  return [...lines(i.youEntry, 'You', 'Your'), ...lines(i.themEntry, i.themName, `${i.themName}’s`)];
}
