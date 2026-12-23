// =============================================================
// Last Man Standing — every finished round, read back (the app's copy)
// =============================================================
// The season wall's earlier rounds (Ryan, 2026-12-23, option B). The website sends them slim from
// `/api/pools/[id]/lms/history` (lib/league/lmsHistory.ts builds it); this reads them back into lookups.
//
// ⚠ A COPY of the website's `decodeLmsHistory` — the app cannot import lib/. NO IMPORTS here, so the root
// vitest can load it: lib/league/__tests__/lmsHistoryMirror.guard.test.ts holds the two equal.
// =============================================================

/** A finished round, as the wall's headings need it (`past_rounds` on `/lms`). */
export type LmsPastRound = {
  round_number: number;
  first_matchweek: number;
  last_matchweek: number;
  /** How many took it — all of them when everyone went out in the same week. */
  winners: number;
};

/** [entry, the matchweek they went out (null: never), took the round (1) or not (0)]. */
export type SlimSurvivor = [number, number | null, 0 | 1];
/** [entry, matchweek, club, survived (1) / went out (0) / not settled (null)]. */
export type SlimPick = [number, number, number, 0 | 1 | null];
/** [number, first matchweek, last matchweek, survivors, picks]. */
export type SlimRound = [number, number, number, SlimSurvivor[], SlimPick[]];

export type LmsHistorySlim = {
  v: 1;
  entries: string[];
  clubs: Array<[string, string | null, string | null]>;
  rounds: SlimRound[];
};

export type LmsHistoryPick = {
  name: string;
  abbreviation: string | null;
  crest: string | null;
  result: 'survived' | 'eliminated' | null;
};
export type LmsHistoryRound = {
  roundNumber: number;
  firstMatchweek: number;
  lastMatchweek: number;
  /** By entry: the matchweek they went out (null: never) and whether they took the round. */
  survivors: Map<string, { out: number | null; won: boolean }>;
  /** By `${entryId}:${matchweek}`. */
  picks: Map<string, LmsHistoryPick>;
};

/** The slim shape, back into something a wall can look things up in. */
export function decodeLmsHistory(slim: LmsHistorySlim): LmsHistoryRound[] {
  return slim.rounds.map(([n, first, last, survivors, picks]) => ({
    roundNumber: n,
    firstMatchweek: first,
    lastMatchweek: last,
    survivors: new Map(survivors.map(([e, out, won]) => [slim.entries[e], { out, won: won === 1 }])),
    picks: new Map(
      picks.map(([e, mw, c, r]) => {
        const [name, abbreviation, crest] = slim.clubs[c] ?? ['Unknown club', null, null];
        return [
          `${slim.entries[e]}:${mw}`,
          { name, abbreviation, crest, result: r === 1 ? 'survived' : r === 0 ? 'eliminated' : null },
        ];
      }),
    ),
  }));
}

/** The width earlier rounds take, in columns. */
export function pastColumnCount(rounds: LmsPastRound[]): number {
  return rounds.reduce((n, r) => n + (r.last_matchweek - r.first_matchweek + 1), 0);
}
