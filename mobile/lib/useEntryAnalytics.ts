import { fetchEntryAnalytics, type AnalyticsResponse } from './api';
import { useScreenQuery } from './screenQuery';

/** One entry's form stats, cached per entry (screenQuery.ts). */
export function useEntryAnalytics(poolId: string | undefined, entryId: string | undefined) {
  return useScreenQuery<AnalyticsResponse>({
    queryKey: ['entry-analytics', poolId, entryId],
    enabled: !!poolId && !!entryId,
    refetchOnMount: true,
    // This hook always started at `false` while it waited for an entry.
    loadingWhileIdle: false,
    label: '[useEntryAnalytics]',
    errorMessage: 'Failed to load analytics',
    queryFn: () => fetchEntryAnalytics(poolId as string, entryId as string),
  });
}
