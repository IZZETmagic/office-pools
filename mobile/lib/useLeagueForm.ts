import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { fetchLeagueForm, fetchLeagueFormWeek } from './api';
import type { FormFixture, LeagueForm } from './leagueForm';
import type { FormTrophies } from './leagueTrophies';
import { useScreenQuery } from './screenQuery';

// =============================================================
// Your season in a league pool, read when the Form tab is opened
// =============================================================
// GET /api/pools/:id/entries/:entryId/form, and `?matchweek=N` for one opened week. Nothing here is
// loaded with the pool screen, and nothing polls.
//
// ⭐ IT FOLLOWS THE LEADERBOARD, as the website's tab does. `moved` (`formMoved` in `leagueForm.ts`)
// changes whenever the pool's standings or its league's scores do, and the season is read again a few
// seconds later: the same wait and spread the pool screen uses for its other live reads, so one goal
// does not send every phone to the server in the same second.
//
// ⚠ ONLY WHILE THE TAB IS ON SCREEN. A pool tab stays mounted once opened, so without `visible` every
// goal would re-read a season nobody is looking at. What moved in the meantime is read on the way back.
// =============================================================

/** Everything Form holds for one pool. Pull-to-refresh invalidates this. */
export const leagueFormKey = (poolId: string) => ['league-form', poolId] as const;

/** The last part of a week's key. A settled week is never read again; the week in play is. */
const SETTLED = 'settled';
const IN_PLAY = 'in-play';

export function useLeagueForm(poolId: string, entryId: string | null, moved: string, visible: boolean) {
  const queryClient = useQueryClient();
  const query = useScreenQuery<{ form: LeagueForm; trophies: FormTrophies | null }>({
    queryKey: [...leagueFormKey(poolId), entryId, 'season'],
    enabled: !!entryId,
    refetchOnMount: true,
    label: '[useLeagueForm]',
    errorMessage: 'Failed to load your form',
    queryFn: () => fetchLeagueForm(poolId, entryId as string),
  });

  const seen = useRef(moved);
  const wasVisible = useRef(visible);
  useEffect(() => {
    const cameBack = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!visible || seen.current === moved) return;
    const timer = setTimeout(
      () => {
        seen.current = moved;
        void queryClient.invalidateQueries(
          { queryKey: [...leagueFormKey(poolId), entryId], predicate: (q) => !q.queryKey.includes(SETTLED) },
          { cancelRefetch: false },
        );
      },
      cameBack ? 0 : 1500 + Math.random() * 4000,
    );
    return () => clearTimeout(timer);
  }, [moved, visible, poolId, entryId, queryClient]);

  return query;
}

/**
 * One opened week's matches, read only when somebody opens it.
 *
 * ⚠ A SETTLED WEEK IS KEPT FOR GOOD, ONE IN PLAY IS NOT. They are two cache entries, so a week that
 * settles while it is open is read once more, showing what it had until the final numbers land.
 */
export function useFormWeek(poolId: string, entryId: string | null, matchweek: number | null, live: boolean) {
  return useQuery<FormFixture[]>({
    queryKey: [...leagueFormKey(poolId), entryId, matchweek, live ? IN_PLAY : SETTLED],
    enabled: !!entryId && matchweek !== null,
    staleTime: live ? 30_000 : Infinity,
    // Only ever the same week's numbers: another week's matches must not show under this one's heading.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === entryId && previousQuery?.queryKey[3] === matchweek ? previous : undefined,
    queryFn: async () => (await fetchLeagueFormWeek(poolId, entryId as string, matchweek as number)).fixtures,
  });
}
