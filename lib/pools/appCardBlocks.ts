// =============================================================
// THE APP'S POOL CARD STAT STRIP, FOR THE WEBSITE — the one shared copy
// =============================================================
// Design review Decision 22 (2026-12-14, Ryan: "Match exactly"): the website's pool card IS the
// app's Pools-tab card. What each game's strip shows is decided here, on the website side, and the
// website's card computes it on the SERVER (app/dashboard/page.tsx, app/pools/page.tsx) and hands
// the client finished strings — the backend computes once, the page displays.
//
// ⚠ THE APP STILL HAS ITS OWN COPY, mobile/lib/poolCardBlocks.ts (the app cannot import this
// lib/), unchanged so the app needs no update for this step.
// lib/__tests__/appCardRules.parity.test.ts runs BOTH over every game and state and fails if they
// ever give different answers; lib/pools/__tests__/appCardBlocks.test.ts checks what each game
// should show on its own terms, so the two are not merely "the same". When the app reads the
// server's answer instead, its copy goes and this is the only one.
//
// The per-mode reasoning below is the app's, carried over word for word.
// =============================================================

/** The league facts the strip reads — the app card's `league` (lib/pools/appCards.ts). */
export type CardLeagueFacts = {
  leagueMode: string | null
  openMatchweek: number | null
  inPlayMatchweek?: number | null
  matchweekCount: number | null
  showdown: { duelPoints: number; won: number; tied: number; lost: number; recentDuels: string[] } | null
  lms: {
    roundsWon: number
    roundNumber: number | null
    clubsUsed: number
    clubPool: number
    survivorsLeft: number
    roundEntrants: number
    isEliminated: boolean
    /** Optional as the app's are: an older API sends none of these four. */
    eliminatedMatchweek?: number | null
    inRound?: boolean
    clubName?: string | null
    clubCrest?: string | null
  } | null
  table: { spotOn: number; clubCount: number; averageOff: number | null; hasTable: boolean; isFinal: boolean } | null
}

/** What a block renders as. `rank` and `ring` carry their own renderers. */
export type PoolCardBlock =
  | { kind: 'rank'; rank: number | null; totalEntries: number; show: boolean }
  | { kind: 'stat'; label: string; value: string; sub?: string; muted?: boolean; icon?: 'trophy' }
  /** Last Man Standing: the club you are backing, drawn as its crest (its name when it has none). */
  | { kind: 'club'; label: string; name: string; crest: string | null }
  /** Last Man Standing, in the round with no club yet: an amber empty ring. */
  | { kind: 'pick'; label: string }
  | { kind: 'dots'; label: string; palette: 'form' | 'duel'; dots: string[] }
  | { kind: 'ring'; label: string };

/** The subset of a pool the strip reads — every field is on the app card (`AppPoolCard`). */
export type BlockInput = {
  predictionMode: string | null;
  leagueMode: string | null;
  currentRank: number | null;
  totalEntries: number;
  totalPoints: number;
  hasScoringStarted: boolean;
  level: { number: number; name: string } | null;
  formResults: string[];
  league?: CardLeagueFacts | null;
};

function rankBlock(p: BlockInput): PoolCardBlock {
  return {
    kind: 'rank',
    rank: p.currentRank,
    totalEntries: p.totalEntries,
    show: p.hasScoringStarted && p.currentRank !== null && p.totalEntries > 0,
  };
}

const RING: PoolCardBlock = { kind: 'ring', label: 'Picks' };

export function poolCardBlocks(p: BlockInput): PoolCardBlock[] {
  const L = p.league;
  const mode = L?.leagueMode ?? p.leagueMode;

  // ── Showdown ───────────────────────────────────────────────────────────
  // The mode is a LAYER over the weekly accuracy number: a duel pays 500 for a
  // win, 250 for a tie or a bye and 0 for a loss, and that is ADDED to the
  // picks (migration 121). `league_finalize_ranks` ranks on the SUM,
  // `total_points + duel_points`, so the number beside the Rank is the sum —
  // `totalPoints`, the one the Home card and the leaderboard print. Ryan,
  // 2026-12-18: "show the total".
  //
  // ⚠ NOT `duelPoints`. This block led on duel points alone until 18 Dec 2026,
  // on the premise that they lead the ranking. They have not since 31 Aug: in
  // the Prem pool #2 had 3,000 duel points and #3 had 3,500, so the card paired
  // a rank with a number that does not produce it. The duel itself is still
  // here, in Record and Form.
  if (mode === 'showdown' && L?.showdown) {
    const sd = L.showdown;
    return [
      rankBlock(p),
      { kind: 'stat', label: 'Points', value: fmt(p.totalPoints) },
      // Byes are deliberately absent: a bye is not a result, and W/T/L is the
      // record a football follower already reads.
      { kind: 'stat', label: 'Record', value: `${sd.won}-${sd.tied}-${sd.lost}`, sub: 'W-T-L' },
      // ⚠ DUEL dots, not accuracy tiers. Reusing the gold/green/blue of
      // exact/winner_gd/winner would say the two strips mean the same thing.
      { kind: 'dots', label: 'Form', palette: 'duel', dots: sd.recentDuels },
      RING,
    ];
  }

  // ── Last Man Standing ──────────────────────────────────────────────────
  // ⚠ NO RANK BLOCK, and its absence is the decision. The stored rank in this
  // mode is `entry_id` order — every rung of `league_finalize_ranks`' cascade
  // is zero here and the "picked first" rung is infinity, because LMS picks
  // live in `league_lms_picks` and not `league_predictions`. Measured on
  // production 5 Sep 2026. Survival is also binary, so there is no rank to show
  // even if the number were right: numbering three survivors #1/#2/#3 invents a
  // hierarchy the football has not produced.
  //
  // ⚠ AND NO POINTS BLOCK. The mode has none, by design.
  if (mode === 'last_man_standing' && L?.lms) {
    const lms = L.lms;
    const word = lmsWord(lms);
    // Ryan, 2026-12-23 (option A, "In or out"): each tile says what it is. The old strip printed only
    // the small line under each figure, so "Rounds 2 in round 7" read as "2 in 7".
    return [
      // Your place in the round — the first thing a player checks.
      { kind: 'stat', label: 'Round', value: word, sub: lmsRoundLine(lms, word), muted: word === 'Out' },
      // How many are left — the round's drama. Not dimmed once you are out: still worth watching.
      { kind: 'stat', label: 'Still in', value: lmsLeft(lms) },
      // The club you are backing, as its crest, where the picks ring sits on other cards.
      lmsClubBlock(lms, word),
      // The season score — rounds won, the trophies on the leaderboard. Rounds repeat all season
      // (migration 087), so this, not survival, is what the mode is played for.
      { kind: 'stat', label: 'Rounds won', value: fmt(lms.roundsWon), icon: 'trophy' },
    ];
  }

  // ── Predict the Table ──────────────────────────────────────────────────
  // ⚠ NO FORM BLOCK. The mode has no weekly decision, so five dots would be
  // grey from August to May — which is what they were. `spotOn` and
  // `averageOff` are what move instead.
  if (mode === 'table' && L?.table) {
    const t = L.table;
    return [
      rankBlock(p),
      {
        kind: 'stat',
        label: 'Points',
        value: fmt(p.totalPoints),
        // Scoring runs live all season, but `league_standings` is upserted
        // CURRENT STATE, so a June feed correction could restate an award.
        // "Provisional" is that distinction, said out loud.
        sub: t.isFinal ? 'final' : 'provisional',
      },
      spotOnBlock(t),
      {
        kind: 'stat',
        label: 'Avg off',
        value: t.averageOff == null ? '—' : t.averageOff.toFixed(1),
        sub: t.averageOff == null ? undefined : 'places',
        muted: t.averageOff == null,
      },
      RING,
    ];
  }

  // ── League Pick'em ─────────────────────────────────────────────────────
  // The richest league mode: rank, points and form are all real here. Level is
  // the one World Cup block that goes — `entry_xp_state` is never written for a
  // league, so it would be a permanent "Lv.1".
  if (L) {
    return [
      rankBlock(p),
      { kind: 'stat', label: 'Points', value: fmt(p.totalPoints) },
      matchweekBlock(L),
      { kind: 'dots', label: 'Form', palette: 'form', dots: p.formResults },
      RING,
    ];
  }

  // ── World Cup ──────────────────────────────────────────────────────────
  // Unchanged, and reached whenever the server sent no league facts — which
  // includes an API older than that field. Falling back to the shape that has
  // always worked beats blanking a card.
  return [
    rankBlock(p),
    { kind: 'stat', label: 'Points', value: fmt(p.totalPoints) },
    ...(p.level
      ? [{ kind: 'stat' as const, label: p.level.name, value: `Lv.${p.level.number}` }]
      : []),
    { kind: 'dots', label: 'Form', palette: 'form', dots: p.formResults },
    RING,
  ];
}

// ── Last Man Standing, shared by the strip and the Home card ─────────────────────────────────────

type LmsFacts = NonNullable<NonNullable<BlockInput['league']>['lms']>;

/**
 * In, Out, or Next (joined after the round started, so in the next one). ⚠ An API older than
 * 2026-12-23 sends no `inRound`: undefined counts as in, the only answer it could give before.
 */
export function lmsWord(lms: LmsFacts): 'In' | 'Out' | 'Next' {
  if (lms.inRound === false) return 'Next';
  return lms.isEliminated ? 'Out' : 'In';
}

function lmsRoundLine(lms: LmsFacts, word: 'In' | 'Out' | 'Next'): string | undefined {
  if (lms.roundNumber == null) return undefined;
  return `Round ${word === 'Next' ? lms.roundNumber + 1 : lms.roundNumber}`;
}

/** "3 of 3" — or the count alone when the round's size could not be read. */
function lmsLeft(lms: LmsFacts): string {
  return lms.roundEntrants > 0 ? `${lms.survivorsLeft} of ${lms.roundEntrants}` : String(lms.survivorsLeft);
}

function lmsClubBlock(lms: LmsFacts, word: 'In' | 'Out' | 'Next'): PoolCardBlock {
  if (word !== 'In') return { kind: 'stat', label: 'Club', value: '—', sub: 'No club', muted: true };
  // An older API: no club to show, so the picks ring, as before.
  if (lms.clubName === undefined) return RING;
  if (lms.clubName === null) return { kind: 'pick', label: 'Pick a club' };
  return { kind: 'club', label: lms.clubName, name: lms.clubName, crest: lms.clubCrest ?? null };
}

/**
 * Knocked out of the open round: the card's foot says "Out · matchweek 16" in place of "Submitted",
 * which it said before (the picks ring counts "out" as done). Null while in, or waiting for the next round.
 */
export function lmsOut(p: { league?: { lms?: LmsFacts | null } | null }): { matchweek: number | null } | null {
  const lms = p.league?.lms;
  if (!lms || lmsWord(lms) !== 'Out') return null;
  return { matchweek: lms.eliminatedMatchweek ?? null };
}

/** What the Home card's big line says in Last Man Standing, where other games show the rank. */
export type LmsHomeLine = {
  word: 'In' | 'Out' | 'Next';
  /** "3 of 3 left", or "Round 8" for a member waiting for the next round. */
  beside: string;
  /** At the end of the line: your club's crest, an amber ring before you pick, or (older API) the picks ring. */
  end: { kind: 'club'; name: string; crest: string | null } | { kind: 'pick' } | { kind: 'ring' } | null;
  /** The footer's figure in place of "0 pts": rounds won. */
  wins: string;
};

export function lmsHomeLine(p: BlockInput): LmsHomeLine | null {
  const L = p.league;
  const mode = L?.leagueMode ?? p.leagueMode;
  if (mode !== 'last_man_standing' || !L?.lms) return null;
  const lms = L.lms;
  const word = lmsWord(lms);
  const club = lmsClubBlock(lms, word);
  return {
    word,
    beside: word === 'Next' ? (lmsRoundLine(lms, word) ?? 'Next round') : `${lmsLeft(lms)} left`,
    end:
      club.kind === 'club'
        ? { kind: 'club', name: club.name, crest: club.crest }
        : club.kind === 'pick'
          ? { kind: 'pick' }
          : club.kind === 'ring'
            ? { kind: 'ring' }
            : null,
    wins: fmt(lms.roundsWon),
  };
}


/**
 * ⚠ AN UNPLAYED SEASON IS NOT A TABLE FULL OF MISSES. Every club's actual
 * position is NULL until it has a standings row, so a zero here in August would
 * be a judgement on a table nobody has had a chance to be right about.
 */
function spotOnBlock(t: NonNullable<CardLeagueFacts['table']>): PoolCardBlock {
  if (!t.hasTable) return { kind: 'stat', label: 'Spot on', value: '—', sub: 'no table', muted: true };
  if (t.averageOff == null) return { kind: 'stat', label: 'Spot on', value: '—', sub: 'not started', muted: true };
  return { kind: 'stat', label: 'Spot on', value: String(t.spotOn), sub: `of ${t.clubCount}`, muted: t.spotOn === 0 };
}

/**
 * Which matchweek the block shows, and what it says under it.
 *
 * The website's own tile rule is `matchweekTile` (lib/league/matchweekTile.ts);
 * lib/__tests__/appMatchweekBlock.parity.test.ts holds the app's copy to it.
 *
 * IN PLAY WINS. From Friday's first kickoff to Monday night the open matchweek
 * — what you can still pick — is the week AFTER the one being played, so a card
 * showing it says the season is a week further on than the football. Ryan,
 * 2026-08-29: "Why is the premier league in Match week 3?? when teams are only
 * just playing for the second time right now?"
 *
 * ⚠ "3 of 38" IS READ, NEVER WRITTEN AS 38. Twenty clubs play 38 rounds; the
 * Bundesliga and Ligue 1 are eighteen clubs and 34.
 */
export function matchweekBlock(L: CardLeagueFacts): PoolCardBlock {
  const inPlay = L.inPlayMatchweek ?? null;
  if (inPlay !== null) {
    return { kind: 'stat', label: 'Matchweek', value: String(inPlay), sub: 'in play' };
  }
  // Neither in play nor open: every matchweek has been played.
  if (L.openMatchweek == null) {
    return { kind: 'stat', label: 'Matchweek', value: '—', sub: 'Season over', muted: true };
  }
  return {
    kind: 'stat',
    label: 'Matchweek',
    value: String(L.openMatchweek),
    sub: L.matchweekCount ? `of ${L.matchweekCount}` : 'this week',
  };
}

function fmt(n: number): string {
  return n.toLocaleString();
}
