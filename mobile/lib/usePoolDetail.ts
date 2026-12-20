import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

import { getAppUser } from './appUser';
import { useAuth } from './auth';
import {
  fetchLeaderboard,
  type LeaderboardEntry,
  type LeagueLeaderboardEntry,
  type LeagueLeaderboardMeta,
  type MatchdayInfo,
  type MatchdayMvp,
  type PoolAward,
  type Superlative,
} from './api';
import { leaseMemberChanges } from './memberChanges';
import { leaseBroadcast } from './realtimeLease';
import { refetchUnlessNewer } from './screenQuery';
import { supabase } from './supabase';

export type PoolDetailInfo = {
  poolId: string;
  poolName: string;
  poolCode: string;
  description: string | null;
  predictionMode: string | null;
  /**
   * The league mode, or null for a World Cup pool.
   *
   * ⚠ `isLeague` is the discriminant, not this. A pool can carry a season id
   * with a NULL mode — two production pools do, created before migration 077 —
   * and treating a NULL mode as "not a league" would send them back down the
   * World Cup path this field exists to stop them taking.
   */
  leagueMode: 'pickem' | 'showdown' | 'last_man_standing' | 'table' | null;
  /** ⚠ NULL is a real state and means SCORES (066). Derive with `=== 'results'`. */
  leagueDepth: 'results' | 'scores' | null;
  /** True when `league_season_id` is set — the gate every web league branch uses. */
  isLeague: boolean;
  /** ⬅ 143. `pools.league_start_matchweek`; NULL means no floor. */
  startMatchweek: number | null;
  /**
   * When table-mode picking closes. ⚠ NOT `predictionDeadline`, which on a
   * league pool holds the season end and is months or years later.
   */
  leagueTableLockAt: string | null;
  /** "Premier League", "Serie A" — null for a World Cup pool. */
  competitionName: string | null;
  /**
   * `tournaments.external_league_id` — the competition's mark, which stands in on a design's tile when no
   * logo or emoji is set (Customize Design).
   */
  externalLeagueId: number | null;
  brandName: string | null;
  brandEmoji: string | null;
  brandColor: string | null;
  /** The design's accent (Customize Design step 3): the selected tab is filled with it. */
  brandAccent: string | null;
  brandLogoUrl: string | null;
  /** The landing page's address and switch (Customize Design) — for the Settings card's chip. */
  brandSlug: string | null;
  brandLandingOn: boolean;
  predictionDeadline: string | null;
  status: string;
  /** Join-ability, independent of `status` (migration 025). */
  acceptingMembers: boolean | null;
  maxParticipants: number | null;
  maxEntriesPerUser: number;
  isPrivate: boolean;
  memberCount: number;
  isAdmin: boolean;
  currentUserId: string | null;
  // Added for Pool Info tab parity with the web. createdAt powers the
  // "Created" row; entryFee + currency drive the Fees & Prize Pool card
  // (skipped entirely when fee is 0); totalEntries is the count of
  // pool_entries across all members for the same card's prize-pool math
  // AND the "Total entries" row in Entries & Participants.
  createdAt: string | null;
  entryFee: number | null;
  entryFeeCurrency: string | null;
  totalEntries: number;
};

export type PoolDetailData = {
  pool: PoolDetailInfo;
  /**
   * World Cup rows. EMPTY for a league pool — its rows are in
   * `leagueLeaderboard` instead, because they carry a different set of facts and
   * folding them together would mean a nullable hole in every World Cup field.
   */
  leaderboard: LeaderboardEntry[];
  /** Non-null for a league pool; the mode and whether the season is settled. */
  league: LeagueLeaderboardMeta | null;
  /** League rows. Null for a World Cup pool. */
  leagueLeaderboard: LeagueLeaderboardEntry[] | null;
  awards: PoolAward[];
  superlatives: Superlative[];
  matchdayMvp: MatchdayMvp | null;
  matchdayInfo: MatchdayInfo | null;
};

/**
 * The route's own ordering, restated so a live merge lands rows where a refresh
 * would put them. Rank first because it carries the engine's tiebreaks; points
 * only as the fallback for a pool nothing has scored yet.
 */
function byRankThenPoints(
  a: { current_rank: number | null; total_points: number },
  b: { current_rank: number | null; total_points: number },
) {
  if (a.current_rank != null && b.current_rank != null && a.current_rank !== b.current_rank) {
    return a.current_rank - b.current_rank;
  }
  return b.total_points - a.total_points;
}

/**
 * One read of everything the pool screen's header and leaderboard show.
 * ⚠ Throws on failure; the query reports it (no state to set here).
 */
async function fetchPoolDetail(
  queryClient: QueryClient,
  poolId: string,
  authUserId: string,
): Promise<PoolDetailData> {
  // Who I am comes from the shared cache (lib/appUser.ts): no request
  // once anything on the app has asked.
  const [me, { data: pool, error: poolErr }, lb] =
    await Promise.all([
      getAppUser(queryClient, authUserId),
      supabase
        .from('pools')
        .select(
          'pool_id, pool_name, pool_code, description, prediction_mode, brand_name, brand_emoji, brand_color, brand_accent, brand_logo_url, brand_slug, brand_landing_on, prediction_deadline, status, accepting_members, max_participants, max_entries_per_user, is_private, admin_user_id, created_at, entry_fee, entry_fee_currency, league_mode, league_depth, league_season_id, league_table_lock_at, league_start_matchweek, league_seasons(competition_name), tournaments(external_league_id)',
        )
        .eq('pool_id', poolId)
        .maybeSingle(),
      fetchLeaderboard(poolId),
    ]);
  if (poolErr) throw poolErr;
  if (!pool) throw new Error('Pool not found.');

  const [{ count: memberCount }, { count: entryCount }] = await Promise.all([
    supabase
      .from('pool_members')
      .select('*', { count: 'exact', head: true })
      .eq('pool_id', poolId),
    // Inner-join through pool_members so PostgREST applies the filter
    // and detached entries drop out; head:true skips payload, count:exact
    // still returns the row count. (pool_entries does carry pool_id since
    // migration 056; the website counts by it. The app moves to the shared
    // card read in item 9, step 5.)
    supabase
      .from('pool_entries')
      .select('entry_id, pool_members!inner(pool_id)', {
        count: 'exact',
        head: true,
      })
      .eq('pool_members.pool_id', poolId),
  ]);

  const poolRow = pool as {
    pool_id: string;
    pool_name: string;
    pool_code: string;
    description: string | null;
    prediction_mode: string | null;
    // ⚠ THE APP HAD NO IDEA LEAGUE POOLS EXISTED until 2026-09-02. Without
    // these three columns a Premier League pool rendered the World Cup
    // prediction flow — against picks that live in `league_predictions`,
    // a table that flow never touches — so it showed an empty wizard with
    // nothing wrong on screen to explain it.
    //
    // `league_season_id` is the discriminant everything else keys on: it
    // is the column every league branch on the web is gated on, and a pool
    // carrying it is a league pool whatever else it says.
    league_mode: string | null;
    league_depth: string | null;
    league_season_id: string | null;
    // ⚠ Table mode's REAL deadline. `prediction_deadline` on a league
    // pool carries the SEASON END — 27 Aug 2027 on one of the seeded
    // pools — so the Info tab was telling members their deadline was a
    // year away and still open when picking had closed five days ago.
    league_table_lock_at: string | null;
    /** ⬅ 143. The matchweek this pool plays from; NULL means no floor. */
    league_start_matchweek: number | null;
    // Embedded through `pools_league_season_id_fkey`. World-readable, so
    // no route needed for one caption.
    //
    // ⚠ postgrest-js INFERS THIS AS AN ARRAY even though the foreign key
    // makes it to-one, and it types other embeds as objects. Declaring
    // only one shape fails the cast; the reader below normalises both,
    // which is why that is not paranoia.
    league_seasons:
      | { competition_name: string | null }
      | { competition_name: string | null }[]
      | null;
    tournaments:
      | { external_league_id: number | null }
      | { external_league_id: number | null }[]
      | null;
    brand_name: string | null;
    brand_emoji: string | null;
    brand_color: string | null;
    brand_accent: string | null;
    brand_logo_url: string | null;
    brand_slug: string | null;
    brand_landing_on: boolean | null;
    prediction_deadline: string | null;
    status: string;
    accepting_members: boolean | null;
    max_participants: number | null;
    max_entries_per_user: number;
    is_private: boolean | null;
    admin_user_id: string;
    created_at: string | null;
    entry_fee: number | null;
    entry_fee_currency: string | null;
  };
  const currentUserId: string | null = me.userId;

  return {
    pool: {
      poolId: poolRow.pool_id,
      poolName: poolRow.pool_name,
      poolCode: poolRow.pool_code,
      description: poolRow.description,
      predictionMode: poolRow.prediction_mode,
      leagueMode: poolRow.league_mode as
        'pickem' | 'showdown' | 'last_man_standing' | 'table' | null,
      // ⚠ Passed through RAW. NULL is a real state — a pool created before
      // migration 077 has it, and the ENGINE reads NULL as Scores (066).
      // Anything deriving the pair must do it as `depth === 'results'`;
      // `leagueDepthPolarity.guard.test.ts` fails the build otherwise.
      leagueDepth: poolRow.league_depth as 'results' | 'scores' | null,
      isLeague: Boolean(poolRow.league_season_id),
      // ⬅ 143. The matchweek this pool plays from, so the Info tab can
      // say so rather than leaving a member to wonder why the season is
      // three weeks old and their pool has one week on it.
      startMatchweek: poolRow.league_start_matchweek ?? null,
      leagueTableLockAt: poolRow.league_table_lock_at,
      // PostgREST types a to-one embed either way depending on how it
      // infers the relationship — normalise rather than trust.
      competitionName:
        (Array.isArray(poolRow.league_seasons)
          ? poolRow.league_seasons[0]?.competition_name
          : poolRow.league_seasons?.competition_name) ?? null,
      externalLeagueId:
        (Array.isArray(poolRow.tournaments)
          ? poolRow.tournaments[0]?.external_league_id
          : poolRow.tournaments?.external_league_id) ?? null,
      brandName: poolRow.brand_name,
      brandEmoji: poolRow.brand_emoji,
      brandColor: poolRow.brand_color,
      brandAccent: poolRow.brand_accent,
      brandLogoUrl: poolRow.brand_logo_url,
      brandSlug: poolRow.brand_slug,
      brandLandingOn: poolRow.brand_landing_on !== false,
      predictionDeadline: poolRow.prediction_deadline,
      status: poolRow.status,
      acceptingMembers: poolRow.accepting_members,
      maxParticipants: poolRow.max_participants,
      maxEntriesPerUser: poolRow.max_entries_per_user,
      isPrivate: !!poolRow.is_private,
      memberCount: memberCount ?? 0,
      isAdmin: currentUserId !== null && poolRow.admin_user_id === currentUserId,
      currentUserId,
      createdAt: poolRow.created_at,
      entryFee: poolRow.entry_fee,
      entryFeeCurrency: poolRow.entry_fee_currency,
      totalEntries: entryCount ?? 0,
    },
    // ⚠ THE ONE PLACE THE UNION IS NARROWED. `/leaderboard` returns either
    // shape in `entries`, and `league` being non-null is the route's own
    // signal of which. Doing it here rather than in each component means a
    // single cast, next to the field that justifies it.
    leaderboard: lb.league ? [] : ((lb.entries ?? []) as LeaderboardEntry[]),
    league: lb.league ?? null,
    leagueLeaderboard: lb.league
      ? ((lb.entries ?? []) as LeagueLeaderboardEntry[])
      : null,
    awards: lb.awards ?? [],
    superlatives: lb.superlatives ?? [],
    matchdayMvp: lb.matchday_mvp ?? null,
    matchdayInfo: lb.matchday_info ?? null,
  };
}

export function poolDetailQueryKey(poolId: string, authUserId: string) {
  return ['pool-detail', poolId, authUserId] as const;
}

export function usePoolDetail(poolId: string | undefined) {
  const { user } = useAuth();
  // ⚠ The id, not the `user` object: a token refresh hands out a new object for
  // the same person, and depending on it reloaded this whole screen each time
  // (item 8, step 1).
  const authUserId = user?.id ?? null;
  const queryClient = useQueryClient();
  /**
   * ⚠ ONE CACHE ENTRY PER POOL AND MEMBER (item 8, step 3). The pool screen,
   * the member page and the duel page all call this hook, and opening either
   * page on top of the pool used to read the whole pool again underneath.
   * Re-read on mount only when older than the 30-second stale time: the
   * leaderboard must never lag, and coming back after a while re-reads it.
   */
  const queryKey = poolDetailQueryKey(poolId ?? '', authUserId ?? '');
  const query = useQuery({
    queryKey,
    enabled: !!poolId && !!authUserId,
    refetchOnMount: true,
    queryFn: () => fetchPoolDetail(queryClient, poolId as string, authUserId as string),
  });
  const data = query.data ?? null;
  // True until the first read lands, including while there is no pool or user
  // yet — the screen's spinner has always shown for that.
  const loading = query.isPending;
  const refreshing = query.isRefetching;
  const error = query.error
    ? query.error instanceof Error
      ? query.error.message
      : 'Failed to load pool'
    : null;
  useEffect(() => {
    if (query.error) console.warn('[usePoolDetail]', query.error);
  }, [query.error]);

  // Live updates: when membership changes (someone joins, an admin removes a
  // player, a role flips), re-fetch the pool detail so the leaderboard and the
  // member-count chip catch up without a pull-to-refresh. 'refresh' keeps the UI
  // mounted.
  //
  // ⚠ ON THE POOL CHANNEL, NOT THE CHANGE FEED (item 7, migration 206). The
  // change-feed listener fired on every `pool_members` write, and nearly all
  // of those are read markers: one member opening Banter reloaded this whole
  // screen on every co-member's app.
  useEffect(() => {
    if (!poolId || !authUserId) return;
    return leaseMemberChanges(poolId, (heardAt) => {
      refetchUnlessNewer(queryClient, poolDetailQueryKey(poolId, authUserId), heardAt);
    });
  }, [poolId, authUserId, queryClient]);

  // ---------------------------------------------------------------------------
  // Live leaderboard, via the same Broadcast-from-database the web client uses.
  //
  // WHAT THIS FIXES: mobile's leaderboard was never live. The only realtime
  // subscription on this screen watches `pool_members` (joins and leaves), and
  // the leaderboard itself refreshed on screen FOCUS or pull-to-refresh — so
  // during a match the standings sat still until you navigated away and back.
  //
  // The DB trigger (2026-07-29) sends one message per pool per scoring pass on
  // `pool:{id}:leaderboard`, carrying only the rows whose numbers moved. Points
  // and ranks apply straight from that payload, so the table reorders within a
  // second of a goal being scored.
  //
  // The message carries the scoring half only — hit rate, form dots, streak and
  // level come from the leaderboard route — so a debounced refresh follows to
  // pick those up. Jittered, so one goal does not make every device in the pool
  // call the API in the same second.
  useEffect(() => {
    if (!poolId || !authUserId) return;
    const key = poolDetailQueryKey(poolId, authUserId);
    let active = true;
    let statsTimer: ReturnType<typeof setTimeout> | null = null;

    // ⚠ LEASED, NOT SUBSCRIBED. `supabase.channel(topic)` returns one shared
    // object per topic, so the `unsubscribe()` that used to be in this
    // cleanup ended `pool:{id}:leaderboard` for every other holder — and
    // since 2026-09-03 the root match feed is one, reading live fixture state
    // off this same topic for Home and Results. The lease reference-counts
    // holders and handles `setAuth()`; see `realtimeLease.ts`.
    const release = leaseBroadcast(
      `pool:${poolId}:leaderboard`,
      'leaderboard_update',
      (msg) => {
        const entries = (
          msg as { payload?: { entries?: Array<Partial<LeaderboardEntry> & { entry_id: string }> } }
        )?.payload?.entries;
        if (!entries?.length) return;

        const byEntry = new Map(entries.map((e) => [e.entry_id, e]));
        const heardAt = Date.now();
        // ⚠ PATCHED IN THE SHARED CACHE, KEEPING ITS READ TIME. Every screen
        // holding this pool sees the new numbers at once. `updatedAt` stays at
        // the last full read, so the stats refresh below still knows it has
        // not happened yet (a patch is not a read).
        queryClient.setQueryData<PoolDetailData>(
          key,
          (prev) => {
            if (!prev) return prev;

            // ⚠ THE SAME TRIGGER SERVES BOTH. `broadcast_pool_leaderboard` is
            // attached to `shadow_entry_totals` AND to `league_entry_totals`, and
            // the payload names its fields after the World Cup's — `current_rank`
            // is a league's `final_rank`, `previous_rank` its
            // `previous_final_rank`. So a league pool is already live; it just had
            // no rows to apply the message to, because `leaderboard` is empty for
            // one and the league rows sit in their own array.
            //
            // ⚠ Only the THREE shared numbers are merged into a league row. The
            // payload also carries `match_points` and `bonus_points`, which a
            // league row does not have and must not acquire by being spread into —
            // that is how "0 + 840 bonus" got onto a screen in the first place.
            //
            // ⚠ LAST MAN STANDING TAKES NONE OF IT, and the reason is not the
            // fields — it is the RE-SORT. `byRankThenPoints` orders on
            // `current_rank`, which in LMS is entry_id order (see the note on
            // `LeagueLeaderboardEntry.lms`); applying it would throw away the
            // survival ordering the route just built and shuffle survivors in
            // among the eliminated. The payload also carries no survival state at
            // all, so there is nothing here worth merging: every number it brings
            // is either withheld in this mode or zero. The debounced refresh
            // below — which every branch already schedules — is what makes an LMS
            // leaderboard live, a second or two later and correct.
            if (prev.leagueLeaderboard && prev.league?.mode === 'last_man_standing') {
              return prev;
            }
            if (prev.leagueLeaderboard) {
              let leagueChanged = false;
              const mergedLeague = prev.leagueLeaderboard.map((row) => {
                const update = byEntry.get(row.entry_id);
                if (!update) return row;
                const total = update.total_points ?? row.total_points;
                const rank = update.current_rank ?? row.current_rank;
                const prevRank = update.previous_rank ?? row.previous_rank;
                if (
                  total === row.total_points &&
                  rank === row.current_rank &&
                  prevRank === row.previous_rank
                ) {
                  return row;
                }
                leagueChanged = true;
                return { ...row, total_points: total, current_rank: rank, previous_rank: prevRank };
              });
              if (!leagueChanged) return prev;
              mergedLeague.sort(byRankThenPoints);
              return { ...prev, leagueLeaderboard: mergedLeague };
            }

            let changed = false;
            const merged = prev.leaderboard.map((row) => {
              const update = byEntry.get(row.entry_id);
              if (!update) return row;
              if (
                row.match_points === update.match_points &&
                row.bonus_points === update.bonus_points &&
                row.total_points === update.total_points &&
                row.current_rank === update.current_rank &&
                row.previous_rank === update.previous_rank
              ) {
                return row;
              }
              changed = true;
              return { ...row, ...update };
            });
            if (!changed) return prev;
            // The route returns rows already sorted by rank, and a score change
            // reorders them — re-sort so the table matches what a refresh would
            // show rather than leaving rows in their pre-goal positions.
            merged.sort(byRankThenPoints);
            return { ...prev, leaderboard: merged };
          },
          { updatedAt: queryClient.getQueryState(key)?.dataUpdatedAt },
        );

        if (statsTimer) clearTimeout(statsTimer);
        statsTimer = setTimeout(() => {
          // ⚠ `active` GUARDS THE LATE ONE. It used to gate `subscribe()`; the
          // lease owns that now, and this is the other thing it was for — a
          // debounced refresh can still be in flight up to 5.5 s after the
          // screen closes, and `usePoolEntries` has always guarded its own.
          // Every holder of this pool hears the push; the first to fire
          // re-reads and the rest stand down (screenQuery.ts).
          if (active) refetchUnlessNewer(queryClient, key, heardAt);
        }, 1500 + Math.random() * 4000);
      },
    );

    return () => {
      active = false;
      if (statsTimer) clearTimeout(statsTimer);
      release();
    };
  }, [poolId, authUserId, queryClient]);

  const { refetch } = query;
  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  return { data, loading, refreshing, error, refresh };
}
