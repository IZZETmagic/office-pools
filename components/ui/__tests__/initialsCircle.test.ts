import { describe, expect, it } from 'vitest'

import { initialsCircleColours } from '../Avatar'
import { AVATAR_BACKGROUNDS, AVATAR_COLOUR_NAMES } from '@/lib/design/avatarGradient'
import { contrastRatio } from '@/lib/design/oklch'

// One initials circle on both platforms (design review Decision 21, 2026-12-14): the member's flat
// colour with letters that read on it — the app's recipe. The website used to paint white letters
// on a gradient, and white fails 4.5:1 on every one of the twenty-two colours.

describe('the initials circle', () => {
  it.each(AVATAR_COLOUR_NAMES.map((name, i) => [name, i] as const))('%s: letters read at 4.5:1 or better', (name) => {
    const { background, color } = initialsCircleColours({ user_id: 'any', avatar_colour: name })
    expect(contrastRatio(background, color)).toBeGreaterThanOrEqual(4.5)
  })

  it('is a flat colour, not a gradient', () => {
    const { background } = initialsCircleColours({ user_id: 'u1' })
    expect(AVATAR_BACKGROUNDS).toContain(background)
  })

  it('uses the colour the member picked', () => {
    const picked = AVATAR_COLOUR_NAMES[3]
    expect(initialsCircleColours({ user_id: 'u1', avatar_colour: picked }).background).toBe(AVATAR_BACKGROUNDS[3])
  })

  it("a duel's resolved colour overrides it", () => {
    expect(initialsCircleColours({ user_id: 'u1', avatar_colour: AVATAR_COLOUR_NAMES[3] }, 7).background).toBe(AVATAR_BACKGROUNDS[7])
  })
})
