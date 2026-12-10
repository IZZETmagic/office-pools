// =============================================================
// WHO AM I, ONCE (item 8, step 1)
// =============================================================
// Signing in gives an AUTH user id; every table keys on the APP user id
// (`users.user_id`). The pool screen used to look that up separately in the
// pool detail hook and in every copy of the entries hook (one per tab that
// shows entries): up to five identical reads per pool open, and again after
// every leaderboard push.
//
// One cached query instead, keyed on the auth user id. It never changes for a
// signed-in member, so it is never stale; signing out empties the cache
// (`lib/sessionReset.ts` → `clearQueryCache`), so the next member cannot see
// it.
//
// ⚠ `username` rides along for one use: the default name of a new entry
// ("ryan 2"). A username changed mid-session shows there after the next
// sign-in; everything that DISPLAYS a username reads it fresh.
// =============================================================

import type { QueryClient } from '@tanstack/react-query';

import { supabase } from './supabase';

export type AppUser = { userId: string; username: string | null };

export function appUserQueryKey(authUserId: string) {
  return ['app-user', authUserId] as const;
}

async function fetchAppUser(authUserId: string): Promise<AppUser> {
  const { data, error } = await supabase
    .from('users')
    .select('user_id, username')
    .eq('auth_user_id', authUserId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('User not found');
  const row = data as { user_id: string; username: string | null };
  return { userId: row.user_id, username: row.username };
}

/**
 * The signed-in member's app user, from the cache when it is there (no
 * request), fetched once when it is not. Concurrent callers share one fetch.
 */
export function getAppUser(queryClient: QueryClient, authUserId: string): Promise<AppUser> {
  return queryClient.fetchQuery({
    queryKey: appUserQueryKey(authUserId),
    queryFn: () => fetchAppUser(authUserId),
    staleTime: Infinity,
    // Kept with no screen holding it, or it would be dropped five minutes
    // after the last pool closed and looked up again on the next open.
    gcTime: Infinity,
  });
}
