// =============================================================
// When a pool's landing page shows (Customize Design step 7)
// =============================================================
// One rule for /play/[slug], its join link and the TV board /tv/[slug] (decision 2: the TV board
// shares the landing page's switch).
//
//   finished — the pool is completed (decision 9, Ryan: "a landing page turns off once its pool is
//              completed", and its TV board with it). The Road To Glory is the first.
//   off      — switched off by its admin, reset (the address stays the pool's, decision 5), or the
//              pool is archived.
//   live     — otherwise.
//
// A take-down (step 9) joins `off` here. A pool with no address has no page at all (a 404).
// =============================================================

export type LandingState = 'live' | 'off' | 'finished'

export type LandingFields = {
  brand_slug?: string | null
  brand_landing_on?: boolean | null
  status?: string | null
  archived_at?: string | null
}

export function landingState(pool: LandingFields): LandingState {
  if (pool.status === 'completed') return 'finished'
  if (pool.archived_at || !pool.brand_landing_on || !pool.brand_slug) return 'off'
  return 'live'
}
