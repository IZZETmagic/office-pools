import { describe, expect, it } from 'vitest';

import { anyoneHasScored, showsPodium } from '../leaderboardPodium';

const entry = (total_points: number | null) => ({ total_points });

describe('leaderboard podium rule', () => {
  it('shows no podium while everyone is on zero, however many people there are', () => {
    const board = [entry(0), entry(0), entry(0), entry(0), entry(0)];
    expect(anyoneHasScored(board)).toBe(false);
    expect(showsPodium(board)).toBe(false);
  });

  it('treats a missing total as zero, not as a score', () => {
    expect(showsPodium([entry(null), entry(null), entry(0)])).toBe(false);
  });

  it('shows the podium once anybody has scored', () => {
    const board = [entry(3), entry(0), entry(0)];
    expect(anyoneHasScored(board)).toBe(true);
    expect(showsPodium(board)).toBe(true);
  });

  it('counts a negative total as scored (adjustments can take points away)', () => {
    expect(anyoneHasScored([entry(-2), entry(0)])).toBe(true);
  });

  it('never shows a podium for fewer than three people', () => {
    expect(showsPodium([entry(10), entry(5)])).toBe(false);
    expect(showsPodium([])).toBe(false);
  });
});
