// =============================================================
// One colour and one mark per competition — the pool card's rail
// =============================================================
// ⚠ MIRRORED FROM lib/design/competitionColor.ts + competitionMark.ts +
// getPoolStripe() in lib/design/poolMode.ts. Mobile is a separate npm project
// with its own lockfile, so it cannot import them. Gate R1 in
// drafts/2026-09-02_rn_league_modes_and_cards_plan.md exists to end this.
// `lib/design/__tests__/competitionMirror.guard.test.ts` fails if the two sides drift.
//
// Keyed by `tournaments.external_league_id` — the api-football league id —
// exactly as the web is, so the colour, the mark and the wizard's crest URL
// cannot come apart.
//
// ## Why the card carries a mark at all
//
// Neither pool card names its competition, so the rail is the whole answer to
// "which league is this?". Colour alone stopped scaling at seven: the rail is a
// gradient, so every colour owns a BAND of lightness rather than a point, and
// La Liga and the Bundesliga shipped 0.069 apart in OKLab — different hex
// strings, one colour on a card. The mark answers it directly.
// =============================================================

import type { ImageSourcePropType } from 'react-native';

import { adjustLightness } from './oklch';

/** api-football league ids, so the numbers below are readable. */
export const LEAGUE_ID = {
  worldCup: 1,
  championsLeague: 2,
  premierLeague: 39,
  ligue1: 61,
  bundesliga: 78,
  serieA: 135,
  laLiga: 140,
} as const;

/**
 * The single colour that stands for a competition on a pool card.
 *
 * ⚠ VALUES ARE THE WEB'S, NOT CHOICES MADE HERE. Each was placed against every
 * other in OKLab — see the header of lib/design/competitionColor.ts for why the
 * Bundesliga is a deep red rather than La Liga's bright one, and why Ligue 1
 * took the near-black the Bundesliga would otherwise pair with its red.
 */
export const COMPETITION_COLOR: Record<number, string> = {
  [LEAGUE_ID.premierLeague]: '#3D195B',
  [LEAGUE_ID.laLiga]: '#EE2737',
  [LEAGUE_ID.bundesliga]: '#7A1020',
  [LEAGUE_ID.serieA]: '#0067B1',
  [LEAGUE_ID.ligue1]: '#101215',
  [LEAGUE_ID.championsLeague]: '#050B5E',
  [LEAGUE_ID.worldCup]: '#C9A227',
};

/**
 * Fallback for a competition nobody has themed yet.
 *
 * A neutral slate rather than a guess — it reads as deliberate, and it is
 * visibly NOT one of the branded competitions, so an unthemed league looks
 * unthemed instead of looking like somebody else's.
 */
export const UNTHEMED_COMPETITION = '#4A5568';

/**
 * How far the stripe's top stop sits above the brand colour, in OKLab
 * lightness. One authored colour, two stops — see ./oklch.
 */
export const STRIPE_TOP_LIFT = 0.14;

export function getCompetitionColor(externalLeagueId: number | null | undefined): string {
  if (externalLeagueId == null) return UNTHEMED_COMPETITION;
  return COMPETITION_COLOR[externalLeagueId] ?? UNTHEMED_COMPETITION;
}

/**
 * The competition's own colour, or null when it has none — for a pool design with no main colour saved
 * (Customize Design: the league's colour stands in; `cardDesign` in lib/poolDesign.ts).
 */
export function leagueColorFor(externalLeagueId: number | null | undefined): string | null {
  if (externalLeagueId == null) return null;
  return COMPETITION_COLOR[externalLeagueId] ?? null;
}

/** The rail's two gradient stops, top first. */
export function getPoolStripe(externalLeagueId: number | null | undefined): [string, string] {
  const brand = getCompetitionColor(externalLeagueId);
  return [adjustLightness(brand, STRIPE_TOP_LIFT), brand];
}

/**
 * What a competition is called, for the rail.
 *
 * ⚠ THIS IS WHAT REPLACED THE MARK. The logos were the provider's artwork,
 * recoloured and committed here — see drafts/2026-09-13_ip_exposure_audit.md.
 * A competition's NAME is a fact and is free to use referentially; its device
 * mark is not. The rail now says the name it always should have said: the card
 * never named its competition, which is the whole reason the mark existed.
 *
 * ⚠ MIRRORED — lib/design/competitionColor.ts holds the same map and the guard
 * test fails if the two drift.
 */
export const COMPETITION_NAME: Record<number, string> = {
  [LEAGUE_ID.premierLeague]: 'PREMIER LEAGUE',
  [LEAGUE_ID.laLiga]: 'LA LIGA',
  [LEAGUE_ID.bundesliga]: 'BUNDESLIGA',
  [LEAGUE_ID.serieA]: 'SERIE A',
  [LEAGUE_ID.ligue1]: 'LIGUE 1',
  [LEAGUE_ID.championsLeague]: 'CHAMPIONS LEAGUE',
  [LEAGUE_ID.worldCup]: 'WORLD CUP',
}

/** The competition's name for the rail, or null for one nobody has named. */
export function getCompetitionName(externalLeagueId: number | null | undefined): string | null {
  if (externalLeagueId == null) return null
  return COMPETITION_NAME[externalLeagueId] ?? null
}

/**
 * A competition's two-letter monogram, for a box too small to hold its name.
 *
 * ⚠ DERIVED FROM THE NAME, not a second list to keep in step. Initials of the
 * first two words — PREMIER LEAGUE → PL, LA LIGA → LL, SERIE A → SA, LIGUE 1 →
 * L1, CHAMPIONS LEAGUE → CL, WORLD CUP → WC — so a competition named above gets
 * a monogram without anybody adding a row here.
 *
 * ⚠ ONE-WORD NAMES NEED THE OVERRIDE. "BUNDESLIGA" derives to BU, which is not
 * what anybody calls it. That is the only case in the seven, and the override
 * exists for it rather than for a rule nobody could state.
 */
const MONOGRAM_OVERRIDE: Record<number, string> = {
  [LEAGUE_ID.bundesliga]: 'BL',
}

export function getCompetitionMonogram(
  externalLeagueId: number | null | undefined,
): string | null {
  if (externalLeagueId == null) return null
  const override = MONOGRAM_OVERRIDE[externalLeagueId]
  if (override) return override
  const name = COMPETITION_NAME[externalLeagueId]
  if (!name) return null
  const words = name.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

/**
 * Every competition with a mark bundled in the app.
 *
 * ⚠ `require` TAKES A LITERAL. Metro resolves these at build time, so the map
 * cannot be built from a template string the way the web's URL is — which also
 * means a competition added to COMPETITION_COLOR without a file here silently
 * gets no mark. That is the fallback below, and it is a real case rather than a
 * defensive branch: a league is a row rather than a deploy, so one can be
 * created in the admin and picked in the wizard before anyone runs
 * `scripts/build-competition-silhouettes.ts` for it.
 *
 * The World Cup is absent on purpose — its mark is an SVG, handled separately
 * in CompetitionRail, because the provider has no usable asset for league 1 and
 * there is no raster to derive.
 */
let markPng: Record<number, ImageSourcePropType> | null = null;

/**
 * The marks, built on first use.
 *
 * ⚠⚠ LAZY ON PURPOSE (2026-12-16). As a module-level object the `require`s ran
 * the moment anything imported this file — and the repo's vitest, which runs
 * the app's pure tests from the root, cannot resolve `@/assets/…png`. Three
 * suites that only want a competition's NAME (poolsFilter, poolPreview,
 * discoverFilter) failed to load the day the marks came back. Metro still sees
 * every literal `require` below and bundles the files exactly as before; they
 * are just not evaluated until a mark is drawn.
 */
function markPngs(): Record<number, ImageSourcePropType> {
  if (markPng) return markPng;
  markPng = {
    // ⭐ RESTORED 2026-12-16 (Ryan: "exactly how it was before we removed them").
    // They came out on 2026-09-19 under the IP review
    // (drafts/2026-09-13_ip_exposure_audit.md §2: the provider's league logos,
    // recoloured and bundled into both binaries); Ryan has chosen them back,
    // knowing that — see Decision 18's note in SPORTPOOL_PROGRAMME.md.
    [LEAGUE_ID.championsLeague]: require('@/assets/competitions/2.png'),
    [LEAGUE_ID.premierLeague]: require('@/assets/competitions/39.png'),
    [LEAGUE_ID.ligue1]: require('@/assets/competitions/61.png'),
    [LEAGUE_ID.bundesliga]: require('@/assets/competitions/78.png'),
    [LEAGUE_ID.serieA]: require('@/assets/competitions/135.png'),
    [LEAGUE_ID.laLiga]: require('@/assets/competitions/140.png'),
  };
  return markPng;
}

/** The bundled PNG mark, or null for the World Cup and anything unbuilt. */
export function getCompetitionMarkPng(
  externalLeagueId: number | null | undefined,
): ImageSourcePropType | null {
  if (externalLeagueId == null) return null;
  return markPngs()[externalLeagueId] ?? null;
}

/** True for the one competition whose mark is drawn rather than derived. */
export function isWorldCupMark(externalLeagueId: number | null | undefined): boolean {
  return externalLeagueId === LEAGUE_ID.worldCup;
}

/** Whether this competition has a mark at all, PNG or SVG. */
export function hasCompetitionMark(externalLeagueId: number | null | undefined): boolean {
  return isWorldCupMark(externalLeagueId) || getCompetitionMarkPng(externalLeagueId) !== null;
}
