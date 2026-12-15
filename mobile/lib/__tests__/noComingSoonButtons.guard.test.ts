// =============================================================
// A member never presses a button that answers "Coming soon"
// =============================================================
// Two of these reached members and sat there for months:
//   · the empty Home's "Create a Pool" and "Join with Code" (from the app's
//     first commit) — the Home of every member whose pools had all finished;
//   · the Pools card's long-press "View Leaderboard" and "Make Predictions".
// Both flows had long existed. A placeholder alert reads as a broken app, and
// nothing failed while it was there (design review 2026-12-13, S-01 / P-02).
//
// So: no `Alert.alert('Coming soon', …)` anywhere in the app a member can
// reach. Developer harness screens (`*-harness.tsx`, `*-playground.tsx`) are
// exempt — they are behind `__DEV__` and are not member surfaces.
// =============================================================

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import { describe, expect, it } from 'vitest';

const MOBILE = join(__dirname, '..', '..');
const ROOTS = ['app', 'components', 'lib'].map((d) => join(MOBILE, d));

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/ \d\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

const isHarness = (path: string) => /-(harness|playground)\.tsx$/.test(path);

describe('no "Coming soon" buttons in member surfaces', () => {
  it('finds no Alert.alert("Coming soon", …) outside developer harnesses', () => {
    const offenders = ROOTS.flatMap((root) => walk(root))
      .filter((path) => !isHarness(path))
      .filter((path) => /Alert\.alert\(\s*['"`]Coming soon/i.test(readFileSync(path, 'utf8')))
      .map((path) => relative(MOBILE, path));
    expect(offenders).toEqual([]);
  });
});
