// =============================================================
// Every badge's rule, rarity and tier — the app's copy of the website's
// =============================================================
// The rules live with the XP engine on the website (BADGE_DEFINITIONS in
// app/pools/[pool_id]/analytics/xpSystem.ts, BP_BADGE_DEFINITIONS in
// bracketPickerXpSystem.ts). The pool Form tab gets them from the analytics
// API, per pool. The Trophy Room is not in a pool, so it reads them here.
// lib/profile/__tests__/badgeCatalog.guard.test.ts fails if the two lists
// ever disagree: change the website's, then this.
//
// ⚠ THESE ARE WORLD CUP RULES ("Predict all 104 matches"). Every badge held
// today was earned in a World Cup pool, so they describe what happened.
// Badges earned in league pools will need their own wording.
//
// PURE: no React, no Supabase.
// =============================================================

import type { BadgeInfo } from './api';
import { formatBadgeName } from './profileHub';

// ⚠ NO NAMES HERE. A badge's name is its id written out (`formatBadgeName`: bp_world_map → World
// Map), and the guard test checks that matches the website's for every badge. Spelling them out would
// also trip mobileReadsNotDerives.guard: Oracle, Stadium Regular and Legend are level names too.
type Rule = Omit<BadgeInfo, 'id' | 'name' | 'xp_bonus'> & { xpBonus: number };

export const BADGE_RULES: Record<string, Rule> = {
  sharpshooter: { condition: 'Score 2 exact predictions', rarity: 'Uncommon', tier: 'Bronze', xpBonus: 50 },
  oracle: { condition: '3 consecutive correct results', rarity: 'Uncommon', tier: 'Bronze', xpBonus: 75 },
  dark_horse: { condition: 'Correctly predict an upset (<25% crowd)', rarity: 'Rare', tier: 'Silver', xpBonus: 60 },
  ice_breaker: { condition: 'End a cold streak of 5+ misses', rarity: 'Uncommon', tier: 'Bronze', xpBonus: 40 },
  on_fire: { condition: 'Hit a 5-match correct streak', rarity: 'Rare', tier: 'Silver', xpBonus: 80 },
  top_dog: { condition: 'Reach #1 on the leaderboard', rarity: 'Very Rare', tier: 'Gold', xpBonus: 100 },
  globe_trotter: { condition: 'Predict all 12 groups with 50%+ accuracy', rarity: 'Rare', tier: 'Silver', xpBonus: 75 },
  lightning_rod: { condition: 'Submit all predictions before deadline', rarity: 'Common', tier: 'Bronze', xpBonus: 50 },
  stadium_regular: { condition: 'Predict all 104 matches', rarity: 'Uncommon', tier: 'Bronze', xpBonus: 60 },
  showtime: { condition: 'Correct exact score in a knockout match', rarity: 'Very Rare', tier: 'Gold', xpBonus: 80 },
  grand_finale: { condition: 'Correctly predict the World Cup Final result', rarity: 'Legendary', tier: 'Gold', xpBonus: 120 },
  legend: { condition: 'Reach Level 10', rarity: 'Legendary', tier: 'Platinum', xpBonus: 200 },
  bp_cartographer: { condition: 'Perfect Group Order in any group', rarity: 'Uncommon', tier: 'Bronze', xpBonus: 50 },
  bp_world_map: { condition: 'Perfect Group Order in 3+ groups', rarity: 'Rare', tier: 'Silver', xpBonus: 100 },
  bp_bracket_prophet: { condition: 'Bracket survives through R16', rarity: 'Rare', tier: 'Silver', xpBonus: 75 },
  bp_architect: { condition: 'Bracket survives through QF', rarity: 'Very Rare', tier: 'Gold', xpBonus: 100 },
  bp_sniper: { condition: 'Correctly predict champion', rarity: 'Rare', tier: 'Silver', xpBonus: 60 },
  bp_final_four: { condition: 'All 4 semi-finalists correct', rarity: 'Very Rare', tier: 'Gold', xpBonus: 80 },
  bp_perfect_bracket: { condition: 'Every pick correct', rarity: 'Legendary', tier: 'Platinum', xpBonus: 500 },
  bp_upset_specialist: { condition: '3+ underdogs advance beyond expectations', rarity: 'Rare', tier: 'Silver', xpBonus: 60 },
  bp_group_guardian: { condition: 'All 12 groups qualifiers correct', rarity: 'Rare', tier: 'Silver', xpBonus: 75 },
  bp_quick_draw: { condition: 'Submit within first 24 hours', rarity: 'Common', tier: 'Bronze', xpBonus: 25 },
  bp_full_bracket: { condition: 'Submit complete bracket', rarity: 'Common', tier: 'Bronze', xpBonus: 30 },
};

/** A badge as the badge sheet takes it, or null for an id we have no rule for. */
export function badgeInfo(id: string): BadgeInfo | null {
  const rule = BADGE_RULES[id];
  if (!rule) return null;
  return {
    id,
    name: formatBadgeName(id),
    xp_bonus: rule.xpBonus,
    condition: rule.condition,
    rarity: rule.rarity,
    tier: rule.tier,
  };
}
