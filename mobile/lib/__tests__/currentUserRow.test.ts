/**
 * The "this is you" leaderboard row — its colours, and that every board uses
 * the one rule.
 *
 * ⚠ WHY: three league boards hard-coded the Android tint blended over WHITE, so
 * in dark mode your own row was pale lavender with a near-white name on it
 * (found 2026-12-15). The general board had already been fixed in its own copy.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { currentUserRowColours } from '../../components/pool-detail/currentUserRow';
import { preBlend } from '../../theme/colorMath';
import { resolveColors } from '../../theme/colors';

const borders = { accent: 1.5 };
const light = { colors: resolveColors('light'), borders };
const dark = { colors: resolveColors('dark'), borders };

function luminance(hex: string): number {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('preBlend', () => {
  it('matches the dark values LeaderboardRow had worked out by hand', () => {
    // primary(dark) #5B8AFF over surface(dark) #1C2030
    expect(preBlend('#5B8AFF', '#1C2030', 0.15)).toBe('#25304F');
    expect(preBlend('#5B8AFF', '#1C2030', 0.4)).toBe('#354A83');
  });
  it('is the background at 0 and the foreground at 1', () => {
    expect(preBlend('#5B8AFF', '#1C2030', 0)).toBe('#1C2030');
    expect(preBlend('#5B8AFF', '#1C2030', 1)).toBe('#5B8AFF');
  });
});

describe('currentUserRowColours', () => {
  it('leaves other rows on the plain surface', () => {
    for (const t of [light, dark]) {
      for (const os of ['ios', 'android']) {
        expect(currentUserRowColours(t, false, os)).toEqual({
          backgroundColor: t.colors.surface,
          borderWidth: 0,
          borderColor: 'transparent',
        });
      }
    }
  });

  it('gives Android a solid tint blended over the surface it sits on, in each mode', () => {
    expect(currentUserRowColours(dark, true, 'android')).toEqual({
      backgroundColor: '#25304F',
      borderWidth: 2,
      borderColor: '#354A83',
    });
    const l = currentUserRowColours(light, true, 'android');
    expect(l.backgroundColor).toBe(preBlend(light.colors.primary, '#FFFFFF', 0.15));
    expect(l.borderWidth).toBe(2);
  });

  it('keeps your name readable on your own row on Android, in both modes', () => {
    // The name is drawn in `ink`. The bug was ink(dark) on a light tint: ~1.1:1.
    for (const t of [light, dark]) {
      const bg = currentUserRowColours(t, true, 'android').backgroundColor;
      expect(contrast(t.colors.ink, bg)).toBeGreaterThan(7);
    }
  });

  it('keeps the dark row dark — never the light-mode tint', () => {
    const bg = currentUserRowColours(dark, true, 'android').backgroundColor;
    expect(luminance(bg)).toBeLessThan(0.1);
  });

  it('gives iOS the alpha tint and the accent border', () => {
    expect(currentUserRowColours(dark, true, 'ios')).toEqual({
      backgroundColor: `${dark.colors.primary}14`,
      borderWidth: 1.5,
      borderColor: `${dark.colors.primary}40`,
    });
  });
});

describe('every leaderboard uses the one rule', () => {
  const dir = path.resolve(__dirname, '../../components/pool-detail');
  const BOARDS = [
    'LeaderboardRow.tsx',
    'LeaguePickemLeaderboard.tsx',
    'LeagueTableLeaderboard.tsx',
    'LmsLeaderboard.tsx',
  ];

  it.each(BOARDS)('%s asks currentUserRowColours', (file) => {
    const src = readFileSync(path.join(dir, file), 'utf8');
    expect(src).toMatch(/currentUserRowColours\(theme, isCurrentUser, Platform\.OS\)/);
  });

  it('no board types a current-user tint itself', () => {
    const offenders: string[] = [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsx'))) {
      const src = readFileSync(path.join(dir, file), 'utf8');
      // A backgroundColor chosen by isCurrentUser is the hand-rolled version.
      if (/backgroundColor:\s*isCurrentUser\s*\?/.test(src)) offenders.push(file);
      if (/#E2E6FA|#B1BDF1|#25304F|#354A83/i.test(src)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
