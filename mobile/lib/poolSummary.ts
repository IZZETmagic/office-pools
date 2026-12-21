// =============================================================
// A CARD FROM THE ROUTE -> THE APP'S `PoolSummary`
// =============================================================
// Item 9, step 5. The cards come from `GET /api/me/pool-cards` — the website's
// card read — so nearly every field arrives already decided. The phone adds two
// things, and only these:
//
//   - the initials on each face, from the member's name;
//   - "needs predictions", which is this app's rule (lib/needsPredictions.ts),
//     applied to the inputs the route sends. Unchanged by step 5.
//
// ⚠ NO REACT NATIVE OR SUPABASE IMPORTS, so the root vitest can reach this file
// (see lib/resultsSections.ts). Types only from useHomeData.
// =============================================================

import type { PoolCardWire } from './api';
import { isAskingForPicks, poolNeedsPredictions } from './needsPredictions';
import { comparePools, type PoolOrderFacts, type PoolSort } from './poolOrder';
import type { FormResult, PoolSummary } from './useHomeData';

export function initialsOf(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function toPoolSummary(card: PoolCardWire): PoolSummary {
  return {
    poolId: card.poolId,
    poolName: card.poolName,
    poolCode: card.poolCode,
    predictionMode: card.predictionMode,
    leagueMode: card.leagueMode,
    brandName: card.brandName,
    brandEmoji: card.brandEmoji,
    brandColor: card.brandColor,
    brandAccent: card.brandAccent ?? null,
    brandLogoUrl: card.brandLogoUrl,
    status: card.status,
    predictionDeadline: card.predictionDeadline,
    tournamentId: card.tournamentId,
    externalLeagueId: card.externalLeagueId,
    memberCount: card.memberCount,
    members: card.members.map((m) => ({
      userId: m.userId,
      initials: initialsOf(m.fullName),
      avatarBuild: m.avatarBuild ?? null,
      avatarColour: m.avatarColour ?? null,
    })),
    currentRank: card.currentRank,
    totalPoints: card.totalPoints,
    level: card.level,
    totalEntries: card.totalEntries,
    hasScoringStarted: card.hasScoringStarted,
    hasSubmittedPredictions: card.hasSubmittedPredictions,
    needsPredictions: poolNeedsPredictions({
      entryCount: card.entryCount,
      predictionMode: card.predictionMode,
      leagueHasSubmitted: card.leagueHasSubmitted,
      progressiveUnsubmitted: card.openRoundUnsubmitted,
      entryHasSubmitted: card.bestEntrySubmitted,
    }),
    picksDue: card.picksDue,
    predictionsCompleted: card.predictionsCompleted,
    predictionsTotal: card.predictionsTotal,
    isSingleDecision: card.isSingleDecision,
    league: card.league,
    role: card.role,
    joinedAt: card.joinedAt,
    isPrivate: card.isPrivate,
    formResults: card.formResults as FormResult[],
    accuracyStats: card.accuracyStats,
    unreadBanterCount: card.unreadBanterCount,
    pinnedAt: card.pinnedAt ?? null,
  };
}

/** What the order reads (lib/poolOrder.ts), from a summary. */
export type OrderablePool = Pick<
  PoolSummary,
  | 'poolName'
  | 'status'
  | 'joinedAt'
  | 'totalPoints'
  | 'needsPredictions'
  | 'picksDue'
  | 'predictionsCompleted'
  | 'predictionDeadline'
  | 'pinnedAt'
>;

/**
 * A pool's order facts — the same ones the website builds from the same card (`orderFactsOf` in
 * lib/pools/poolOrder.ts), so the app and the website list a member's pools in the same order.
 */
export function orderFactsOfSummary(p: OrderablePool): PoolOrderFacts {
  return {
    name: p.poolName,
    status: p.status,
    joinedAt: p.joinedAt,
    totalPoints: p.totalPoints,
    askingForPicks: isAskingForPicks(p),
    picksStarted: p.predictionsCompleted > 0,
    nextLock: p.predictionDeadline,
    pinnedAt: p.pinnedAt ?? null,
  };
}

/**
 * Pools in the one order (lib/poolOrder.ts): Home always takes Smart; the Pools tab takes the
 * member's choice. ⚠ No automatic place for designed pools any more (Ryan, 2026-12-20).
 */
export function sortPools<T extends OrderablePool>(pools: T[], sort: PoolSort = 'smart', now: number = Date.now()): T[] {
  const compare = comparePools(sort, now);
  return pools
    .map((pool) => ({ pool, facts: orderFactsOfSummary(pool) }))
    .sort((a, b) => compare(a.facts, b.facts))
    .map((x) => x.pool);
}
