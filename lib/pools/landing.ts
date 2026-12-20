// =============================================================
// When a pool's landing page shows (Customize Design step 7)
// =============================================================
// One rule for /play/[slug], its join link and the TV board /tv/[slug] (decision 2: the TV board
// shares the landing page's switch).
//
//   removed  — a super admin took the page down (step 9, landing_takedowns): "This page isn't
//              available". Before everything else — a take-down holds whatever the pool does.
//   finished — the pool is completed (decision 9, Ryan: "a landing page turns off once its pool is
//              completed", and its TV board with it). The Road To Glory is the first.
//   off      — switched off by its admin, reset (the address stays the pool's, decision 5), or the
//              pool is archived.
//   live     — otherwise.
//
// A pool with no address has no page at all (a 404).
// =============================================================

export type LandingState = 'live' | 'off' | 'finished' | 'removed'

export type LandingFields = {
  brand_slug?: string | null
  brand_landing_on?: boolean | null
  status?: string | null
  archived_at?: string | null
  /** The `landing_takedowns(taken_down_at)` embed (220): an object, an array, or nothing. */
  landing_takedowns?: { taken_down_at: string } | { taken_down_at: string }[] | null
}

/** The embed that brings a take-down along with a pool read. */
export const TAKEDOWN_EMBED = 'landing_takedowns(taken_down_at)'

function takenDown(t: LandingFields['landing_takedowns']): boolean {
  return Array.isArray(t) ? t.length > 0 : !!t
}

export function landingState(pool: LandingFields): LandingState {
  if (takenDown(pool.landing_takedowns)) return 'removed'
  if (pool.status === 'completed') return 'finished'
  if (pool.archived_at || !pool.brand_landing_on || !pool.brand_slug) return 'off'
  return 'live'
}
