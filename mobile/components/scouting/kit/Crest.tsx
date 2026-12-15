import { ClubMark } from '@/components/ui/ClubMark';

// =============================================================
// A club's mark, in the scouting kit
// =============================================================
// The provider's crest again since 2026-12 (design review step 5, programme
// Decision 18), through the app's one `ClubMark`. From 2026-09-19 until then it
// drew the club's colour bar; the export kept its name throughout because the
// thing it stands for never changed: "the club, as a mark, in the dossier".
//
// ⚠ THE SIZES ARE THE CREST SIZES THE CALLERS USED BEFORE SEPTEMBER (22 in the
// header, 18 in the venue split, 24 in the lean), so `size` is a square box
// again rather than a bar height.
//
// ⚠ DECORATIVE. The club's name sits beside it in every caller, so it is
// silent to screen readers (`ClubMark`'s default role).
//
// ⚠⚠ NO MARK WHEN THERE IS NO CLUB. `league_clubs.crest_url` is nullable and
// the importer fills it from the provider, so a club can arrive without one. A
// reserved empty slot beside a name reads as something that FAILED to load; the
// name simply moves left instead. Hence `missing="none"`.
// =============================================================

export function Crest({
  url,
  /**
   * The fixture's verdict for this side (`fixturePalette`). Only bar mode uses
   * it; a crest is the club's own artwork whatever the opponent wears.
   */
  colour,
  size,
}: {
  url: string | null | undefined;
  colour?: string | null;
  size: number;
}) {
  return <ClubMark url={url} colour={colour} size={size} missing="none" />;
}
