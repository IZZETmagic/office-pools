import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

import { deleteEntry as deleteEntryAPI } from './api';
import { getAppUser } from './appUser';
import { useAuth } from './auth';
import { leaseBroadcast } from './realtimeLease';
import { supabase } from './supabase';

export type PoolEntry = {
  entryId: string;
  entryName: string;
  entryNumber: number;
  hasSubmittedPredictions: boolean;
  totalPoints: number;
  predictionsSubmittedAt: string | null;
  /** Mirrors pool_entries.fee_paid. Drives the per-entry Paid / Unpaid
   *  badge in PoolInfoTab's Fees & Prize Pool card. */
  feePaid: boolean;
};

type PoolEntriesData = {
  memberId: string | null;
  entries: PoolEntry[];
  username: string;
};

export function poolEntriesQueryKey(poolId: string, authUserId: string) {
  return ['pool-entries', poolId, authUserId] as const;
}

/**
 * My entries in one pool.
 *
 * ⚠ ONE READ, SHARED (item 8, step 1). Up to four tabs on the pool screen call
 * this (Predictions, Form, Info, Settings), and each copy used to run its own
 * three sequential reads (user id, membership, entries) on open and again after
 * every leaderboard push: about twelve requests where two do. Now every copy
 * reads one react-query entry keyed on the pool and the signed-in member, and
 * the user id comes from the shared `appUser` cache.
 *
 * ⚠ KEYED ON THE AUTH USER'S ID, NOT THE `user` OBJECT. A token refresh hands
 * out a new `user` object for the same person, and depending on the object
 * reloaded every copy of this hook each time the token refreshed.
 */
export function usePoolEntries(poolId: string | undefined) {
  const { user } = useAuth();
  const authUserId = user?.id ?? null;
  const queryClient = useQueryClient();
  const enabled = !!poolId && !!authUserId;
  const queryKey = poolEntriesQueryKey(poolId ?? '', authUserId ?? '');

  const query = useQuery({
    queryKey,
    enabled,
    // Points move with matches: re-read on mount when older than the stale
    // time (step 3; the app default is never, see lib/queryClient.ts).
    refetchOnMount: true,
    queryFn: async (): Promise<PoolEntriesData> => {
      const me = await getAppUser(queryClient, authUserId as string);
      const username = me.username ?? 'Entry';

      const { data: memberRow, error: memberErr } = await supabase
        .from('pool_members')
        .select('member_id')
        .eq('pool_id', poolId as string)
        .eq('user_id', me.userId)
        .maybeSingle();
      if (memberErr) throw memberErr;
      if (!memberRow) return { memberId: null, entries: [], username };
      const mId = (memberRow as { member_id: string }).member_id;

      const { data: entryRows, error: entryErr } = await supabase
        .from('pool_entries')
        .select(
          'entry_id, entry_name, entry_number, has_submitted_predictions, scored_total_points, predictions_submitted_at, fee_paid',
        )
        .eq('member_id', mId)
        .order('entry_number', { ascending: true });
      if (entryErr) throw entryErr;

      return {
        memberId: mId,
        username,
        entries: ((entryRows ?? []) as Array<{
          entry_id: string;
          entry_name: string;
          entry_number: number;
          has_submitted_predictions: boolean;
          scored_total_points: number | null;
          predictions_submitted_at: string | null;
          fee_paid: boolean | null;
        }>).map((r) => ({
          entryId: r.entry_id,
          entryName: r.entry_name,
          entryNumber: r.entry_number,
          hasSubmittedPredictions: r.has_submitted_predictions,
          totalPoints: r.scored_total_points ?? 0,
          predictionsSubmittedAt: r.predictions_submitted_at,
          feePaid: !!r.fee_paid,
        })),
      };
    },
  });

  const entries = query.data?.entries ?? EMPTY_ENTRIES;
  const memberId = query.data?.memberId ?? null;
  const username = query.data?.username ?? 'Entry';
  const loading = enabled && query.isPending;
  const error =
    query.error instanceof Error ? query.error.message : query.error ? 'Failed to load entries' : null;
  useEffect(() => {
    if (query.error) console.warn('[usePoolEntries]', query.error);
  }, [query.error]);

  // Re-read after this member's own change. Every copy sees the result.
  const refetchRef = useRef(query.refetch);
  refetchRef.current = query.refetch;
  const load = useCallback(async () => {
    await refetchRef.current();
  }, []);

  // ⚠ BROADCAST, NOT `postgres_changes` — changed 2026-09-02, and the reason is
  // measured rather than stylistic.
  //
  // This used to subscribe to `pool_entries` changes filtered to the viewer's
  // own `member_id`. The filter was doing less than it looked: PostgREST
  // decodes the WAL for EVERY write to a replicated table and evaluates RLS
  // per subscriber, then applies the filter — so the cost is paid whether or
  // not a row matches. And `pool_entries` is written by the scoring path:
  //
  //   pool_entries   1,885,651 writes   32.9% of ALL replicated writes
  //
  // second only to presence, and the single largest thing mobile was keeping in
  // the publication. Supabase's own guidance is unambiguous — Broadcast is "the
  // recommended method for scalability and security"; `postgres_changes` "does
  // not scale as well".
  //
  // ## What replaces each of the three things the old subscription did
  //
  //   (c) points from a recalculation → the `pool:{id}:leaderboard` broadcast,
  //       which already carries totals and ranks in the payload (migration 060)
  //       and which `usePoolDetail` has been reading since 2026-07-29.
  //
  //   (a) Stop Participating clearing entries, and
  //   (b) another DEVICE adding or renaming an entry
  //       → a focus refetch. Both are rare, deliberate actions, and this hook
  //       already refreshes eagerly after the viewer's own mutations — so the
  //       only case that changes is *another* device, which now updates when
  //       the screen is focused rather than within the second.
  //
  // ⚠ THAT IS A REAL BEHAVIOUR CHANGE and it is the whole trade: a second-device
  // entry rename is no longer instant. It buys a third of the realtime bill.
  const keyRef = useRef(queryKey);
  keyRef.current = queryKey;
  useEffect(() => {
    if (!poolId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    // ⚠ LEASED — `channel.unsubscribe()` HERE USED TO END THE TOPIC FOR
    // EVERYONE. `supabase.channel(topic)` hands back one shared object, and
    // this hook is not the only holder of `pool:{id}:leaderboard`: so does
    // `usePoolDetail`, and since 2026-09-03 so does the root match feed, which
    // reads live fixture state off it for Home and Results. Closing a pool
    // screen would have taken the live match cards down with it, silently,
    // until the app was restarted. `realtimeLease.ts` records the measurement.
    //
    // The lease also handles `setAuth()`: without the JWT the topic's policy
    // never passes and no events arrive at all.
    const release = leaseBroadcast(
      `pool:${poolId}:leaderboard`,
      'leaderboard_update',
      () => {
        // Debounced with jitter: one goal must not make every connected client
        // refetch in the same second. The payload carries the leaderboard, not
        // this hook's shape, so a refetch is still the honest way to get it.
        //
        // ⚠ ONE REFETCH FOR ALL COPIES. Each copy hears the push and starts its
        // own timer; whichever fires first refetches, and the rest see data
        // newer than the push and stand down. `cancelRefetch: false` stops a
        // copy firing mid-fetch from starting a second one.
        const heardAt = Date.now();
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          if (!active) return;
          const state = queryClient.getQueryState(keyRef.current);
          if (state && state.dataUpdatedAt >= heardAt) return;
          void queryClient.invalidateQueries(
            { queryKey: keyRef.current, exact: true },
            { cancelRefetch: false },
          );
        }, 1500 + Math.random() * 4000);
      },
    );

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      release();
    };
  }, [poolId, queryClient]);

  async function addEntry(name: string) {
    if (!memberId) return { error: 'No membership' };
    try {
      const nextNumber = entries.length > 0 ? Math.max(...entries.map((e) => e.entryNumber)) + 1 : 1;
      const trimmed = name.trim() || `${username} ${nextNumber}`;
      const { error: insertErr } = await supabase
        .from('pool_entries')
        .insert({ member_id: memberId, entry_name: trimmed, entry_number: nextNumber });
      if (insertErr) throw insertErr;
      // Re-read so the new entry shows straight away, in every tab.
      await load();
      return {};
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Failed to add entry' };
    }
  }

  // Client-side rename. The RLS policy `Users can update own entries`
  // (member_id IN get_user_member_ids()) lets owners write here without
  // a server endpoint; the re-read after it updates every tab.
  async function renameEntry(entryId: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return { error: 'Name cannot be empty' };
    try {
      const { error: updateErr } = await supabase
        .from('pool_entries')
        .update({ entry_name: trimmed })
        .eq('entry_id', entryId);
      if (updateErr) throw updateErr;
      await load();
      return {};
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Failed to rename entry' };
    }
  }

  // Server-routed delete. The endpoint enforces the
  // non-admin-must-keep-one-entry rule + uses the admin client to
  // bypass RLS on the cascade children (same pattern Stop Participating
  // already uses). PostgrestError-shaped responses surface their
  // server-side message string via apiFetch's throw.
  async function removeEntry(entryId: string) {
    if (!poolId) return { error: 'No pool' };
    try {
      await deleteEntryAPI(poolId, entryId);
      await load();
      return {};
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            && typeof (err as { message: unknown }).message === 'string'
            ? (err as { message: string }).message
            : 'Failed to delete entry';
      return { error: message };
    }
  }

  return { entries, loading, error, refresh: load, addEntry, renameEntry, removeEntry, username };
}

const EMPTY_ENTRIES: PoolEntry[] = [];
