// The app's Trophy Room sheet says how a badge is earned from its own copy of the rules
// (mobile/lib/badgeCatalog.ts), because the app cannot import the website's XP engine. This fails if
// the copy ever drifts from the website's lists: a badge added, removed, renamed or reworded on one
// side only.

import { describe, expect, it } from 'vitest'

import { BP_BADGE_DEFINITIONS } from '@/app/pools/[pool_id]/analytics/bracketPickerXpSystem'
import { BADGE_DEFINITIONS } from '@/app/pools/[pool_id]/analytics/xpSystem'
import { BADGE_RULES, badgeInfo } from '@/mobile/lib/badgeCatalog'

const WEBSITE = [...BADGE_DEFINITIONS, ...BP_BADGE_DEFINITIONS]

describe("the app's badge rules match the website's", () => {
  it('has the same badges', () => {
    expect(Object.keys(BADGE_RULES).sort()).toEqual(WEBSITE.map((b) => b.id).sort())
  })

  it('says the same name, rule, rarity, tier and XP for each', () => {
    for (const b of WEBSITE) {
      expect(badgeInfo(b.id)).toEqual({
        id: b.id,
        name: b.name,
        xp_bonus: b.xpBonus,
        condition: b.condition,
        rarity: b.rarity,
        tier: b.tier,
      })
    }
  })

  it('knows nothing about an id it has no rule for', () => {
    expect(badgeInfo('not_a_badge')).toBeNull()
  })
})
