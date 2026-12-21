// =============================================================
// A member's pins in the app (pool order step 5, 2026-12-20)
// =============================================================
// Home and the Pools tab read one store (HomeDataProvider), so a pin set here moves the card on both
// at once, then the website's pin route makes it stick. If the route fails, the card goes back where
// it was and an alert says so. What a card shows of a pin is lib/pinView.ts.
// =============================================================

import { useCallback, useMemo } from 'react';
import { Alert } from 'react-native';

import { setPoolPin } from './api';
import { useHomeData } from './HomeDataProvider';
import { openPoolCount, pinView, type PinView } from './pinView';
import type { PoolSummary } from './useHomeData';

export function usePoolPins() {
  const { data, setPoolPinnedAt } = useHomeData();
  // Counted over every membership, so Home and the Pools tab offer the pin alike.
  const openCount = useMemo(() => openPoolCount(data?.allPools ?? []), [data?.allPools]);

  const viewOf = useCallback((pool: PoolSummary): PinView => pinView(pool, openCount), [openCount]);

  const pinPool = useCallback(
    async (pool: PoolSummary, pin: boolean) => {
      const before = pool.pinnedAt;
      setPoolPinnedAt(pool.poolId, pin ? new Date().toISOString() : null);
      try {
        const res = await setPoolPin(pool.poolId, pin);
        // The stored time, so a second pin keeps its place among the member's pins.
        if (pin && res.pinnedAt) setPoolPinnedAt(pool.poolId, res.pinnedAt);
      } catch (err) {
        console.warn('[usePoolPins]', err);
        setPoolPinnedAt(pool.poolId, before);
        Alert.alert(pin ? 'Couldn’t pin that pool' : 'Couldn’t unpin that pool');
      }
    },
    [setPoolPinnedAt],
  );

  return { viewOf, pinPool };
}
