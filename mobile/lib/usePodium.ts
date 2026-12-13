import { useMemo } from 'react';

import { useHomeData } from '@/lib/HomeDataProvider';
import { podiumFinishes, type Podium } from '@/lib/profileHub';
import type { ArchivedPoolRow } from '@/lib/useArchivedPools';

/**
 * The member's 1st / 2nd / 3rd finishes, for the Trophy Room and its hub tile.
 *
 * Reads `allPools` (every non-archived membership, finished ones included) —
 * `pools` is the active-only view and would never contain a finish.
 *
 * ⚠ THE CALLER PASSES ITS ARCHIVED LIST (`useArchivedPools().rows`). This hook
 * used to read it itself, so the Profile hub, which also needs the list for its
 * Archived tile, read the archived pools twice.
 *
 * ⚠ NULL UNTIL BOTH READS LAND. The archived list decides which finishes count;
 * computing before it arrives would briefly count an archived pool's title and
 * then take it away. (The card route already drops archived pools on the
 * server; this is the second guard, for a pool archived since the cards loaded.)
 */
export function usePodium(archived: ArchivedPoolRow[] | null): Podium | null {
  const { data } = useHomeData();

  return useMemo(() => {
    if (!data || archived === null) return null;
    return podiumFinishes(data.allPools, new Set(archived.map((a) => a.poolId)));
  }, [data, archived]);
}
