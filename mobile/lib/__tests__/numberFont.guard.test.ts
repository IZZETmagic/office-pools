import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, resolve } from 'path';

// =============================================================
// One number face, named in one place
// =============================================================
// Every rank, score and point in the app is set in Geist Mono through
// `fontFamilies.num` / `fontFamilies.numRegular` (`mobile/theme/typography.ts`),
// the same face the website's `t-num` uses (programme Decision 23).
//
// Until 2026-12 the app made that choice by hand, 53 times:
// `Platform.OS === 'ios' ? 'Menlo-Bold' : 'monospace'`. On Android, 50 of them
// named the system monospace, which has no bold, so every number there was a
// weight lighter than on iPhone and nobody noticed, because tsc, eslint and the
// iPhone simulator are all happy with it. Three others named Roboto Mono, so
// two Android screens disagreed with each other as well.
//
// ⚠ This reads the SOURCE: it fails if any file outside `mobile/theme/` names
// a mono family in a string — Menlo, the system monospace, Roboto Mono, or
// even Geist Mono itself. Use `fontFamilies.num`.
// =============================================================

const MOBILE = resolve(process.cwd(), 'mobile');
const ROOTS = ['app', 'components', 'lib', 'hooks', 'constants'];

// A quoted string that names a mono face. Comments may mention them; code may not.
const FORBIDDEN = /(['"`])(?:[^'"`\n]*?)(Menlo|monospace|RobotoMono|Roboto Mono|GeistMono|Geist Mono|SpaceMono|Courier)(?:[^'"`\n]*?)\1/;

// ⚠ ONE KNOWN EXCEPTION, to remove. `app/create-pool.tsx` still has one
// hand-written choice because another session had unfinished edits to that
// file when step 5 of the design review landed, and the line was left alone so
// their work would merge cleanly. Swap it for `fontFamilies.num` and delete this
// entry; the test below fails if the entry outlives the line.
const KNOWN: Record<string, number> = {
  'app/create-pool.tsx': 1,
};

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__') continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
}

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

function offenders(): Record<string, string[]> {
  const files: string[] = [];
  for (const r of ROOTS) walk(join(MOBILE, r), files);
  const found: Record<string, string[]> = {};
  for (const f of files) {
    const lines = stripComments(readFileSync(f, 'utf8')).split('\n');
    lines.forEach((line, i) => {
      if (FORBIDDEN.test(line)) {
        const rel = relative(MOBILE, f);
        (found[rel] ??= []).push(`${i + 1}: ${line.trim()}`);
      }
    });
  }
  return found;
}

describe('the app names its number face in one place', () => {
  const found = offenders();

  it('no component hand-picks a mono font', () => {
    const unexpected = Object.fromEntries(
      Object.entries(found).filter(([f, hits]) => hits.length !== (KNOWN[f] ?? 0)),
    );
    expect(unexpected).toEqual({});
  });

  it('every known exception still exists (delete the entry once it is fixed)', () => {
    for (const f of Object.keys(KNOWN)) expect(found[f]?.length ?? 0).toBe(KNOWN[f]);
  });

  it('the theme names Geist Mono for both weights', () => {
    const theme = readFileSync(join(MOBILE, 'theme/typography.ts'), 'utf8');
    expect(theme).toMatch(/num:\s*'GeistMono_700Bold'/);
    expect(theme).toMatch(/numRegular:\s*'GeistMono_400Regular'/);
    const layout = readFileSync(join(MOBILE, 'app/_layout.tsx'), 'utf8');
    expect(layout).toMatch(/GeistMono_400Regular,/);
    expect(layout).toMatch(/GeistMono_700Bold,/);
  });
});
