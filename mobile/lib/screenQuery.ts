// =============================================================
// A SCREEN'S READ, CACHED AND SHARED (item 8, step 3)
// =============================================================
// The pool screen's data hooks were each `useState` + `useEffect` + fetch: every
// copy of a hook fetched for itself (the member list ran three times on one
// screen), and every visit fetched everything again — opening the member page
// or a duel on top of the pool re-read the whole pool detail underneath.
//
// This is the one shape they now share: a react-query entry, so every copy of
// a hook reads one cache entry, and coming back to a screen shows what it had
// instantly. It keeps the return shape the hooks always had
// (`{ data, loading, error, refresh }`), so no screen had to change.
//
// ⚠ `loading` IS THE FIRST LOAD ONLY. The old hooks set it again on every
// refresh, which blanked a tab to a spinner each time; a re-read now keeps the
// data on screen while it runs.
//
// ⚠ `refetchOnMount` IS OFF APP-WIDE (`lib/queryClient.ts`: remounting is
// navigation, not news). Reads whose numbers move with matches (pool detail,
// entries, rounds, form) pass `refetchOnMount: true`, which re-reads on mount
// only when the cache is older than the 30-second stale time.
// =============================================================

import { useQuery, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

export type ScreenQueryOptions<T> = {
  queryKey: QueryKey;
  queryFn: () => Promise<T>;
  /** False until the query has what it needs (a pool id, an entry id). */
  enabled: boolean;
  /** Prefix for the console warning on failure, e.g. '[usePoolRounds]'. */
  label: string;
  /** What `error` says when the failure is not an Error. */
  errorMessage: string;
  /** Re-read on mount when the cache is stale. For numbers that move with matches. */
  refetchOnMount?: boolean;
  /**
   * What `loading` says while the query cannot run yet. The old hooks mostly
   * started at `true` and stayed there until they had an id; one started at
   * `false`. Kept per hook so no screen's first frame changes.
   */
  loadingWhileIdle?: boolean;
};

export type ScreenQuery<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

export function useScreenQuery<T>(o: ScreenQueryOptions<T>): ScreenQuery<T> {
  const query = useQuery({
    queryKey: o.queryKey,
    queryFn: o.queryFn,
    enabled: o.enabled,
    ...(o.refetchOnMount ? { refetchOnMount: true } : {}),
  });

  const { label } = o;
  useEffect(() => {
    if (query.error) console.warn(label, query.error);
  }, [query.error, label]);

  // `refetch` is stable for the life of the observer.
  const { refetch } = query;
  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const loading = o.enabled
    ? query.isPending
    : (o.loadingWhileIdle ?? true) && query.data === undefined;
  const error = query.error
    ? query.error instanceof Error
      ? query.error.message
      : o.errorMessage
    : null;

  return { data: query.data ?? null, loading, error, refresh };
}

/**
 * Re-read a cached query because something changed at `heardAt` — unless the
 * cache already holds data from after that moment.
 *
 * ⚠ FOR LIVE MESSAGES HEARD BY SEVERAL COPIES. Each copy of a hook hears the
 * same message and runs its own (jittered) timer; whichever fires first
 * re-reads, and the rest find newer data and stand down. `cancelRefetch: false`
 * stops a copy firing mid-read from starting a second read.
 */
export function refetchUnlessNewer(
  queryClient: QueryClient,
  queryKey: QueryKey,
  heardAt: number,
): void {
  const state = queryClient.getQueryState(queryKey);
  if (state && state.dataUpdatedAt >= heardAt) return;
  void queryClient.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false });
}
