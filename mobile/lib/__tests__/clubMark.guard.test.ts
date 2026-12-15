import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, resolve } from 'path';

// =============================================================
// Every club mark goes through `ClubMark`
// =============================================================
// `components/ui/ClubMark.tsx` draws a club's crest (or, with the switch in
// `lib/design/clubMark.ts`, its colour bar), or a nation's flag.
//
// ⚠ WHY THIS EXISTS: when the crests came out in September 2026, three screens
// were missed — the match header, Home's Next kickoff card and the scouting
// report — because each had its own copy of the mark, and a copy is a thing you
// can forget. When they came back in December the same three would have been
// missed again by a plan that counted call sites. One component and this test
// make "every screen" a fact rather than a search.
//
// ⚠ This reads the SOURCE (the components import react-native, which does not
// resolve under plain vitest) — the same technique as the other guards here.
// =============================================================

const MOBILE = resolve(process.cwd(), 'mobile');
const ROOTS = ['app', 'components', 'lib', 'hooks'];

/** The two files allowed to draw a club mark directly. */
const MARK_FILES = new Set(['components/ui/ClubMark.tsx', 'components/ui/ClubBar.tsx']);

/**
 * ⚠ WORLD CUP SURFACES, drawing national FLAGS from `flag_url`. Flags are public
 * domain, never left, and these screens only ever show nations — so they keep
 * their own flag images. A NEW file drawing an image from a flag or crest URL
 * belongs in `ClubMark`, not on this list.
 */
const WORLD_CUP_FLAG_FILES = new Set([
  'components/pool-detail/BracketPickerWizard.tsx',
  'components/pool-detail/GroupStandingsTable.tsx',
  'components/pool-detail/ThirdPlaceTable.tsx',
  'components/pool-detail/SharePredictionSheet.tsx',
  'components/pool-detail/MatchPredictionRow.tsx',
]);

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
}

function sources(): Array<{ rel: string; src: string }> {
  const files: string[] = [];
  for (const r of ROOTS) walk(join(MOBILE, r), files);
  return files.map((f) => ({ rel: relative(MOBILE, f), src: readFileSync(f, 'utf8') }));
}

/** Each `<Image … />` element's own text, up to its closing `>`. */
function imageElements(src: string): string[] {
  const out: string[] = [];
  const re = /<Image\b[\s\S]*?\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) out.push(m[0]);
  return out;
}

describe('club marks go through ClubMark', () => {
  const all = sources();

  it('nothing outside ClubMark draws a ClubBar', () => {
    const hits = all
      .filter(({ rel, src }) => !MARK_FILES.has(rel) && /<ClubBar\b/.test(src))
      .map(({ rel }) => rel);
    expect(hits).toEqual([]);
  });

  it('nothing outside ClubMark draws an image from a crest or flag URL', () => {
    const hits = all
      .filter(({ rel }) => !MARK_FILES.has(rel) && !WORLD_CUP_FLAG_FILES.has(rel))
      .flatMap(({ rel, src }) =>
        imageElements(src)
          .filter((el) => /crest|flag/i.test(el))
          .map((el) => `${rel}: ${el.replace(/\s+/g, ' ').slice(0, 90)}`),
      );
    expect(hits).toEqual([]);
  });

  it('every World Cup exception still draws a flag (prune the list when one stops)', () => {
    for (const rel of WORLD_CUP_FLAG_FILES) {
      const src = all.find((s) => s.rel === rel)?.src ?? '';
      expect(imageElements(src).some((el) => /flag/i.test(el)), rel).toBe(true);
    }
  });

  it('ClubMark fits a crest whole: contain, never cover', () => {
    const src = readFileSync(join(MOBILE, 'components/ui/ClubMark.tsx'), 'utf8');
    const crestImage = imageElements(src).find((el) => /onError/.test(el)) ?? '';
    expect(crestImage).toMatch(/contentFit="contain"/);
  });

  it('the old per-screen TeamMark component is gone', () => {
    const hits = all.filter(({ src }) => /from '@\/components\/ui\/TeamMark'/.test(src)).map((s) => s.rel);
    expect(hits).toEqual([]);
  });
});
