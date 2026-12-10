import {
  fetchBracketAnalytics,
  type BPAnalyticsResponse,
} from './api';
import { useScreenQuery } from './screenQuery';

// ⚠ NOTHING is mirrored from web here any more.
//
// This file used to carry hand-copied copies of TWO web tables — the BP badge
// catalogue and the full XP level ladder, names and thresholds — behind a
// `makeEmptyAnalytics()` fallback. Its own comment gave the reason: the server
// "on older deployments" returned a 404 when no matches had completed.
//
// It does not. `bracket-analytics/route.ts` returns a fully shaped zero-state
// payload, ladder and badge catalogue included, and no route in the repo emits
// the "no completed matches" string the fallback matched on. So the branch was
// unreachable and the tables were stale copies that could only drift from the
// originals — which is exactly how the phone came to show a different level
// name than the web for the same member.
//
// Everything below is READ from the API.
export function useEntryBracketAnalytics(
  poolId: string | undefined,
  entryId: string | undefined,
) {
  // Cached per entry (screenQuery.ts).
  return useScreenQuery<BPAnalyticsResponse>({
    queryKey: ['entry-bracket-analytics', poolId, entryId],
    enabled: !!poolId && !!entryId,
    refetchOnMount: true,
    label: '[useEntryBracketAnalytics]',
    errorMessage: 'Failed to load bracket analytics',
    queryFn: () => fetchBracketAnalytics(poolId as string, entryId as string),
  });
}
