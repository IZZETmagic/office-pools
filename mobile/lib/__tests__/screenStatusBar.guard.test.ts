// =============================================================
// Every screen a pool opens claims its own status bar
// =============================================================
// The pool screen (app/pool/[id].tsx) sets WHITE clock and battery glyphs for a designed pool and
// for Showdown, and `expo-status-bar` has no per-screen scope: that leaks onto every light screen
// pushed on top (lib/useScreenStatusBar.ts). Ryan, 2026-12-23, on Customize Design's Colours screen
// in light mode: "the statistics at the top of the phone … remain white … these stats cannot be
// seen". Six more pool screens had the same gap. Each must claim the bar on focus.
// =============================================================

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(process.cwd(), 'mobile');
const POOL = join(ROOT, 'app/pool/[id]');

function screens(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return screens(p);
    return f.endsWith('.tsx') && !f.startsWith('_') ? [p] : [];
  });
}

describe('every screen a pool opens claims its own status bar', () => {
  it('calls useScreenStatusBar, or renders the Customize screen that does', () => {
    const customize = readFileSync(join(ROOT, 'components/customize/CustomizeScreen.tsx'), 'utf8');
    expect(customize).toMatch(/useScreenStatusBar\('auto'\)/);
    const missing = screens(POOL).filter((p) => {
      const src = readFileSync(p, 'utf8');
      return !/useScreenStatusBar\(|<StatusBar\b/.test(src) && !/<CustomizeScreen\b/.test(src);
    });
    expect(missing.map((p) => p.slice(ROOT.length + 1))).toEqual([]);
  });
});
