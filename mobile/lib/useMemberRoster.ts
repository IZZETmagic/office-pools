import { useFocusEffect } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

import { leaseMemberChanges } from './memberChanges';
import { refetchUnlessNewer, useScreenQuery } from './screenQuery';
import { supabase } from './supabase';

export type RosterEntry = {
  entryId: string;
  entryName: string;
  entryNumber: number;
  scoredTotalPoints: number;
  hasSubmitted: boolean;
};

export type RosterMember = {
  memberId: string;
  userId: string;
  fullName: string;
  username: string;
  role: string;
  isAdmin: boolean;
  joinedAt: string;
  entryCount: number;
  bestPoints: number;
  entries: RosterEntry[];
  /** The colour this member picked — null falls back to the hash of their id. */
  avatarColour: string | null;
  /**
   * Their stored avatar, raw.
   *
   * ⚠ `unknown` until `readStoredAvatarBuild` has checked it against the asset bundle THIS
   * build shipped with — a config written by a newer bundle is a real case, and the answer
   * to it is initials, not a crash.
   */
  avatarBuild: unknown;
};

type DbRow = {
  member_id: string;
  user_id: string;
  role: string;
  joined_at: string;
  users:
    | { full_name: string | null; username: string | null; avatar_colour: string | null; avatar_build: unknown }
    | { full_name: string | null; username: string | null; avatar_colour: string | null; avatar_build: unknown }[]
    | null;
  pool_entries: {
    entry_id: string;
    entry_name: string | null;
    entry_number: number | null;
    scored_total_points: number | null;
    has_submitted_predictions: boolean | null;
  }[] | null;
};

/**
 * Everyone in the pool, with their entries.
 *
 * ⚠ ONE CACHE ENTRY PER POOL (item 8, step 3). Predictions, Info and Members
 * all show the roster, and each copy used to fetch it, then fetch it again on
 * every focus and every member change. One read now serves all three.
 */
export function useMemberRoster(poolId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = rosterQueryKey(poolId ?? '');
  const q = useScreenQuery<RosterMember[]>({
    queryKey,
    enabled: !!poolId,
    label: '[useMemberRoster]',
    errorMessage: 'Failed to load members',
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('pool_members')
        .select(
          'member_id, user_id, role, joined_at, users:user_id(full_name, username, avatar_colour, avatar_build), pool_entries(entry_id, entry_name, entry_number, scored_total_points, has_submitted_predictions)',
        )
        .eq('pool_id', poolId as string);
      if (err) throw err;
      const rows = (data as DbRow[] | null) ?? [];
      const list: RosterMember[] = rows.map((r) => {
        const user = Array.isArray(r.users) ? r.users[0] : r.users;
        const entries = r.pool_entries ?? [];
        // scored_total_points is the column the scorer maintains —
        // total_points is a dead legacy column (0 for every entry)
        const bestPoints = entries.reduce(
          (max, e) => Math.max(max, e.scored_total_points ?? 0),
          0,
        );
        const entryList: RosterEntry[] = entries
          .map((e) => ({
            entryId: e.entry_id,
            entryName: e.entry_name ?? 'Entry',
            entryNumber: e.entry_number ?? 0,
            scoredTotalPoints: e.scored_total_points ?? 0,
            hasSubmitted: !!e.has_submitted_predictions,
          }))
          .sort((a, b) => a.entryNumber - b.entryNumber);
        return {
          memberId: r.member_id,
          userId: r.user_id,
          fullName: user?.full_name ?? 'Member',
          username: user?.username ?? '',
          role: r.role,
          isAdmin: r.role === 'admin',
          joinedAt: r.joined_at,
          entryCount: entries.length,
          avatarColour: user?.avatar_colour ?? null,
          avatarBuild: user?.avatar_build ?? null,
          bestPoints,
          entries: entryList,
        };
      });
      list.sort((a, b) => {
        if (a.bestPoints !== b.bestPoints) return b.bestPoints - a.bestPoints;
        return a.fullName.localeCompare(b.fullName);
      });
      return list;
    },
  });

  // Re-read when the screen regains focus — so a member removed (or added) via
  // the member-detail sub-route shows the moment we navigate back. Skips the
  // first focus: the query has just loaded. ⚠ `cancelRefetch: false`, because
  // up to three copies of this hook regain focus together and must share one
  // read rather than each cancelling the last.
  const initialFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (initialFocus.current) {
        initialFocus.current = false;
        return;
      }
      if (!poolId) return;
      void queryClient.invalidateQueries(
        { queryKey: rosterQueryKey(poolId), exact: true },
        { cancelRefetch: false },
      );
    }, [poolId, queryClient]),
  );

  // Live updates: someone joined, left, or changed role while this list is
  // open. ⚠ ON THE POOL CHANNEL, NOT THE CHANGE FEED (item 7, migration 206):
  // the change-feed listener also fired on every read marker, so one member
  // opening Banter reloaded this list on every co-member's app. Every copy
  // hears it; the first to fire re-reads and the rest stand down.
  useEffect(() => {
    if (!poolId) return;
    return leaseMemberChanges(poolId, (heardAt) => {
      refetchUnlessNewer(queryClient, rosterQueryKey(poolId), heardAt);
    });
  }, [poolId, queryClient]);

  return { members: q.data ?? EMPTY, loading: q.loading, error: q.error, refresh: q.refresh };
}

export function rosterQueryKey(poolId: string) {
  return ['member-roster', poolId] as const;
}

const EMPTY: RosterMember[] = [];
