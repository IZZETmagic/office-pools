/**
 * What each LEAGUE mode actually asks of a player.
 *
 * The counterpart to `poolModeInfo.ts`, which says of itself: "The copy in this
 * file describes the three bracket modes only; a league has its own explainer."
 * This is that explainer, and until it existed there was a real cost.
 *
 * ⚠ WHY THIS FILE EXISTS. `PoolInfoTab` resolved its copy with
 *
 *     POOL_MODE_INFO[pool.prediction_mode] ?? POOL_MODE_INFO.full_tournament
 *
 * and a league pool's `prediction_mode` is `'league_pickem'`, which is not a key
 * of that record. So every league pool fell through to the fallback and told its
 * members, in the product's own voice, that they were in a Full Tournament pool
 * where "everyone fills in a predicted score for every match — the full group
 * stage and then each knockout round — and it all rides on a single deadline
 * before the tournament starts." Not one clause of that is true of a league.
 *
 * The fallback is not the bug; it is a sensible guard against an unrecognised
 * mode. The bug was having nothing for a mode we ship.
 *
 * ## Keep this in step with two things
 *
 *  1. `LeagueScoringRulesTab`, which states the same mechanics to the same
 *     member on a neighbouring tab. Two screens disagreeing about how a pool
 *     works is worse than either being briefly out of date.
 *
 * ⚠ Showdown's copy USED to promise "everyone plays everyone the same number of
 * times, so nobody gets an easier run than anybody else". True of a fixed
 * roster, and false the moment somebody joins in October — Decision 10 settles
 * that a straggler joins the draw from the next matchweek, which necessarily
 * gives them fewer duels than the members who were there in August.
 *
 * ⚠ 2026-10-04 — AND "DRAWN WHEN THE POOL IS CREATED" WAS NEVER TRUE EITHER, the
 * moment anybody joined late: every join redrew the remaining weeks. Migration
 * 164 made the honest version the rule — a round-robin of everyone in the pool,
 * rebuilt on join or leave until each week is revealed, and fixed once it is.
 * The copy now carries Ryan's sentence for it verbatim, including the pool's
 * own first draw (24 hours before the first kickoff).
 *  2. The engines. Every number quoted in `points` below is a default the SQL
 *     COALESCEs against, not a number this file decides.
 *
 * ⚠ THE REVEAL WAITS A DAY. Migration 123 held the next opponent for 48 hours
 * after the previous matchweek settles, because 119 opened it in the same
 * instant the duel settled — the recap and the next pairing arrived in one
 * breath and there was no gap for anticipation to live in. 129 made it 24 hours
 * (Ryan, 2026-09-01). ⚠ This copy said "two days" until 2026-10-04 while
 * production actually ran 137's 6h47m throwaway — 138 was never applied; 164
 * lands the 24 hours. The copy MUST carry the wait: a member who is not told
 * will read it as the reveal being broken.
 *
 * ⚠ 2026-08-31 — A DUEL IS NOW WORTH 500, AND THERE IS ONLY ONE TABLE.
 * Migration 121 raised a win from 3 to 500 (half a perfect matchweek, since
 * both depths cap at 100 a fixture and a 20-team league plays 10 a week) and
 * changed `league_finalize_ranks` from ranking duel points AHEAD of accuracy to
 * ADDING them to it. So the sentence this file used to carry — "duel points
 * decide the table; the weekly score is the tiebreak" — is retired: they are
 * now one total, and saying otherwise would describe a cascade that no longer
 * exists.
 *
 * It also carries the late-joiner disclosure. Ryan chose to state the cost
 * plainly rather than engineer round it: a member who joins in October plays
 * fewer duels and has fewer points for them, and the copy says so.
 *
 * ⚠ 2026-08-30 — THE DRAW IS NO LONGER PUBLISHED, AND IT OPENS ONE DUEL AT A
 * TIME. Migration 116 sealed it; migration 119 then moved the reveal from
 * "when the matchweek opens for picks" to "when the PREVIOUS matchweek is
 * decided", so the next opponent cannot be known while the current duel is
 * still being played.
 *
 * The copy below must carry both halves — the draw was made at pool creation,
 * and each opponent opens when the last duel is settled. It must NEVER say a
 * pairing happens each week: that is the one sentence that would fail the
 * disclosure gate, because it is a claim about a thing we did not do.
 * `LeagueScoringRulesTab`, `LeagueHowToPlayTab` and `DuelsTab` carry the same
 * sentence and move with this one — `leagueModeCopy.guard.test.ts` enforces it.
 */

export type LeagueMode = 'pickem' | 'showdown' | 'last_man_standing' | 'table'
export type LeagueDepth = 'results' | 'scores' | null

/**
 * Does this game have STANDINGS — an order of players that means something?
 *
 * Every game but Last Man Standing. Survival there is binary: three survivors
 * are equally alive, and numbering them would invent a hierarchy the football
 * hasn't produced (see `LmsLeaderboard.tsx`, "No rank numbers"). So surfaces
 * that rank players ("Share standings", the Banter sidebar's leaderboard) are
 * not offered in it.
 *
 * Takes the raw column: `null` is a World Cup pool, which has standings.
 * Item 9, step 3. The app keeps the same rule in `mobile/lib/leagueStandings.ts`.
 */
export function hasStandings(leagueMode: string | null | undefined): boolean {
  return leagueMode !== 'last_man_standing'
}

export type LeagueModeInfo = {
  label: string
  /** One sentence: what the player is being asked to do. */
  summary: string
  /** The fuller explanation, for surfaces with room to run (Pool Info). */
  description: string
  /** The three things that most change how the mode feels to play. */
  points: string[]
}

/**
 * Depth is part of the identity for the two modes that have picks — a pool
 * where you tap a winner and a pool where you call 3-1 are different games, and
 * a member arriving at Pool Info should be told which one they joined.
 */
export function leagueModeInfo(
  mode: LeagueMode,
  depth: LeagueDepth,
  /** Has this pool got Showdown chips? `pools.league_chips_from` is set (238). */
  chips: boolean,
): LeagueModeInfo {
  // ⚠ `!== 'results'`, NOT `=== 'scores'`. A pool created before migration 077
  // carries NULL depth and the ENGINE reads NULL as Scores, byte for byte (066).
  // The losing form made such a pool describe itself as Results while being
  // scored at Scores — the 2026-08-28 audit called it a deploy blocker, and two
  // production pools are in exactly that state. Guarded by
  // `leagueDepthPolarity.guard.test.ts`.
  const scores = depth !== 'results'

  switch (mode) {
    case 'pickem':
      return {
        label: scores ? 'Matchweek Pick’em · Exact Scores' : 'Matchweek Pick’em',
        summary: scores
          ? 'Members call a scoreline for every fixture, one matchweek at a time.'
          : 'Members call the result of every fixture, one matchweek at a time.',
        description: scores
          ? 'Every matchweek, members put a scoreline on all ten fixtures. Picks open one ' +
            'matchweek at a time and lock an hour before that matchweek’s first kickoff — there is no ' +
            'single season deadline, and nobody can work ahead. Each fixture is scored on a ' +
            'tier: the exact score is worth most, then the right winner with the right goal ' +
            'difference, then just the right winner. The next matchweek opens on its own the ' +
            'moment the last one locks.'
          : 'Every matchweek, members call all ten fixtures Home, Draw or Away. Picks open one ' +
            'matchweek at a time and lock an hour before that matchweek’s first kickoff — there is no ' +
            'single season deadline, and nobody can work ahead. Every fixture is worth the ' +
            'same, so there is nothing to gain from a bolder call than the one you believe. ' +
            'The next matchweek opens on its own the moment the last one locks.',
        points: [
          'One matchweek at a time — you cannot pick ahead.',
          'Locks an hour before the matchweek’s first kickoff, automatically.',
          scores
            ? 'Exact score, right margin, or right winner — only the best tier counts.'
            : 'Every fixture is worth the same.',
        ],
      }

    case 'showdown':
      return {
        label: scores ? 'Showdown · Exact Scores' : 'Showdown',
        summary: 'Members play the matchweek, then go head-to-head with one other member.',
        description:
          (scores
            ? 'Members put a scoreline on all ten fixtures each matchweek, '
            : 'Members call all ten fixtures each matchweek, ') +
          'and are drawn against one other member for that week. Whoever scores more wins the ' +
          'duel — 500 points for a win and 250 for a tie, added to whatever your picks scored ' +
          'that week. A win is worth about half a perfect matchweek, so the duel moves the ' +
          'table further than any single result can. Opponents come from a round-robin of ' +
          'everyone in the pool. It updates when people join or leave, and each week’s ' +
          'pairings are locked when they’re revealed. The first draw is 24 hours before the ' +
          'first kickoff. After that, each opponent is revealed a day after the previous duel ' +
          'is decided, or a day before you pick if a postponement holds that up — so you play ' +
          'one duel at a time, and the wait is on purpose: for a day you know how you did and ' +
          'not yet who is next. The round-robin means everybody meets everybody rather than ' +
          'the same pairs coming round again. With an odd number of members somebody sits out ' +
          'each week and takes 250 — there was no opponent, so there was no defeat. There is ' +
          'one table: your duel points and your weekly scores are the same total. Joining ' +
          'after the season has started means fewer duels than the members who were there ' +
          'from the start, and fewer points to show for them.' +
          (chips ? ' Each half of the season you also get three chips to play on your duels.' : ''),
        points: [
          // ⚠ THE DISCLOSURE GATE LIVES IN THIS SENTENCE. Migration 116 seals the
          // draw and reveals it a matchweek at a time; that passes gate 1 only
          // while the copy says what actually happens. It is a ROUND-ROBIN of
          // whoever is in the pool, rebuilt on every join or leave until each
          // week is revealed and fixed after (164) — never "you have been
          // randomly paired this week", which would be a claim about a thing we
          // did not do, and no longer "drawn up front", which stopped being true
          // the first time anybody joined late.
          'A round-robin of the pool; your next opponent opens a day after the current duel is decided.',
          // The floor clause lives in `description` rather than here — three
          // bullets is the shape, and the headline rule is the settle arm.
          '500 for a win, 250 for a tie — about half a perfect matchweek.',
          'A week with no opponent is worth 250.',
        ],
      }

    case 'last_man_standing':
      return {
        label: 'Last Man Standing',
        summary: 'Members back one club a matchweek to win, and cannot use the same club twice.',
        description:
          'Each matchweek every member picks a single club they think will win. If it wins ' +
          'they go through; a draw or a defeat and they are out of the round. A club can only ' +
          'be used once per round, so the safe picks run out and the choice gets harder as the ' +
          'round goes on. When a round ends everybody goes back in for the next one — an early ' +
          'exit in September does not mean watching until May. There are no points in this ' +
          'mode; members are ranked by rounds won.',
        points: [
          'One club a matchweek, to win.',
          'Each club can only be used once per round.',
          'Rounds repeat, so nobody is out for the season.',
        ],
      }

    case 'table':
      return {
        label: 'Predict the Table',
        summary: 'Members order every club in the division once, and live with it all season.',
        description:
          'One decision, made before the deadline and then watched for the rest of the season: ' +
          'members put every club in the division into the order they think it will finish. ' +
          'Each club placed exactly right is worth full points, and every place out costs some ' +
          'of that, down to nothing. On top of the per-place points there are bonuses for the ' +
          'champion and for naming the clubs in the top and relegation places — those are ' +
          'scored as sets rather than orders, so getting the right clubs in roughly the right ' +
          'region still pays. The prediction is scored against the real league table, so ' +
          'points deductions and the league’s own tiebreakers are reflected exactly.',
        points: [
          'One prediction for the whole season, made once.',
          'Scored against the real table, deductions included.',
          'Top and relegation places are scored as sets, not orders.',
        ],
      }
  }
}
