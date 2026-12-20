// The design a pool's Customize Design screens edit, read from GET /api/pools/[id]/design — the same
// route the website's pages save through, which also checks the viewer may customize this pool. One
// copy per pool for the menu and its three screens, so a Save on one shows on the menu at once.

import { useCallback, useEffect, useState } from 'react';

import { apiRequest } from './api';
import { savedFromRow, type SavedDesign } from './customizeDesign';

export type DesignState = {
  saved: SavedDesign;
  /** May this viewer turn a landing page on or edit it? (Closed to pool admins until build plan 7–9.) */
  landingAllowed: boolean;
};

const cache = new Map<string, DesignState>();
const listeners = new Map<string, Set<() => void>>();

function publish(poolId: string, state: DesignState) {
  cache.set(poolId, state);
  listeners.get(poolId)?.forEach((l) => l());
}

export function useCustomizeDesign(poolId: string | undefined) {
  const [state, setState] = useState<DesignState | null>(() => (poolId ? cache.get(poolId) ?? null : null));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!poolId) return;
    setError(null);
    try {
      const res = await apiRequest<{ design?: Record<string, unknown>; landingAllowed?: boolean; error?: string }>(
        `/api/pools/${poolId}/design`,
      );
      if (!res.ok || !res.json.design) {
        setError(res.json.error ?? 'Could not load the design.');
        return;
      }
      publish(poolId, { saved: savedFromRow(res.json.design), landingAllowed: res.json.landingAllowed === true });
    } catch {
      setError('Could not load the design.');
    }
  }, [poolId]);

  useEffect(() => {
    if (!poolId) return;
    const sync = () => setState(cache.get(poolId) ?? null);
    const set = listeners.get(poolId) ?? new Set();
    set.add(sync);
    listeners.set(poolId, set);
    sync();
    if (!cache.has(poolId)) void load();
    return () => {
      set.delete(sync);
    };
  }, [poolId, load]);

  const setSaved = useCallback(
    (saved: SavedDesign) => {
      if (!poolId) return;
      publish(poolId, { saved, landingAllowed: cache.get(poolId)?.landingAllowed ?? false });
    },
    [poolId],
  );

  return { state, error, reload: load, setSaved };
}
