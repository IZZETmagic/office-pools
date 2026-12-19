/**
 * The Automatic / Light / Dark choice (Decision 24) — its rules, and that the
 * app has exactly one switch.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  APPEARANCE_CHOICES,
  parseAppearanceChoice,
  resolveScheme,
  schemeOverride,
} from '../appearance';

describe('parseAppearanceChoice', () => {
  it('reads back the three choices', () => {
    expect(parseAppearanceChoice('automatic')).toBe('automatic');
    expect(parseAppearanceChoice('light')).toBe('light');
    expect(parseAppearanceChoice('dark')).toBe('dark');
  });
  it('treats anything else as Automatic — what the app did before the setting', () => {
    for (const raw of [undefined, null, '', 'system', 'Dark', 'sepia', 1, {}]) {
      expect(parseAppearanceChoice(raw)).toBe('automatic');
    }
  });
});

describe('schemeOverride', () => {
  it('hands the phone nothing for Automatic, and the choice otherwise', () => {
    expect(schemeOverride('automatic')).toBeNull();
    expect(schemeOverride('light')).toBe('light');
    expect(schemeOverride('dark')).toBe('dark');
  });
});

describe('resolveScheme', () => {
  it('lets Light and Dark win over the phone, at once', () => {
    expect(resolveScheme('dark', 'light')).toBe('dark');
    expect(resolveScheme('light', 'dark')).toBe('light');
  });
  it('follows the phone on Automatic, light when the phone says nothing', () => {
    expect(resolveScheme('automatic', 'dark')).toBe('dark');
    expect(resolveScheme('automatic', 'light')).toBe('light');
    expect(resolveScheme('automatic', null)).toBe('light');
    expect(resolveScheme('automatic', undefined)).toBe('light');
  });
});

describe('the choices shown', () => {
  it('are Automatic, Light, Dark — the website order and names', () => {
    expect(APPEARANCE_CHOICES.map((c) => c.label)).toEqual(['Automatic', 'Light', 'Dark']);
    // The website's card (app/profile/_doors/AccountSettings.tsx, Profile → Account) must say the same.
    const web = readFileSync(path.resolve(__dirname, '../../../app/profile/_doors/AccountSettings.tsx'), 'utf8');
    const order = ['Automatic', 'Light', 'Dark'].map((l) => web.indexOf(`label: '${l}'`));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('one switch', () => {
  const root = path.resolve(__dirname, '../..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue;
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  };
  for (const d of ['app', 'components', 'lib', 'hooks', 'theme', 'constants']) walk(path.join(root, d));
  const rel = (p: string) => path.relative(root, p);

  it('only lib/appearanceStore.ts overrides the phone', () => {
    const callers = files.filter((f) => /Appearance\.setColorScheme\(/.test(readFileSync(f, 'utf8')));
    expect(callers.map(rel)).toEqual(['lib/appearanceStore.ts']);
  });

  it("nothing else asks the phone directly — it would ignore the member's choice", () => {
    const readers = files.filter((f) => {
      const src = readFileSync(f, 'utf8');
      return /import\s*\{[^}]*\buseColorScheme\b[^}]*\}\s*from\s*'react-native'/.test(src);
    });
    expect(readers.map(rel).sort()).toEqual(
      // The web-only variant is Expo's web target, not a product surface.
      ['hooks/use-color-scheme.web.ts', 'lib/appearanceStore.ts'].sort(),
    );
  });
});
