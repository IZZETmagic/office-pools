import { describe, expect, it } from 'vitest'

import { clubOnSurface } from '@/mobile/lib/design/clubColors'
import { palette as mobilePalette } from '@/mobile/theme/colors'

import { colourOnSurface, contrastRatio } from '../colourOnSurface'

// The website's ring colour must be the app's (colour fixes, 2026-12-16). `colourOnSurface` is a
// hand-written copy of the app's `clubOnSurface` — `mobile/**` does not ship to Vercel — so this
// runs both over every colour a ring is given and both card surfaces, and they must agree exactly.

const RING_COLOURS = [
  '#0F2A44', // a branded pool's navy
  '#3D195B', // Premier League
  '#101215', // Ligue 1
  '#050B5E', // Champions League
  '#7A1020', // Bundesliga
  '#EE2737', // La Liga
  '#0067B1', // Serie A
  '#C9A227', // World Cup
  mobilePalette.primary.light,
  mobilePalette.primary.dark,
  mobilePalette.green.light,
  mobilePalette.accent.light,
]
const SURFACES = [mobilePalette.surface.light, mobilePalette.surface.dark]

describe('colourOnSurface mirrors the app', () => {
  it.each(RING_COLOURS)('%s gives the same answer on both cards', (colour) => {
    for (const surface of SURFACES) {
      expect(colourOnSurface(colour, surface, 3)).toBe(clubOnSurface(colour, surface, 3))
      expect(colourOnSurface(colour, surface)).toBe(clubOnSurface(colour, surface))
    }
  })

  it.each(RING_COLOURS)('%s clears 3:1 on both cards once lifted', (colour) => {
    for (const surface of SURFACES) {
      expect(contrastRatio(colourOnSurface(colour, surface, 3), surface)).toBeGreaterThanOrEqual(3)
    }
  })

  it('leaves a colour that already passes exactly as it was', () => {
    expect(colourOnSurface('#3D195B', mobilePalette.surface.light, 3)).toBe('#3D195B')
  })
})
