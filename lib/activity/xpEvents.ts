// =============================================================
// An entry's XP events, as stored (entry_xp_state.xp_events, migration 201).
// =============================================================
// The per-match XP and bonus events behind an entry's total XP, kept from the
// calculation the scoring path already runs (computeFullXPBreakdown), so the
// app's Activity feed can be served its "+XP" rows instead of asking
// `/analytics` once per entry. Only events that paid XP are kept — the feed
// never shows the others. Recommendation 5, step 2
// (drafts/2026-12-09_activity_without_per_entry_calls_plan.md).
// =============================================================

import type { BonusXPEvent, MatchXP } from '@/app/pools/[pool_id]/analytics/xpSystem'

export type XpEvents = {
  /** One per match that paid XP: match number, XP after the stage multiplier, tier. */
  match: { n: number; xp: number; tier: string }[]
  /** Streaks, contrarian calls and the rest; `n` is the match it belongs to, if any. */
  bonus: { type: string; label: string; xp: number; n: number | null }[]
}

export function toXpEvents(matchXP: MatchXP[], bonusEvents: BonusXPEvent[]): XpEvents {
  return {
    match: matchXP
      .filter((m) => m.multipliedXP > 0)
      .map((m) => ({ n: m.matchNumber, xp: m.multipliedXP, tier: m.tier })),
    bonus: bonusEvents
      .filter((e) => e.xp > 0)
      .map((e) => ({ type: e.type, label: e.label, xp: e.xp, n: e.matchNumber ?? null })),
  }
}
