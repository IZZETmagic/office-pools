import { describe, expect, it } from 'vitest';

import { bannerScreen, bannerTimeLeft } from '../homeBanner';

describe('bannerScreen', () => {
  it('opens the app\'s own screen where there is one', () => {
    expect(bannerScreen('/pools')).toBe('/(tabs)/pools');
    expect(bannerScreen('/pools/')).toBe('/(tabs)/pools');
    expect(bannerScreen('/activity')).toBe('/(tabs)/activity');
    expect(bannerScreen('/profile')).toBe('/(tabs)/profile');
  });

  it('leaves every other page to the browser', () => {
    for (const path of ['/', '/faq', '/pools/some-id', '/pools?view=x', '/terms#5', '/constructor', '/join/ABC12345'])
      expect(bannerScreen(path)).toBeNull();
  });
});

describe('bannerTimeLeft', () => {
  const now = Date.parse('2027-01-01T12:00:00Z');
  it('counts down to the time, and stops at 0', () => {
    expect(bannerTimeLeft('2027-01-01T12:00:05Z', now)).toBe(5000);
    expect(bannerTimeLeft('2027-01-01T11:00:00Z', now)).toBe(0);
    expect(bannerTimeLeft('not a time', now)).toBe(0);
  });
});
