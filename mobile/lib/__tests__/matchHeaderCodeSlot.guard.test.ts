/**
 * The folded match header's code slot — wide enough for every club code, and
 * still clear of the score.
 *
 * ⚠ WHY: the slot was 58 and "NEW" (59.9) showed as "NE…", Werder as "W…", on
 * both platforms (found 2026-12-15). The widths below were measured from the
 * Nunito Black font file at 23pt with 0.8 tracking — the header's code style —
 * not from a screenshot. Re-measure if the code's font, size or tracking
 * changes.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(
  path.resolve(__dirname, '../../components/match/MatchDetailHeader.tsx'),
  'utf8',
);

function constant(name: string): number {
  const m = src.match(new RegExp(`const ${name} = (\\d+(?:\\.\\d+)?);`));
  if (!m) throw new Error(`${name} not found in MatchDetailHeader.tsx`);
  return Number(m[1]);
}

/** Widest codes, in points. NEW..HAM are in `league_clubs` today; WHU is the widest plausible. */
const WIDEST = { WHU: 63.6, NEW: 59.9, MON: 58.7, WER: 58.7, HAM: 58.4 };

/** "1 - 0" in the folded 23.1pt mono reaches this far either side of centre. */
const SCORE_REACH = 41;

describe('folded match header code slot', () => {
  const CODE_W = constant('CODE_W');
  const SPREAD = constant('COLLAPSED_SPREAD');

  it('holds the widest club code without an ellipsis', () => {
    for (const [code, w] of Object.entries(WIDEST)) {
      expect(CODE_W, code).toBeGreaterThanOrEqual(w + 2);
    }
  });

  it('keeps 10pt between the slot and the score', () => {
    expect(SPREAD - CODE_W / 2 - SCORE_REACH).toBeGreaterThanOrEqual(10);
  });

  it('keeps the folded crest on a 360pt phone', () => {
    // spread + half slot + gap + folded crest, from the centre
    const reach = SPREAD + CODE_W / 2 + constant('CODE_CREST_GAP') + constant('COLLAPSED_CREST');
    expect(180 - reach).toBeGreaterThanOrEqual(24);
  });
});
