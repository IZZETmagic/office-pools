import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

// =============================================================
// A closed bottom sheet must not eat the screen's taps
// =============================================================
// Ryan, 2026-12-21, on his first Android phone: "None of the buttons or
// interactions work on the crews page and when the user chooses to create a new
// pool nothing is selectable there either."
//
// Both screens hold a CLOSED @gorhom/bottom-sheet (index -1) with a
// BottomSheetBackdrop. The backdrop switches its touches off only when
// `animatedIndex <= disappearsOnIndex` (-1) — and on Android a closed sheet can
// settle at -0.9999995984529046, an interpolation rounding error that depends on
// the screen's height. The backdrop then stays touchable at opacity ~0 and
// swallows every tap. Measured on the Pixel 10 emulator: 0 of 3 taps landed;
// with the patch, 3 of 3, and the sheet still opens and still closes on a
// backdrop tap. iOS was never affected.
//
// ⚠ THE `box-none` WRAPPER ON BanterSheet AND ScoutSheet DOES NOT FIX THIS —
// also measured, also 0 of 3. The fix is `patches/@gorhom+bottom-sheet+*.patch`
// (applied by `postinstall: patch-package`), which counts anything within 0.01
// of the closed index as closed. It fixes every sheet in the app at once.
//
// This test fails if the library moves without the patch moving with it:
// patch-package names a patch for one exact version, and an upgrade that
// silently dropped it would bring the dead screens back.
// =============================================================

const MOBILE = resolve(process.cwd(), 'mobile');
const PATCH_LINE = 'animatedIndex.value <= disappearsOnIndex + 0.01';

function lockedVersion(): string {
  const lock = JSON.parse(readFileSync(resolve(MOBILE, 'package-lock.json'), 'utf8'));
  return lock.packages['node_modules/@gorhom/bottom-sheet'].version;
}

describe('the closed-sheet tap patch', () => {
  it('exists for the exact @gorhom/bottom-sheet version the lockfile installs', () => {
    const patch = resolve(MOBILE, 'patches', `@gorhom+bottom-sheet+${lockedVersion()}.patch`);
    expect(
      existsSync(patch),
      `@gorhom/bottom-sheet is now ${lockedVersion()}. Re-check BottomSheetBackdrop's touchability ` +
        'compare and re-make the patch (npx patch-package @gorhom/bottom-sheet) for this version.',
    ).toBe(true);
  });

  it('patches the compare in the source and both compiled builds', () => {
    const patch = readFileSync(resolve(MOBILE, 'patches', `@gorhom+bottom-sheet+${lockedVersion()}.patch`), 'utf8');
    for (const build of [
      'src/components/bottomSheetBackdrop/BottomSheetBackdrop.tsx',
      'lib/module/components/bottomSheetBackdrop/BottomSheetBackdrop.js',
      'lib/commonjs/components/bottomSheetBackdrop/BottomSheetBackdrop.js',
    ]) {
      expect(patch).toContain(`+++ b/node_modules/@gorhom/bottom-sheet/${build}`);
    }
    const added = patch.split('\n').filter((l) => l.startsWith('+') && l.includes(PATCH_LINE));
    expect(added).toHaveLength(3);
  });

  it('is applied on install', () => {
    const pkg = JSON.parse(readFileSync(resolve(MOBILE, 'package.json'), 'utf8'));
    expect(pkg.scripts.postinstall).toContain('patch-package');
  });
});
