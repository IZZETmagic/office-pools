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
import { poolNeedsPredictions } from './needsPredictions';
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
  };
}

/**
 * The default order of every pool list the app draws. The Pools tab re-sorts
 * by the member's chosen mode; `pools` (Home) keeps this one.
 */
export function comparePoolSummaries(a: PoolSummary, b: PoolSummary): number {
  // 1. Branded (sponsored) pools always come first.
  const aBranded = a.brandName ? 0 : 1;
  const bBranded = b.brandName ? 0 : 1;
  if (aBranded !== bBranded) return aBranded - bBranded;

  // 2. Pools that need predictions before ones already submitted.
  if (a.hasSubmittedPredictions !== b.hasSubmittedPredictions) {
    return a.hasSubmittedPredictions ? 1 : -1;
  }

  // 3. Highest total points first.
  if (a.totalPoints !== b.totalPoints) return b.totalPoints - a.totalPoints;

  // 4. Alphabetical by pool name.
  return a.poolName.localeCompare(b.poolName);
}
