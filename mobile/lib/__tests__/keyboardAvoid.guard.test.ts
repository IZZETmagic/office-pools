// =============================================================
// No screen may hand the keyboard to Android and hope
// =============================================================
// Ryan, on his Android phone, 2026-12-22: "On Android the keyboard covers the sign-in fields".
// Sign-in, sign-up, the three password-reset screens, join and create-pool all used React
// Native's KeyboardAvoidingView with `behavior={Platform.OS === 'ios' ? 'padding' : undefined}`,
// which does nothing on Android and waits for the window to shrink. The app draws edge-to-edge,
// and edge-to-edge stops it shrinking. They now use `KeyboardAvoid`
// (components/ui/KeyboardAvoid.tsx), which follows the keyboard on Android too.
//
// This fails if any app file gives a KeyboardAvoidingView no behaviour on Android again.
// React Native's KeyboardAvoidingView is still fine where it HAS an Android behaviour: the
// adjust-points sheet and the text-prompt dialog use 'height' inside a Modal, and both were
// checked on the Android emulator the same day.
// =============================================================

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { describe, expect, it } from 'vitest';

function walk(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (name === 'node_modules' || name === '__tests__' || / 2(\.|$)/.test(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

const root = resolve(__dirname, '..', '..');
const files = [...walk(join(root, 'app')), ...walk(join(root, 'components')), ...walk(join(root, 'lib'))];

describe('keyboard avoidance works on Android', () => {
  it('scans a tree that exists', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('no KeyboardAvoidingView is left without a behaviour on Android', () => {
    // `behavior={… ? … : undefined}` in any spelling: the Android half is nothing.
    const offenders = files.filter((f) => /behavior=\{[^}]*:\s*undefined\s*\}/.test(readFileSync(f, 'utf8')));
    expect(offenders.map((f) => f.slice(root.length + 1))).toEqual([]);
  });

  it('the six keyboard screens use KeyboardAvoid', () => {
    for (const f of [
      'app/(auth)/sign-in.tsx',
      'app/(auth)/sign-up.tsx',
      'components/auth/ResetShell.tsx',
      'app/join-pool.tsx',
      'app/create-pool.tsx',
    ]) {
      const src = readFileSync(join(root, f), 'utf8');
      expect(src, f).toMatch(/<KeyboardAvoid[\s>]/);
    }
  });

  it("create-pool (a page sheet on iOS) passes its measured sheet offset", () => {
    // Without it React Native's KeyboardAvoidingView lifts short by the gap above the sheet and
    // Back / Next sit under the keyboard (Ryan, iPhone, 2026-12-22).
    const src = readFileSync(join(root, 'app/create-pool.tsx'), 'utf8');
    expect(src).toMatch(/useSheetOffset\(\)/);
    expect(src).toMatch(/sheetOffset=\{sheet\.sheetOffset\}/);
    expect(src).toMatch(/onLayout=\{sheet\.onLayout\}/);
  });

  it('KeyboardAvoid gives Android the keyboard library and keeps iOS on React Native', () => {
    const src = readFileSync(join(root, 'components/ui/KeyboardAvoid.tsx'), 'utf8');
    expect(src).toMatch(/from 'react-native-keyboard-controller'/);
    expect(src).toMatch(/Platform\.OS === 'ios'/);
    expect(src.match(/behavior="padding"/g)?.length).toBe(2);
  });
});
