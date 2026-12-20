import { describe, expect, it } from 'vitest'
import { landingState } from '../landing'

// When a pool's landing page shows (Customize Design step 7). One rule for the page, its join link
// and the TV board.
const live = { brand_slug: 'the-local', brand_landing_on: true, status: 'open', archived_at: null }

describe('landingState', () => {
  it('is live for an open pool whose page is on', () => {
    expect(landingState(live)).toBe('live')
  })

  it('is finished once the pool is completed (decision 9), even with the page on', () => {
    expect(landingState({ ...live, status: 'completed' })).toBe('finished')
    // The Road To Glory, as it is today.
    expect(landingState({ brand_slug: 'road-to-glory', brand_landing_on: true, status: 'completed', archived_at: null })).toBe('finished')
  })

  it('is off when its admin turns it off, after a reset (the address stays), or once archived', () => {
    expect(landingState({ ...live, brand_landing_on: false })).toBe('off')
    expect(landingState({ ...live, brand_landing_on: null })).toBe('off')
    expect(landingState({ ...live, archived_at: '2026-12-20T00:00:00Z' })).toBe('off')
    expect(landingState({ ...live, brand_slug: null })).toBe('off')
  })
})

describe('a take-down (step 9, migration 220)', () => {
  it('is removed, whatever else is true of the pool', () => {
    const down = { taken_down_at: '2026-12-20T00:00:00Z' }
    expect(landingState({ ...live, landing_takedowns: down })).toBe('removed')
    expect(landingState({ ...live, landing_takedowns: [down] })).toBe('removed')
    expect(landingState({ ...live, status: 'completed', landing_takedowns: [down] })).toBe('removed')
    expect(landingState({ ...live, brand_landing_on: false, landing_takedowns: down })).toBe('removed')
  })

  it('an empty embed is no take-down', () => {
    expect(landingState({ ...live, landing_takedowns: [] })).toBe('live')
    expect(landingState({ ...live, landing_takedowns: null })).toBe('live')
  })
})
