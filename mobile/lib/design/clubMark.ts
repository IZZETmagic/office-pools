// =============================================================
// How the app draws a club: its crest, or its colour bar
// =============================================================
// ONE SWITCH for every club mark in the app (`components/ui/ClubMark.tsx`).
//
// History, so the next person does not have to dig for it:
//   · until 2026-09-19 the app drew the provider's crests;
//   · 2026-09-19 → 2026-12: colour bars, after the IP audit
//     (drafts/2026-09-13_ip_exposure_audit.md §5);
//   · 2026-12 (design review step 5, programme Decision 18): crests again, on
//     web and app, with the bars kept ready behind this switch.
//
// ⚠ FLIPPING THIS IS NOT THE WHOLE OF "BARS EVERYWHERE". A crest names its club
// by itself and a bar cannot, so the screens where the mark stands ALONE need a
// name or code added first. That design work is Part B of
// drafts/2026-12-14_club_marks_plan.md.
// =============================================================

export type ClubMarkStyle = 'crest' | 'bar';

export const CLUB_MARK_STYLE: ClubMarkStyle = 'crest';
