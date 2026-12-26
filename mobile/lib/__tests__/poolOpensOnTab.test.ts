// =============================================================
// A pool opened ON a tab lands on that tab (2026-12-26).
// =============================================================
// A pool can be opened on a tab: "Make Predictions" on a pool's long-press menu, Settings
// after creating one, any `?tab=` link. The first time a pool was opened in a run it went wrong,
// because the screen acted before the pool had arrived. Until then its tab list is a guess (a
// World Cup member's five tabs), and the pager is not on screen at all:
//
// - Predictions sat at the same place in the guess and in the real list, so the one scroll fired
//   at a pager that was not there and never fired again: Leaderboard lit, over an empty page;
// - Settings and Duel are not in the guess, so the screen decided the pool had no such tab and
//   went to Leaderboard.
//
// The first half replays the screen's commits against the rules; the second pins that the screen
// is wired to them.
// =============================================================

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { getVisiblePoolTabs, offeredTab, pagerMove, type PoolTabKey } from '../poolTabs';

const GUESS = getVisiblePoolTabs(false, false, false, false, null);
const ADMIN_PICKEM = getVisiblePoolTabs(true, false, false, true, 'pickem');
const ADMIN_LMS = getVisiblePoolTabs(true, false, false, true, 'last_man_standing');
const SHOWDOWN = getVisiblePoolTabs(false, false, false, true, 'showdown');
const WORLD_CUP = getVisiblePoolTabs(false, false, false, false, null);

/** The screen, commit by commit. The pager mounts on its first page, as a ScrollView does. */
function screen(tab: PoolTabKey) {
  let page: number | null = null;
  let landed = false;
  const moves: string[] = [];
  const commit = (list: PoolTabKey[], pagerShown: boolean, swiped = false) => {
    page = pagerShown ? (page ?? 0) : null;
    tab = offeredTab(tab, list, pagerShown);
    const move = pagerMove({ pagerShown, landed, swiped });
    landed = pagerShown;
    if (move === 'jump' || move === 'slide') page = Math.max(0, list.indexOf(tab));
    moves.push(move);
    return { tab, shows: page === null ? null : list[page], move };
  };
  return { commit, moves, choose: (next: PoolTabKey) => (tab = next) };
}

describe('a pool opened on a tab, the first time it loads', () => {
  it.each([
    ['Predictions, in a Last Man Standing pool', 'predictions', ADMIN_LMS],
    ['Predictions, in a Pick’em pool', 'predictions', ADMIN_PICKEM],
    ['Scoring, in a Pick’em pool', 'scoring', ADMIN_PICKEM],
    ['Form, in a World Cup pool', 'form', WORLD_CUP],
    ['Settings, after creating a pool', 'settings', ADMIN_PICKEM],
    ['Duel, in a Showdown pool', 'duel', SHOWDOWN],
    ['The Room, in a Showdown pool', 'room', SHOWDOWN],
  ] as [string, PoolTabKey, PoolTabKey[]][])('%s', (_, tab, list) => {
    const s = screen(tab);
    expect(s.commit(GUESS, false)).toMatchObject({ tab, shows: null, move: 'wait' });
    // Straight there: no slide across a page nothing has filled.
    expect(s.commit(list, true)).toEqual({ tab, shows: tab, move: 'jump' });
  });

  it('a tab this pool does not have goes to its first tab', () => {
    const s = screen('form');
    s.commit(GUESS, false);
    expect(s.commit(ADMIN_LMS, true)).toMatchObject({ tab: 'leaderboard', shows: 'leaderboard' });
  });
});

describe('after that', () => {
  it('a tapped tab slides, and a swiped one is already there', () => {
    const s = screen('predictions');
    s.commit(GUESS, false);
    s.commit(ADMIN_PICKEM, true);
    s.choose('form');
    expect(s.commit(ADMIN_PICKEM, true).move).toBe('slide');
    s.choose('scoring');
    expect(s.commit(ADMIN_PICKEM, true, true).move).toBe('stay');
  });

  it('coming back from "Couldn’t load pool" lands on the same tab again', () => {
    const s = screen('scoring');
    s.commit(ADMIN_PICKEM, true);
    expect(s.commit(ADMIN_PICKEM, false).shows).toBeNull();
    expect(s.commit(ADMIN_PICKEM, true)).toEqual({ tab: 'scoring', shows: 'scoring', move: 'jump' });
  });

  it('a tab that stops being offered gives way to the first one', () => {
    const s = screen('settings');
    s.commit(ADMIN_PICKEM, true);
    expect(s.commit(getVisiblePoolTabs(false, false, false, true, 'pickem'), true).tab).toBe('leaderboard');
  });
});

describe('the pool screen follows the rules', () => {
  const SCREEN = readFileSync(join(__dirname, '..', '..', 'app', 'pool', '[id].tsx'), 'utf8');

  it('knows the pager is on screen only when the pool is', () => {
    expect(SCREEN).toMatch(/const pagerShown = !!data && !error;/);
    expect(SCREEN).toMatch(/if \(error \|\| !data\) \{/);
  });

  it('moves the pager when it appears, not only when the tab changes', () => {
    expect(SCREEN).toMatch(/pagerMove\(\{ pagerShown, landed: pagerLandedRef\.current, swiped: /);
    expect(SCREEN).toMatch(/\}, \[pagerShown, tabIndex, width\]\);/);
    expect(SCREEN.match(/pagerRef\.current\?\.scrollTo/g)).toHaveLength(1);
  });

  it('brings the lit tab into view once the strip has measured its tabs', () => {
    const strip = readFileSync(join(__dirname, '..', '..', 'components', 'pool-detail', 'PoolTabBar.tsx'), 'utf8');
    const reaction = strip.slice(strip.indexOf('useAnimatedReaction(\n'), strip.indexOf('scrollTo(scrollRef'));
    expect(reaction).toMatch(/if \(!current\.measured\) return;/);
    expect(reaction).toMatch(/if \(previous\?\.measured && Math\.abs\(current\.offset - previous\.offset\) < 0\.005\) return;/);
  });

  it('never drops a tab before the pool has loaded', () => {
    expect(SCREEN).toMatch(/const offered = offeredTab\(tab, visibleTabs, !!data\);/);
  });
});
