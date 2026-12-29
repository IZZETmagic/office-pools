import { useCallback, useEffect, useState } from 'react';

import { fetchLeaderboard } from './api';
import { supabase } from './supabase';

export type MemberDetail = {
  memberId: string;
  userId: string;
  fullName: string;
  username: string;
  role: string;
  isAdmin: boolean;
  joinedAt: string;
  /** The colour they picked — null falls back to the hash of their id. */
  avatarColour: string | null;
  /** Their stored avatar. ⚠ Raw until `readStoredAvatarBuild` has vetted it against this build's bundle. */
  avatarBuild: unknown;
  entries: MemberEntry[];
};

export type MemberEntry = {
  entryId: string;
  entryName: string;
  entryNumber: number;
  hasSubmittedPredictions: boolean;
  predictionsSubmittedAt: string | null;
  /** Null when there's nothing to show: Last Man Standing, or a league total that couldn't be read. */
  totalPoints: number | null;
  pointAdjustment: number;
  /** Last Man Standing has no points to adjust. */
  canAdjust: boolean;
};

type Mode = { pool_id: string; prediction_mode: string | null; league_mode: string | null };

type DbRow = {
  member_id: string;
  user_id: string;
  role: string;
  joined_at: string;
  pools: Mode | Mode[] | null;
  users:
    | { full_name: string | null; username: string | null; avatar_colour: string | null; avatar_build: unknown }
    | { full_name: string | null; username: string | null; avatar_colour: string | null; avatar_build: unknown }[]
    | null;
  pool_entries: Array<{
    entry_id: string;
    entry_name: string | null;
    entry_number: number;
    has_submitted_predictions: boolean;
    predictions_submitted_at: string | null;
    total_points: number | null;
    scored_total_points: number | null;
    point_adjustment: number | null;
  }> | null;
};

/**
 * ⚠ `pool_entries` carries only World Cup scores. A league's totals come from the leaderboard route
 * (the table is closed to the app), Showdown's duel points included, as its leaderboard prints them.
 */
async function readLeaguePoints(poolId: string, entryIds: string[]) {
  const totals = new Map<string, number>();
  const adjusted = new Map<string, number>();
  const [board, ledger] = await Promise.all([
    fetchLeaderboard(poolId).catch((err) => {
      console.warn('[useMemberDetail] league totals', err);
      return null;
    }),
    supabase.from('point_adjustments').select('entry_id, amount').in('entry_id', entryIds),
  ]);
  for (const e of board?.entries ?? []) totals.set(e.entry_id, e.total_points + (e.duel_points ?? 0));
  if (ledger.error) console.warn('[useMemberDetail] adjustments', ledger.error);
  for (const a of ledger.data ?? []) adjusted.set(a.entry_id, (adjusted.get(a.entry_id) ?? 0) + a.amount);
  return { totals, adjusted };
}

export function useMemberDetail(memberId: string | undefined) {
  const [member, setMember] = useState<MemberDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!memberId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('pool_members')
        .select(
          'member_id, user_id, role, joined_at, pools(pool_id, prediction_mode, league_mode), users:user_id(full_name, username, avatar_colour, avatar_build), pool_entries(entry_id, entry_name, entry_number, has_submitted_predictions, predictions_submitted_at, total_points, scored_total_points, point_adjustment)',
        )
        .eq('member_id', memberId)
        .maybeSingle();
      if (err) throw err;
      if (!data) {
        setMember(null);
        return;
      }
      const row = data as DbRow;
      const user = Array.isArray(row.users) ? row.users[0] : row.users;
      const pool = Array.isArray(row.pools) ? row.pools[0] : row.pools;
      const lms = pool?.league_mode === 'last_man_standing';
      const league =
        pool?.prediction_mode === 'league_pickem' && !lms
          ? await readLeaguePoints(pool.pool_id, (row.pool_entries ?? []).map((e) => e.entry_id))
          : null;
      const entries: MemberEntry[] = (row.pool_entries ?? [])
        .map((e) => {
          // `scored_total_points` is the column the scoring engine writes the
          // fully-adjusted total to (match + bonus + point_adjustment).
          // Fall back to total_points + point_adjustment for older rows that
          // pre-date the scored_total_points column.
          const adjustment = e.point_adjustment ?? 0;
          const adjustedTotal =
            e.scored_total_points ?? (e.total_points ?? 0) + adjustment;
          return {
            entryId: e.entry_id,
            entryName: e.entry_name ?? `Entry ${e.entry_number}`,
            entryNumber: e.entry_number,
            hasSubmittedPredictions: e.has_submitted_predictions,
            predictionsSubmittedAt: e.predictions_submitted_at,
            totalPoints: lms ? null : league ? (league.totals.get(e.entry_id) ?? null) : adjustedTotal,
            pointAdjustment: league ? (league.adjusted.get(e.entry_id) ?? 0) : adjustment,
            canAdjust: !lms,
          };
        })
        .sort((a, b) => a.entryNumber - b.entryNumber);
      setMember({
        memberId: row.member_id,
        userId: row.user_id,
        fullName: user?.full_name ?? 'Member',
        username: user?.username ?? '',
        role: row.role,
        isAdmin: row.role === 'admin',
        joinedAt: row.joined_at,
        avatarColour: user?.avatar_colour ?? null,
        avatarBuild: user?.avatar_build ?? null,
        entries,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load member');
      console.warn('[useMemberDetail]', err);
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { member, loading, error, refresh: load };
}
