import { useCallback, useEffect, useState } from 'react';

import { fetchMyTrophies } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { RoomTrophy } from '@/lib/leagueTrophies';
import { supabase } from '@/lib/supabase';
import { tallyBadges, type BadgeTally } from '@/lib/profileHub';

// =============================================================
// Everything the member has won: league trophies, and World Cup badges
// =============================================================
// Two reads, side by side, and each fails on its own. The league trophies come from the server
// (GET /api/me/trophies): their table is closed to phones. The badges are the append-only
// `badge_unlocks` ledger, read directly. `total` is both together, the number the website's Profile
// shows, and is null until both are in.
//
// Lifted out of the Profile tab's old inline Trophy Case so the hub (the
// avatar card's Trophies stat and the Trophy Room tile) and the Trophy Room page
// read ONE number. Two surfaces counting badges separately is how the web and
// the phone came to disagree about levels.
//
// Archived pools are excluded (migration 040): an archived pool stops counting
// toward trophies until it is restored. `!inner` makes the embedded pools row a
// join rather than a left-join, so `.is()` on it actually filters the outer
// rows. Must stay in step with the web Trophy Case (app/profile/ProfilePage.tsx).
//
// ⚠ THE ERROR IS READ, NOT DISCARDED. The old inline read did
// `const { data } = await …`, which turns a 400 into "No trophies yet" forever.
// =============================================================

export function useTrophies() {
  const { user } = useAuth();
  const [badges, setBadges] = useState<BadgeTally[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trophies, setTrophies] = useState<RoomTrophy[] | null>(null);
  const [trophiesError, setTrophiesError] = useState<string | null>(null);

  const loadTrophies = useCallback(async () => {
    if (!user) return;
    setTrophiesError(null);
    try {
      setTrophies((await fetchMyTrophies()).trophies);
    } catch (err) {
      console.warn('[useTrophies] league', err);
      setTrophiesError(err instanceof Error ? err.message : 'Could not load your trophies');
    }
  }, [user]);

  const loadBadges = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const { data: userRow, error: userErr } = await supabase
        .from('users')
        .select('user_id')
        .eq('auth_user_id', user.id)
        .single();
      if (userErr) throw userErr;
      const appUserId = (userRow as { user_id: string } | null)?.user_id;
      if (!appUserId) {
        setBadges([]);
        return;
      }
      const { data, error: unlockErr } = await supabase
        .from('badge_unlocks')
        .select('badge_id, pool_id, unlocked_at, pool:pools!inner(pool_name, archived_at), entry:pool_entries(entry_name)')
        .eq('user_id', appUserId)
        .is('pool.archived_at', null);
      if (unlockErr) throw unlockErr;
      setBadges(
        tallyBadges(
          ((data ?? []) as unknown as {
            badge_id: string;
            pool_id: string;
            unlocked_at: string | null;
            pool: { pool_name: string } | null;
            entry: { entry_name: string | null } | null;
          }[]).map((r) => ({
            badgeId: r.badge_id,
            poolId: r.pool_id,
            poolName: r.pool?.pool_name ?? null,
            unlockedAt: r.unlocked_at,
            entryName: r.entry?.entry_name ?? null,
          })),
        ),
      );
    } catch (err) {
      console.warn('[useTrophies]', err);
      setError(err instanceof Error ? err.message : 'Could not load your badges');
    }
  }, [user]);

  const refresh = useCallback(() => Promise.all([loadTrophies(), loadBadges()]), [loadTrophies, loadBadges]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const sum = (xs: { count: number }[]) => xs.reduce((s, x) => s + x.count, 0);
  const total = badges && trophies ? sum(badges) + sum(trophies) : null;

  return { trophies, trophiesError, badges, badgesError: error, total, refresh };
}
