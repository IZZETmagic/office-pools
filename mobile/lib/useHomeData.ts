import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from './auth';
import { CACHE_KEYS, readCache, writeCache } from './cache/persistentCache';
import { fetchPoolCards, type HomeLeagueFacts } from './api';
import { sortPools, toPoolSummary } from './poolSummary';

// How long the home data is considered "fresh" before a focus-driven check
// will actually refetch. Tab switches inside this window show the cached
// data instantly with no loading indicator. Manual pull-to-refresh, sign-in,
// and real-time supabase events always force a fetch regardless.
const STALE_AFTER_MS = 30_000;

export type FormResult = 'exact' | 'winner_gd' | 'winner' | 'miss';

/**
 * One member as the home card's stack needs them.
 *
 * ⚠ `avatarBuild` is `unknown` ON PURPOSE. It is whatever JSONB the row holds, and
 * it is only trustworthy after `readStoredAvatarBuild` has checked it against the
 * asset bundle THIS build shipped with — a config saved against a newer bundle is a
 * real case, and the answer to it is the initials fallback, not a crash.
 */
export type PoolCardMember = {
  userId: string;
  initials: string;
  avatarBuild: unknown;
  avatarColour: string | null;
};

export type PoolSummary = {
  poolId: string;
  poolName: string;
  poolCode: string;
  predictionMode: string | null;
  /**
   * `pools.league_mode` — which of the four league games this is. NULL for
   * every World Cup pool, and for three production league pools that predate
   * the column being filled in.
   *
   * ⚠ `predictionMode` ALONE CANNOT NAME A LEAGUE POOL. All four league games
   * carry `prediction_mode = 'league_pickem'`; the game itself is only in
   * here. Read the pair through `getModeName` in lib/design/poolMode.
   */
  leagueMode: string | null;
  brandName: string | null;
  brandEmoji: string | null;
  brandColor: string | null;
  /**
   * The design's accent. Optional so a card cached on the phone before it existed still reads —
   * `cardDesign` falls back to white.
   */
  brandAccent?: string | null;
  brandLogoUrl: string | null;
  status: string;
  predictionDeadline: string | null;
  tournamentId: string;
  /**
   * `tournaments.external_league_id` — the api-football id, which is the key
   * the competition's colour and mark are both looked up by. Null for a
   * tournament with no external id, which renders the unthemed slate.
   */
  externalLeagueId: number | null;
  memberCount: number;
  /**
   * The first three members by join date — the overlapping stack on the card.
   *
   * ⭐ Carries the avatar config rather than a rendered image. The phone composes
   * locally from `lib/avatar/compose.ts`, so this is ~330 bytes a head instead of
   * the ~31 KB an SVG would cost, and a member with no avatar costs nothing extra.
   */
  members: PoolCardMember[];
  currentRank: number | null;
  totalPoints: number;
  /**
   * READ from the server, not derived. NULL means "show no level" — a league
   * pool, where XP does not apply. The card used to run a local points → level
   * table over `totalPoints`, which is not XP and never was.
   *
   * The highest across this member's entries, as on the website's card. Before
   * an entry's first scored match it is worked out from its picks, as the pool's
   * Form tab shows it (Ryan, 2026-12-10) — this card used to show no level then.
   */
  level: { number: number; name: string } | null;
  totalEntries: number;
  // True once the pool's tournament has at least one completed match —
  // i.e. scoring has started. Pre-tournament every entry has 0 points
  // and the stored current_rank values are sparse/inconsistent, so the
  // card hides the rank KPI until this flips true.
  hasScoringStarted: boolean;
  hasSubmittedPredictions: boolean;
  // Whether the user still has something to predict in this pool. Mirrors
  // the iOS `HomeViewModel.needsPredictions` calc: for full / bracket pools
  // it's `!bestEntry.has_submitted_predictions`. For PROGRESSIVE pools it
  // overrides based on per-round submissions — if any open round on the
  // pool's best entry has `entry_round_submissions.has_submitted = false`,
  // the user still needs to predict for that round even though the entry's
  // top-level `has_submitted_predictions` may be true from an earlier round.
  //
  // ⚠ AND FOR A LEAGUE POOL IT IS THE SERVER'S ANSWER, not either of those.
  // See the note at the assignment: nothing writes
  // `pool_entries.has_submitted_predictions` for a league.
  needsPredictions: boolean;
  /**
   * Whether it is time to ASK for what `needsPredictions` says is owed — false
   * while the matchweek before a league pool's open one is still being played.
   * Read through `isAskingForPicks` / `isWaitingForPicks` in lib/needsPredictions.
   */
  picksDue: boolean;
  predictionsCompleted: number;
  predictionsTotal: number;
  /**
   * Table mode and Last Man Standing are ONE decision for the season, so their
   * progress is a state and not a fraction — there is no "1 of 1" worth
   * printing. False for every World Cup pool.
   */
  isSingleDecision: boolean;
  /**
   * The mode's own numbers for the card's stat strip — Showdown's duel record,
   * Last Man Standing's rounds and clubs, Table's accuracy, Pick'em's
   * matchweek. From `/api/me/pool-cards`, the website's card read.
   *
   * ⚠ NULL ON A WORLD CUP POOL, and null also means "the API predates this
   * field". Both fall back to the World Cup's five blocks, which is the shape
   * that has always worked — see `poolCardBlocks`.
   */
  league: HomeLeagueFacts | null;
  role: string;
  joinedAt: string;
  /** Mirrors pools.is_private. Drives the "non-admin members of a
   *  private pool can't share" gate on the card's share button. */
  isPrivate: boolean;
  formResults: FormResult[];
  // Full prediction accuracy aggregates for the best entry — drives the
  // Profile tab's per-pool stats and the aggregated rings. `null` if the
  // entry has no scored matches yet.
  accuracyStats: {
    totalCompleted: number;
    exactCount: number;
    correctCount: number;
  } | null;
  unreadBanterCount: number;
  /** When this member pinned the pool (migration 221), or null. Pinned pools lead Home and Pools. */
  pinnedAt: string | null;
};

export type HomeData = {
  appUserId: string | null;
  fullName: string | null;
  username: string | null;
  email: string | null;
  memberSince: string | null;
  // The user's ACTIVE pools only (status open/active). Drives the home
  // dashboard's "Your Pools" section and the aggregate stats below, which
  // are intentionally an active-only view.
  pools: PoolSummary[];
  // Every pool the user is a member of, regardless of status. Migration 025b
  // constrains pools.status to ('open','completed'). The Pools tab shows this
  // full list so its Status filter's Completed option has something to match.
  // Sorted the same way as `pools`.
  allPools: PoolSummary[];
  totalPoints: number;
  bestRank: number | null;
  bestStreak: number;
  daysUntilKickoff: number;
};

const WORLD_CUP_KICKOFF = new Date('2026-06-11T00:00:00');

function computeDaysUntilKickoff(now = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const kickoff = new Date(
    WORLD_CUP_KICKOFF.getFullYear(),
    WORLD_CUP_KICKOFF.getMonth(),
    WORLD_CUP_KICKOFF.getDate(),
  );
  const diffMs = kickoff.getTime() - today.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function useHomeDataInternal() {
  const { user, loading: authLoading } = useAuth();
  // ⚠ READ ONCE, SYNCHRONOUSLY, IN THE INITIALISER — this is the whole reason
  // the cache is MMKV and not expo-file-system. By the time React commits the
  // first frame the pool cards are already real, so there is no empty state to
  // paint. An effect would be one frame too late and would flicker.
  //
  // The payload is PROVISIONAL until auth resolves — see the adopt/revoke
  // effect below, which is what stops it being someone else's pools.
  const [cached] = useState(() => readCache<HomeData>(CACHE_KEYS.home));
  // ⚠ `daysUntilKickoff` IS RECOMPUTED, NEVER RESTORED. It is derived from the
  // current date, so a value written to disk three days ago is wrong by three
  // days the moment it is read back. Every other field is a fact about the
  // server; this one is a fact about now.
  const [data, setData] = useState<HomeData | null>(
    cached ? { ...cached.data, daysUntilKickoff: computeDaysUntilKickoff() } : null,
  );
  // ⚠ `loading` MEANS "THERE IS NOTHING TO SHOW", and the splash gate in
  // `app/_layout.tsx` already reads it as exactly that. On a cache hit there IS
  // something to show, so a cold start becomes a REFRESH over real data instead
  // of a load behind the splash. That is the whole win, and the gate did not
  // have to change to get it.
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Timestamp of the last successful (or initial) load. Used by
  // `refreshIfStale` so tab-focus refetches are skipped when the cache is
  // still fresh, eliminating the loading flicker on every tab switch.
  const lastLoadedAtRef = useRef<number>(0);
  // Mirrors `data` so `load` can tell a first paint from a background refresh
  // without closing over a stale value on its initial run.
  const dataRef = useRef<HomeData | null>(null);
  dataRef.current = data;

  const load = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (!user) return;
      // A cold start that hydrated from cache is a REFRESH, not a load — the
      // user is already looking at real cards while this runs. Flipping
      // `loading` here instead would put the splash back up over data we have.
      if (mode === 'refresh' || dataRef.current) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        // ⚠ ONE REQUEST, THE WEBSITE'S CARD READ (item 9, step 5).
        //
        // This used to be a dozen or more reads from the phone, in two waves,
        // each a round trip to us-east-1: the profile, the memberships, a
        // roll-up per pool, a roll-up per competition, every pick row, three
        // bracket tables, the rounds, an unread count per pool, and the
        // home-scoring route. It agreed with the website on points and rank and
        // differed on bracket progress, level, league form dots and the
        // matchweek being played. `/api/me/pool-cards` is built on the read the
        // website's Home and Pools share (lib/pools/cardRead.ts), so the same
        // pool shows the same numbers on both.
        //
        // ⚠ ARCHIVED POOLS ARE LEFT OUT BY THE ROUTE (lib/pools/appCards.ts,
        // `.is('pools.archived_at', null)`). Archive is a separate axis from
        // `status` (migration 040): an archived pool is still `status = 'open'`.
        // `useArchivedPools` reads those for their own screen.
        const res = await fetchPoolCards();

        // Sort the FULL membership list once. The Pools tab re-sorts by the
        // user's chosen sort mode, but keeping a sensible default order here
        // means any consumer reading the raw list (and `activePools`, derived
        // below by filtering, which preserves this order) gets it too.
        const allPools = sortPools(res.cards.map(toPoolSummary));

        // The home dashboard + aggregate stats are an active-only view.
        // `filter` preserves the sort order established above.
        const activePools = allPools.filter(
          (p) => p.status === 'open' || p.status === 'active',
        );

        const totalPoints = activePools.reduce((s, p) => s + p.totalPoints, 0);
        const bestRank = activePools
          .filter((p) => p.currentRank !== null)
          .reduce<number | null>((best, p) => {
            if (best === null) return p.currentRank;
            return p.currentRank! < best ? p.currentRank : best;
          }, null);

        // The longest current scoring run across every entry, counted in
        // Postgres (`entry_match_score_summary`) — never a read of every scored
        // match on the phone.
        const bestStreak = res.bestStreak;

        // ⚠ THE TWO `matches` READS THAT USED TO LIVE HERE ARE GONE, and their
        // derivations with them. They asked the wrong table — a league fixture
        // is not in `matches` — so a Premier League member got two empty arrays
        // and a home screen saying nothing was on. They were also unfiltered by
        // tournament, which would have leaked a second competition onto every
        // member's home screen the moment one landed in that table.
        //
        // The Home cards now derive from the merged match list in
        // `TournamentMatchesProvider` (see `lib/homeMatches.ts`), which is the
        // same list the Results tab renders and is scoped to the member's own
        // pools. The realtime channel that patched these fields went too: it was
        // a second subscription to `matches` UPDATE, and its own comment said it
        // mirrored the one in `useTournamentMatches`.
        const daysUntilKickoff = computeDaysUntilKickoff();

        const next: HomeData = {
          appUserId: res.profile.appUserId,
          fullName: res.profile.fullName,
          username: res.profile.username,
          email: res.profile.email,
          memberSince: res.profile.memberSince,
          pools: activePools,
          allPools,
          totalPoints,
          bestRank,
          bestStreak,
          daysUntilKickoff,
        };
        setData(next);
        // ⚠ SUCCESS PATH ONLY, and stamped with the AUTH user id — not
        // `appUserId`. The reader compares this against a restored
        // Supabase session, which knows the auth id and has never heard of the
        // app one. Mixing the two would make every hit look like a different
        // person and silently turn the cache off for everybody.
        writeCache(CACHE_KEYS.home, user.id, next);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load home data';
        setError(message);
        console.warn('[useHomeData]', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
        lastLoadedAtRef.current = Date.now();
      }
    },
    [user],
  );

  // ⚠ THE CACHE IS READ BEFORE AUTH RESOLVES — that is what makes first paint
  // instant, and it is exactly why the hydrated payload cannot be trusted yet.
  // Once the restored session lands we either keep it (same person) or drop it
  // (a different person, or nobody).
  //
  // Nothing wrong is ever on screen while this settles: the splash gate holds
  // on `authLoading`, so the revoke happens before the tabs are ever revealed.
  const revokedRef = useRef(false);
  useEffect(() => {
    if (!cached || revokedRef.current) return;
    if (authLoading) return;
    if (user && user.id === cached.userId) return;
    revokedRef.current = true;
    setData(null);
    // A different person will trigger a load below; nobody signed in will not,
    // and must not be left behind a splash that never lifts.
    setLoading(!!user);
  }, [authLoading, user, cached]);

  useEffect(() => {
    if (user) load('initial');
  }, [user, load]);

  const refresh = useCallback(() => load('refresh'), [load]);
  // Tab-focus refresh helper. Hits the network only if the cached data has
  // gone stale (older than `STALE_AFTER_MS`). Otherwise it's a no-op and
  // the user sees the cached data instantly with no spinner — the same
  // stale-while-revalidate behaviour that TanStack Query / SWR default to.
  const refreshIfStale = useCallback(() => {
    if (Date.now() - lastLoadedAtRef.current > STALE_AFTER_MS) {
      void load('refresh');
    }
  }, [load]);

  // ⚠ A SECOND `matches` REALTIME SUBSCRIPTION USED TO LIVE HERE, and it is
  // gone with the fields it patched. Its own comment said it *"mirrors the
  // Results tab"* — which it did, exactly: same table, same UPDATE event, a
  // duplicate of the channel in `useTournamentMatches`. The Home cards now read
  // that one list, so they get its live updates for free and this app opens one
  // fewer `postgres_changes` consumer (Gate M3).

  // Surgical update for new banter messages — increments the unread count
  // for ONE pool without re-fetching the entire dashboard. This is what the
  // realtime channel in HomeDataProvider calls on a `pool_messages` INSERT.
  const bumpPoolUnread = useCallback((poolId: string) => {
    setData((prev) => {
      if (!prev) return prev;
      let touched = false;
      const pools = prev.pools.map((p) => {
        if (p.poolId !== poolId) return p;
        touched = true;
        return { ...p, unreadBanterCount: p.unreadBanterCount + 1 };
      });
      if (!touched) return prev;
      return { ...prev, pools };
    });
  }, []);

  // Inverse of `bumpPoolUnread`: called by the banter screen when the user
  // marks a pool's messages as read, so the dashboard badge clears instantly
  // instead of waiting for the next stale-refresh cycle. Idempotent — sets
  // the count to 0 regardless of previous value.
  const clearPoolUnread = useCallback((poolId: string) => {
    setData((prev) => {
      if (!prev) return prev;
      let touched = false;
      const pools = prev.pools.map((p) => {
        if (p.poolId !== poolId) return p;
        if (p.unreadBanterCount === 0) return p;
        touched = true;
        return { ...p, unreadBanterCount: 0 };
      });
      if (!touched) return prev;
      return { ...prev, pools };
    });
  }, []);

  // A pin set on this phone (pool order step 5): the card moves at once, on Home and the Pools tab
  // alike, and the cache keeps it so a cold start doesn't put it back for a moment. `null` unpins.
  // ⚠ Both lists are re-sorted with the one order (lib/poolOrder.ts); Home's stays the active subset.
  const setPoolPinnedAt = useCallback(
    (poolId: string, pinnedAt: string | null) => {
      setData((prev) => {
        if (!prev) return prev;
        const pin = (p: PoolSummary) => (p.poolId === poolId ? { ...p, pinnedAt } : p);
        const next = { ...prev, pools: sortPools(prev.pools.map(pin)), allPools: sortPools(prev.allPools.map(pin)) };
        if (user) writeCache(CACHE_KEYS.home, user.id, next);
        return next;
      });
    },
    [user],
  );

  return {
    data,
    loading,
    refreshing,
    error,
    refresh,
    refreshIfStale,
    bumpPoolUnread,
    clearPoolUnread,
    setPoolPinnedAt,
  };
}

export function getGreeting(date = new Date()): 'Good Morning' | 'Good Afternoon' | 'Good Evening' {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}
