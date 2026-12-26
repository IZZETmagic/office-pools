// =============================================================
// WHICH TABS A POOL OFFERS, AND IN WHAT ORDER
// =============================================================
// Lifted out of `PoolTabBar` so it can be TESTED. It is pure logic that lived
// in a component importing React Native, which put it beyond the root runner —
// and it had quietly grown a second consumer that depends on its ORDER: the
// pool screen lands a member on `getVisiblePoolTabs(...)[0]`, so "Duel comes
// first" stopped being a layout detail and became the Showdown landing rule.
//
// ⚠ NOTHING HERE MAY IMPORT REACT NATIVE. That is what keeps it testable, and
// `mobile/lib/__tests__/poolTabs.test.ts` is what it buys.

import { hasLeagueForm } from './leagueForm';

export type PoolTabKey =
  | 'duel'
  | 'room'
  | 'leaderboard'
  | 'predictions'
  | 'form'
  | 'scoring'
  | 'info'
  | 'rounds'
  | 'members'
  | 'fees'
  | 'settings';

export type TabDef = {
  key: PoolTabKey;
  label: string;
  icon: string;
};

// Order matters — this drives the swipe sequence and tab-bar layout.
// 'info' sits AFTER Scoring (the last tab non-admins see today) so it
// becomes the natural "end-of-strip" surface for non-admins. Admins
// then continue into the admin-only Rounds / Members / Settings.
export const ALL_TABS: TabDef[] = [
  // ⚠ FIRST, and only in Showdown. The mode is named after the duel, so the
  // duel is the landing — everything else in the pool is how you train for it.
  // Filtered out everywhere else, so no other mode's tab order moves.
  { key: 'duel', label: 'Duel', icon: 'flame.fill' },
  { key: 'leaderboard', label: 'Leaderboard', icon: 'trophy.fill' },
  // ⚠ Showdown only, and it REPLACES Predictions there rather than joining it.
  // A Showdown member picks from the Duel tab's Your Sheet card; this tab is
  // where they read the week back — their duels, everybody else's, and what
  // each was decided on.
  { key: 'room', label: 'The Room', icon: 'figure.boxing' },
  { key: 'predictions', label: 'Predictions', icon: 'pencil.line' },
  { key: 'form', label: 'Form', icon: 'chart.bar.xaxis' },
  { key: 'scoring', label: 'Scoring', icon: 'list.number' },
  { key: 'info', label: 'Info', icon: 'info.circle.fill' },
  { key: 'rounds', label: 'Rounds', icon: 'calendar.badge.clock' },
  { key: 'members', label: 'Members', icon: 'person.3.fill' },
  { key: 'fees', label: 'Fees', icon: 'dollarsign.circle.fill' },
  { key: 'settings', label: 'Settings', icon: 'gearshape.fill' },
];

export function getVisiblePoolTabs(
  isAdmin: boolean,
  isProgressive: boolean,
  feesEnabled: boolean,
  isLeague = false,
  /**
   * ⚠ READ THE `isLeague` WARNING BELOW BEFORE USING THIS.
   *
   * The rule there is that `leagueMode` must never decide whether a pool IS a
   * league — two production pools carry a season id with a NULL mode and would
   * be thrown back to the World Cup flow. It does NOT say the mode can never be
   * read: choosing between league SURFACES by mode is exactly what
   * `lib/leagueSurface.ts` does, and this is the same question one level up.
   *
   * So: `isLeague` gates the league-ness, `leagueMode` gates a single mode's
   * own tab. A NULL-mode league pool simply gets no Duel tab, which is right —
   * it has no duels.
   */
  leagueMode: 'pickem' | 'showdown' | 'last_man_standing' | 'table' | null = null,
): PoolTabKey[] {
  return ALL_TABS.filter((t) => {
    // The duel is Showdown's whole subject and meaningless anywhere else.
    if (t.key === 'duel') return isLeague && leagueMode === 'showdown';
    if (t.key === 'room') return isLeague && leagueMode === 'showdown';
    // ⚠ AND SHOWDOWN LOSES `predictions`. Its placeholder said "make your picks
    // on the web", which stopped being true the moment the Duel tab started
    // routing into the RN picker — and The Room answers the question that tab
    // was standing in for.
    if (t.key === 'predictions') return !(isLeague && leagueMode === 'showdown');
    if (t.key === 'rounds') return isAdmin && isProgressive;
    if (t.key === 'fees') return isAdmin && feesEnabled;
    if (t.key === 'members' || t.key === 'settings') return isAdmin;
    // ⚠ A LEAGUE POOL'S FORM IS ITS OWN TAB, not the World Cup's. That one reads
    // `entry_xp_state` (accuracy, streak, level, XP), which no league pool has, and
    // showed a confident 0% (hidden 2026-09-02). Pick'em and Showdown have
    // `LeagueFormTab` instead; Table and Last Man Standing have none, and nor does a
    // league pool with no mode stored. Same rule as the website's strip.
    if (t.key === 'form') return !isLeague || hasLeagueForm(leagueMode);
    return true;
  }).map((t) => t.key);
}

// =============================================================
// OPENING A POOL ON A TAB
// =============================================================
// ⚠ UNTIL THE POOL HAS LOADED THE LIST ABOVE IS A GUESS, and the pager is not on screen: the
// screen shows a spinner. Both rules below wait for the pool. Acting on the guess is what opened
// "Make Predictions" on an empty page, and Settings and Duel on Leaderboard (2026-12-26).

/** The tab to be on: the one asked for, unless the loaded pool does not have it. */
export function offeredTab(tab: PoolTabKey, visibleTabs: PoolTabKey[], poolLoaded: boolean): PoolTabKey {
  if (!poolLoaded || visibleTabs.length === 0 || visibleTabs.includes(tab)) return tab;
  return visibleTabs[0];
}

/**
 * What the pager does when it appears, or when the tab changes.
 *
 * - `wait`: it is not on screen, so there is nothing to move;
 * - `jump`: it has just appeared, on its first page: go straight to the tab, whichever it is;
 * - `stay`: a swipe chose the tab, so it is already there;
 * - `slide`: a tapped tab.
 */
export function pagerMove({
  pagerShown,
  landed,
  swiped,
}: {
  pagerShown: boolean;
  /** Has this pager been placed since it appeared? */
  landed: boolean;
  swiped: boolean;
}): 'wait' | 'jump' | 'stay' | 'slide' {
  if (!pagerShown) return 'wait';
  if (!landed) return 'jump';
  return swiped ? 'stay' : 'slide';
}
