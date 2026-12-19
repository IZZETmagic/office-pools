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
  } | null
  table: { spotOn: number; clubCount: number; averageOff: number | null; hasTable: boolean; isFinal: boolean } | null
}

/** What a block renders as. `rank` and `ring` carry their own renderers. */
export type PoolCardBlock =
  | { kind: 'rank'; rank: number | null; totalEntries: number; show: boolean }
  | { kind: 'stat'; label: string; value: string; sub?: string; muted?: boolean }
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
    return [
      // The season score. Rounds repeat all season (migration 087), so this —
      // not survival — is what the mode is actually played for.
      {
        kind: 'stat',
        label: 'Rounds',
        value: fmt(lms.roundsWon),
        sub: lms.roundNumber != null ? `in ${lms.roundNumber}` : undefined,
      },
      // ⚠ PER ROUND, not per season: a club is spent for the round you spend it
      // in, and a new round opens with everybody back in and every club free.
      // The denominator is the season's own — 20 in England, 18 in Germany.
      clubsBlock(lms.clubsUsed, lms.clubPool),
      {
        kind: 'stat',
        label: 'Still in',
        value: String(lms.survivorsLeft),
        sub: lms.roundEntrants > 0 ? `of ${lms.roundEntrants}` : undefined,
        // Dimmed once you are out: still true, still worth watching, but it has
        // stopped being about you.
        muted: lms.isEliminated,
      },
      RING,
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

function clubsBlock(used: number, pool: number): PoolCardBlock {
  // A denominator of zero would render "7 of 0" — the season's `club_count`
  // could not be read, so the tile shows the count alone rather than a fraction
  // that is arithmetically nonsense.
  if (pool <= 0) return { kind: 'stat', label: 'Clubs', value: String(used), sub: 'used', muted: used === 0 };
  return { kind: 'stat', label: 'Clubs', value: String(used), sub: `of ${pool}`, muted: used === 0 };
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
