// The app's "Share standings" posts the leaderboard's points (second full review, R2-03): in
// Showdown, picks + duels. It posted picks only — 4,900 beside a leaderboard 7,900.

import { describe, expect, it } from 'vitest';
import { standingsTop5 } from '../standingsDrop';
import type { LeaderboardEntryCore } from '../api';

function entry(name: string, total: number, duel?: number | null): LeaderboardEntryCore {
  return {
    entry_id: `e-${name}`, entry_name: name, entry_number: 1, member_id: `m-${name}`,
    user_id: `u-${name}`, full_name: name, username: name.toLowerCase(), avatar_colour: null,
    total_points: total, ...(duel === undefined ? {} : { duel_points: duel }),
    current_rank: null, previous_rank: null,
  } as LeaderboardEntryCore;
}

describe('standingsTop5', () => {
  it('Showdown: picks + duel points', () => {
    expect(standingsTop5([entry('Top', 4900, 3000)])[0].points).toBe(7900);
  });

  it('other modes and an older API: unchanged', () => {
    const top = standingsTop5([entry('A', 312), entry('B', 90, 0), entry('C', 50, null)]);
    expect(top.map((t) => t.points)).toEqual([312, 90, 50]);
  });

  it('keeps the response order as the rank, and only five', () => {
    const top = standingsTop5(['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => entry(n, 100 - i)));
    expect(top).toHaveLength(5);
    expect(top.map((t) => t.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(top[0]).toMatchObject({ user_id: 'u-a', name: 'a' });
  });
});
