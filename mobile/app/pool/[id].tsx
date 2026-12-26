import { useFocusEffect } from '@react-navigation/native';
import { CollapsibleTabPage } from '@/components/CollapsibleTabPage';
import { DossierSheet } from '@/components/scouting/DossierSheet';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  RefreshControl,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BanterFab,
  BanterSheet,
  type BanterSheetHandle,
  BPFormTab,
  FeesTab,
  FormTab,
  LeaderboardTab,
  DuelTab,
  LeagueFormTab,
  LeaguePickemEntriesTab,
  LeaguePickemScoring,
  LeagueTableEntriesTab,
  LmsEntriesTab,
  LmsScoring,
  LeagueTableScoring,
  MembersTab,
  PoolDetailHeader,
  ShowdownDuelHeader,
  ShowdownLeaderboard,
  ShowdownRoom,
  PoolInfoTab,
  RoundsTab,
  PoolTabBar,
  PredictionsTab,
  ScoringTab,
  SettingsTab,
  TabPlaceholder,
  getVisiblePoolTabs,
  type PoolTabKey,
} from '@/components/pool-detail';
import { Button, Text } from '@/components/ui';
import { fetchLmsState, type LeagueLeaderboardEntry } from '@/lib/api';
import type { Standing } from '@/components/pool-detail/ShowdownDuelHeader';
import { DesignedPoolHeader } from '@/components/pool-detail/DesignedPoolHeader';
import { ShowdownRecapSheet } from '@/components/pool-detail/ShowdownRecapSheet';
import { ShowdownWalkout } from '@/components/pool-detail/ShowdownWalkout';
import { predictionSurfaceFor } from '@/lib/leagueSurface';
import { offeredTab, pagerMove } from '@/lib/poolTabs';
import { duelPhase } from '@/lib/duelPhase';
import { useHomeData } from '@/lib/HomeDataProvider';
import { MISSING, useCeremonyMarkers } from '@/lib/useCeremonyMarkers';
import { useDuel } from '@/lib/useDuel';
import { leagueFormKey } from '@/lib/useLeagueForm';
import { useLeaguePool } from '@/lib/useLeaguePool';
import { useReportActivePool } from '@/lib/PresenceProvider';
import { useManualRefresh } from '@/lib/useManualRefresh';
import { usePendingActions } from '@/lib/usePendingActions';
import { cardDesign, poolStatusBarStyle, selectedTabColours } from '@/lib/poolDesign';
import { leagueColorFor } from '@/lib/design/competition';
import { usePoolDetail } from '@/lib/usePoolDetail';
import { useScreenStatusBar } from '@/lib/useScreenStatusBar';
import { useTheme } from '@/theme';

// Tab names accepted via the `?tab=` deep-link param. Anything else
// silently falls back to the leaderboard default — keeps an admin from
// landing on an unknown tab via a stale or malformed link.
const TAB_PARAM_VALUES: PoolTabKey[] = [
  // Showdown only. A pool without duels never offers the tab, so a stale
  // `?tab=duel` on another mode falls through to the leaderboard default
  // below — the same way `?tab=form` does on a league pool.
  'duel',
  'room',
  'leaderboard',
  'predictions',
  'form',
  'scoring',
  'info',
  'rounds',
  'members',
  'fees',
  'settings',
];

// Memoized tab panels + header. Switching tabs re-renders PoolDetailScreen so
// the active-pill highlight can move — but the panel/header contents don't
// depend on which tab is active. Without these memo boundaries every tab
// switch re-rendered all ~9 mounted panels, and the highlight couldn't repaint
// until that finished (up to a couple seconds on a big pool). memo() lets each
// panel bail out when its props are unchanged (they are, across a tab switch),
// so the switch commit stays cheap and the highlight snaps immediately. This
// doesn't block a panel's own data updates or internal state — only the
// redundant parent-triggered re-render.
//
// ⚠⚠ AND ON A SHOWDOWN POOL THERE IS A SECOND, SHARPER REASON: A COMMIT COSTS
// THE BAND FRAMES.
//
// On iOS every React commit pauses Reanimated until it has mounted, and the
// animated values for those frames are never applied — the mechanism is written
// out in `lib/useCountdown.ts`. The Showdown band's collapse follows the scroll
// 1:1, so any commit landing mid-drag shows as the band and its tab strip
// freezing and then jumping. The shorter the commit, the shorter the freeze.
//
// So on this screen a memo boundary is not only about wasted render time; it is
// about how long the band stops moving. Anything that defeats one — an inline
// closure, a freshly built element — is a scroll regression, which is why the
// props below are all either primitives or memoised.
const MemoPoolDetailHeader = memo(PoolDetailHeader);
// ⚠ THE BAND, AND IT WAS THE ONE CHILD WITHOUT A BOUNDARY. It is also the most
// expensive: two locally composed SVG avatars (~42 native views each) and six
// animated styles, all rebuilt on every screen render.
const MemoShowdownDuelHeader = memo(ShowdownDuelHeader);
// A designed pool's band (option A, 2026-12-20) folds the same way, so it needs the same boundary.
const MemoDesignedPoolHeader = memo(DesignedPoolHeader);
const MemoDuelTab = memo(DuelTab);
const MemoShowdownLeaderboard = memo(ShowdownLeaderboard);
const MemoShowdownRoom = memo(ShowdownRoom);
const MemoLeaderboardTab = memo(LeaderboardTab);
const MemoLeagueTableEntriesTab = memo(LeagueTableEntriesTab);
const MemoLmsEntriesTab = memo(LmsEntriesTab);
const MemoLeaguePickemEntriesTab = memo(LeaguePickemEntriesTab);
const MemoLmsScoring = memo(LmsScoring);
const MemoLeaguePickemScoring = memo(LeaguePickemScoring);
const MemoLeagueTableScoring = memo(LeagueTableScoring);
const MemoPredictionsTab = memo(PredictionsTab);
const MemoFormTab = memo(FormTab);
const MemoLeagueFormTab = memo(LeagueFormTab);
const MemoBPFormTab = memo(BPFormTab);
const MemoScoringTab = memo(ScoringTab);
const MemoPoolInfoTab = memo(PoolInfoTab);
const MemoRoundsTab = memo(RoundsTab);
const MemoMembersTab = memo(MembersTab);
const MemoFeesTab = memo(FeesTab);
const MemoSettingsTab = memo(SettingsTab);
/**
 * One page of the pager — shared with the Match Detail Centre since 2026-10-09,
 * when the two identical local copies became `CollapsibleTabPage`.
 *
 * ⚠ IT ONLY BITES WHEN ITS `children` ARE STABLE, which is the React Compiler's
 * job (`app.json` → `experiments.reactCompiler`) since `renderTab(key)` builds a
 * fresh element per call. Worth having either way: when it does bail out it saves
 * re-rendering five to eight `Animated.ScrollView`s, and when it doesn't the
 * panels inside are themselves memoised and bail out one level down.
 */
const MemoTabPage = memo(CollapsibleTabPage);

/** One shared empty list, so a pool with no rows yet does not hand a memoised tab a new array each render. */
const NO_LEAGUE_ENTRIES: LeagueLeaderboardEntry[] = [];

/**
 * How long after a TAPPED tab is chosen its content mounts: the pager's
 * animated `scrollTo` takes about 300 ms, and the mount must land after it (see
 * `openedTabs`).
 */
const TAB_MOUNT_AFTER_SLIDE_MS = 350;
/**
 * ⚠ THE SCOUT SHEET, FOR THE SAME REASON AS THE BAND. It is a gorhom
 * `BottomSheet`, so its open spring and its inner scroll both run on Reanimated,
 * and a commit landing mid-gesture stalls them — see the note above. Unmemoised,
 * every screen render rebuilt the whole report behind the sheet.
 */
const MemoDossierSheet = memo(DossierSheet);

export default function PoolDetailScreen() {
  const theme = useTheme();
  const { id, tab: tabParam, banter: banterParam } = useLocalSearchParams<{
    id: string;
    tab?: string;
    banter?: string;
  }>();
  const { data, loading, error, refresh } = usePoolDetail(id);
  // Publish "viewing this pool" to app-wide presence — web Banter UIs
  // show this member with an in-this-pool (vs online-elsewhere) dot.
  useReportActivePool(id);
  // Pull-to-refresh: spinner bound to real user gesture only. Background
  // refreshes (useFocusEffect, route-param changes) still call `refresh`
  // directly without surfacing the iOS spinner.
  //
  // The league Form tab keeps its own read, so a pull re-reads that too. ⚠ Only if it is open:
  // invalidating a query nothing is showing fetches nothing.
  const queryClient = useQueryClient();
  const { refreshing, onRefresh } = useManualRefresh(() =>
    Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: leagueFormKey(id) })]),
  );
  // Imperative handle to the banter bottom sheet. Opening is driven
  // from two places: the BanterFab tap (live user action) and the
  // `?banter=open` deep-link param (cold-start from a push tap or any
  // future incoming deep link).
  const banterSheetRef = useRef<BanterSheetHandle | null>(null);
  // Initial tab: read from `?tab=` if present (so the create-pool flow can
  // land admins on settings, etc.), else leaderboard. Only inspected on
  // first render — the user can navigate freely between tabs after that.
  const [tab, setTab] = useState<PoolTabKey>(() => {
    if (tabParam && TAB_PARAM_VALUES.includes(tabParam as PoolTabKey)) {
      return tabParam as PoolTabKey;
    }
    return 'leaderboard';
  });
  /**
   * ⚠ A TAB'S CONTENT MOUNTS THE FIRST TIME IT IS OPENED (item 8, step 2).
   *
   * Every tab used to mount with the screen, and with them their reads: the
   * member list three times, the rounds three times, scoring settings, entry
   * analytics. About thirteen requests to open a pool, for tabs most visits
   * never look at. Now only the landing tab's content mounts; the rest mount
   * when first opened and then STAY mounted, so coming back to one is instant.
   *
   * ⚠ ONLY THE CONTENT. Every page WRAPPER (`CollapsibleTabPage`) still mounts
   * with the screen, so the pager, scrolling and the collapsing Showdown header
   * are exactly as they were. The navigator is untouched: `enableScreens(false)`
   * stays.
   *
   * ⚠ A TAPPED TAB MOUNTS AFTER ITS SLIDE, not on the tap. Mounting a tab is a
   * heavy React commit, and on iOS (Reanimated 4.1) a commit pauses the running
   * animation — the tab pill would freeze mid-slide. A swiped tab has already
   * settled when it is chosen, so it mounts at once.
   */
  const [openedTabs, setOpenedTabs] = useState<ReadonlySet<PoolTabKey>>(() => new Set([tab]));
  const openTab = useCallback((key: PoolTabKey) => {
    setOpenedTabs((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  }, []);
  // Fractional page offset of the horizontal pager (0 = first tab,
  // 1 = second, etc). Was previously a useState updated by onScroll,
  // which forced a React re-render of the entire pool detail tree at
  // 60fps during every tab swipe/tap — including all mounted tabs and
  // the always-mounted BanterSheet — which tanked the swipe animation.
  // Switched to a Reanimated shared value driven by
  // useAnimatedScrollHandler: pageOffset.value updates run on the UI
  // thread with no React re-render, and PoolTabBar reads it via
  // useAnimatedReaction to drive its pill slide.
  const pageOffset = useSharedValue(0);
  /**
   * Vertical scroll of whichever tab is on screen, so the Showdown matchup
   * header can collapse as you read down.
   *
   * ⚠ IT LIVES HERE BECAUSE NOTHING ELSE COULD OWN IT. The header sits
   * outside the pager and every tab is its own ScrollView, so no single
   * scroll position existed — which is why the header could not collapse at
   * all before this. Each page writes its own offset in and hands it over
   * when it becomes the active page (see `CollapsibleTabPage`), lined up first
   * so the header keeps its fold across a swipe (2026-10-09).
   *
   * Written from the UI thread, read by an animated style. No re-render.
   */
  const scrollY = useSharedValue(0);
  /**
   * How tall the folding band is when expanded — Showdown's, or a designed
   * pool's (option A, 2026-12-20).
   *
   * ⚠ The band FLOATS over the pager — that is what lets it slide up without a
   * layout pass — so nothing reserves its space automatically. Every page pads
   * by this or its first screenful sits underneath the header. Unused for a
   * pool without a design, where the header is an ordinary sibling above the
   * pager.
   */
  const [bandHeight, setBandHeight] = useState(0);
  /**
   * How far the Showdown band folds — measured by the band, reported up, and
   * handed to every page so a swipe keeps the fold (`lib/collapsibleTabs.ts`).
   * Read only while the band is on screen; 0 leaves every page as it was.
   */
  const [collapseDistance, setCollapseDistance] = useState(0);
  /**
   * Whose scout report is open, if anybody's.
   *
   * ⚠⚠ IT LIVES HERE BECAUSE THE SHEET HAS TO. A gorhom `BottomSheet` lays out
   * where it sits in the tree, and every tab that can open one is inside the
   * pager's ScrollView — an absolutely positioned sheet there fills the scroll
   * CONTENT and is clipped by the viewport. The tabs ask; this screen renders.
   * Same reason `bandHeight` above is owned here rather than by `DuelTab`.
   */
  const [scoutingEntryId, setScoutingEntryId] = useState<string | null>(null);
  /** Stable, so `MemoDossierSheet` can bail out. An inline arrow defeats the boundary. */
  const closeScouting = useCallback(() => setScoutingEntryId(null), []);
  const { width } = useWindowDimensions();
  const pagerRef = useRef<Animated.ScrollView | null>(null);
  // When a tab change originates from a swipe, the pager has already
  // physically settled at the target page, so the tabIndex effect's
  // animated scrollTo would re-animate to the spot we're already at —
  // a visible hitch at the end of every swipe. This flag skips that one
  // scrollTo. Pill taps and the ?tab= deep link leave it false, so they
  // still animate the pager (and a width change still repositions).
  const skipPagerScrollRef = useRef(false);

  // UI-thread scroll worklet. Writes the fractional page offset into the
  // shared value on every scroll frame without touching React, so the
  // pool detail screen and all its mounted tabs are spared the 60fps
  // re-render that the old setState-based handler caused. Tab snapping
  // is handled separately by the JS-side onMomentumScrollEnd callback —
  // that one fires once per swipe, not per frame, so it stays a normal
  // event handler on the Animated.ScrollView.
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      'worklet';
      if (width > 0) pageOffset.value = e.contentOffset.x / width;
    },
  });

  // Refresh the leaderboard / pool data whenever the screen regains focus —
  // so an admin point adjustment from the member detail flow is reflected
  // in the leaderboard the moment we navigate back.
  const initialFocus = useRef(true);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useFocusEffect(
    useCallback(() => {
      if (initialFocus.current) {
        initialFocus.current = false;
        return;
      }
      refreshRef.current();
    }, []),
  );

  // ⚠ THE BUTTON'S COUNT IS HOME'S, NOT A SECOND COPY OF THE CHAT. This screen
  // used to mount the whole Banter hook just to read its unread number — about
  // eleven requests and a live channel on every pool open. Home keeps a count
  // per pool already (live from new messages, cleared when the sheet marks the
  // chat read), and it is the number on the pool's card, so the button and the
  // card can no longer disagree. A pool Home does not list (archived) shows 0.
  const { data: homeData } = useHomeData();
  const banterUnread =
    homeData?.pools.find((p) => p.poolId === id)?.unreadBanterCount ?? 0;

  // Auto-acknowledge pending actions when the user navigates to the relevant
  // tab. The `acknowledged_at` flip on user_pending_actions clears the tab
  // dot, pool card dot, bottom-tab dot, and decrements the OS app icon
  // badge — but leaves `completed_at` alone, so per-cell dots inside the
  // tab persist until the user taps the specific cell.
  //
  // - Form tab → badge_unlock + level_up notifications for this pool
  // - Predictions tab → deadline_warning notifications for this pool
  // - Other tabs → no associated action types in this alpha
  //
  // We deliberately don't acknowledge on screen mount, only on tab visit,
  // so an admin briefly opening the pool to peek at Leaderboard doesn't
  // accidentally clear Form-tab dots they haven't looked at.
  const pending = usePendingActions();
  const markPoolActionsAcknowledgedRef = useRef(pending.markPoolActionsAcknowledged);
  markPoolActionsAcknowledgedRef.current = pending.markPoolActionsAcknowledged;
  useEffect(() => {
    if (!id) return;
    if (tab === 'form') {
      void markPoolActionsAcknowledgedRef.current(id, 'badge_unlock');
      void markPoolActionsAcknowledgedRef.current(id, 'level_up');
    } else if (tab === 'predictions') {
      void markPoolActionsAcknowledgedRef.current(id, 'deadline_warning');
    }
  }, [id, tab]);

  // Honor `?banter=open` deep links — fires from a push-tap cold start
  // (community pushes route here via usePushNotificationHandlers).
  // One-shot: only inspected on initial mount so a back-and-forth
  // through the screen doesn't re-open the sheet on every focus.
  const banterDeepLinkConsumed = useRef(false);
  useEffect(() => {
    if (banterDeepLinkConsumed.current) return;
    if (banterParam !== 'open') return;
    if (!data) return;
    banterDeepLinkConsumed.current = true;
    // BanterSheet wraps a gorhom BottomSheet that initializes its
    // Reanimated internals async — calling `expand()` immediately after
    // the BanterSheet mounts silently no-ops because the inner sheetRef
    // isn't attached yet (the outer forwardRef IS, so the optional
    // chain in useImperativeHandle returns truthy, but the wrapped
    // sheetRef.current?.expand() still sees null).
    //
    // 400ms setTimeout + nested rAF clears the bring-up window AND
    // aligns the open animation with the next paint frame. The user
    // is already mid-cold-start transition (splash → home → pool) so
    // the delay reads as a deliberate animation, not a hang.
    const t = setTimeout(() => {
      requestAnimationFrame(() => {
        banterSheetRef.current?.open();
      });
    }, 400);
    return () => clearTimeout(t);
  }, [banterParam, data]);

  const isAdmin = data?.pool.isAdmin ?? false;
  const isProgressive = data?.pool.predictionMode === 'progressive';
  const isLeague = data?.pool.isLeague ?? false;
  const isTableMode = isLeague && data?.pool.leagueMode === 'table';
  // ⚠ Read off `data`, like every flag around it — NOT off `pool`, which is
  // destructured ~150 lines below. `useMemo` evaluates both its factory and its
  // dependency array during render, so reaching for `pool` up here is a
  // ReferenceError before the early returns have even run.
  const leagueMode = data?.pool.leagueMode ?? null;
  /**
   * ⚠ DEFINED WITH THE OTHER FLAGS, not beside the JSX that reads it. It used
   * to sit just above the `return`, which worked only because `renderTab` is
   * not CALLED until then — a const in the temporal dead zone that happens to
   * be initialised in time. The same shape already cost a ReferenceError once
   * on this screen; this is not the place to rely on call order.
   */
  const isShowdownPool = isLeague && leagueMode === 'showdown';
  // Has table picking closed? Drives what the Predictions tab offers and
  // whether rivals' tables can be opened. The pool row already carries it, so
  // no query is needed — and it is the same fact the database trigger and RLS
  // both key on, rather than a second definition of "closed".
  const tableIsLocked = data?.pool.leagueTableLockAt
    ? new Date(data.pool.leagueTableLockAt).getTime() <= Date.now()
    : false;
  // Last Man Standing's round, fetched only for a pool that plays it.
  //
  // ⚠ A SEPARATE READ, not a widening of `usePoolDetail`. That hook serves every
  // pool type, and hanging a mode's payload off it would make all 623 World Cup
  // pools carry a shape only one league mode ever uses. The picker route reads
  // the same key, so opening it from here costs nothing.
  //
  // ⚠ Its picks are gated by RLS on the CALLER's client server-side, which is
  // why nothing on the phone filters them: a rival's club is absent until the
  // matchweek locks, and absence is the gate rather than a flag to respect.
  const isLms = isLeague && data?.pool.leagueMode === 'last_man_standing';
  /**
   * Pick'em's open matchweek and its real lock, for the Info card.
   *
   * ⚠ The same `useLeaguePool` the Pick'em tabs call, so React Query serves it
   * from one cache rather than fetching the 165 kB season twice.
   *
   * ⚠ `lock_at`, NOT the first kickoff — migration 101 closes picks an hour
   * earlier, and the two differ on every matchweek from 3 onward.
   */
  const pickemLeague = useLeaguePool(data?.pool.leagueMode === 'pickem' ? id : null);
  // ⚠ Null for every other mode — the payload is the whole season, and a pool
  // with no duels has no reason to pull it. The HEADER needs this, which is
  // why it is here rather than inside `DuelTab`: the header renders outside
  // the pager, above the tab that shows the same bout.
  const duel = useDuel(leagueMode === 'showdown' ? id : null);
  /**
   * Where each member sits, for the `position · PTS` line under their name.
   *
   * ⚠ From the LEADERBOARD, which is the engine's stored order — never
   * recomputed from points here. `league_finalize_ranks` already resolves ties
   * through a seven-key cascade, and a second ordering on this screen would
   * disagree with the Leaderboard tab one swipe away.
   *
   * ⚠⚠ `total_points` IS THE PICKING HALF ONLY. Migration 121: *"`total_points`
   * is what your picking scored; `duel_points` ... lives beside it"* — two
   * columns, summed by the ranker's ORDER BY and by nothing else. `points` here
   * therefore carries the picks, and anything showing a member's SEASON total
   * has to add `duel_points` itself.
   *
   * The header reads this map for a corner's `· N pts`, which is the picking
   * figure. That is the honest label for it there; the Leaderboard sums the two
   * because a leaderboard is about the rank.
   */
  const duelStandings = useMemo(() => {
    const m = new Map<string, Standing>();
    for (const e of data?.leagueLeaderboard ?? []) {
      m.set(e.entry_id, {
        // The avatar gradient is keyed on the PERSON, not the entry — that is what
        // makes a member the same colour here as in Banter.
        userId: e.user_id ?? null,
        // ⚠⚠ `avatarColour` WAS MISSING FROM THIS MAP. The duel screen's copy
        // (`duel/[matchweek].tsx`) has always set it, so a member who PICKED a colour saw it
        // honoured there and hashed here — the same header, two colours, depending on which
        // screen you opened it from.
        avatarColour: e.avatar_colour ?? null,
        avatarBuild: e.avatar_build ?? null,
        rank: e.current_rank ?? null,
        previousRank: e.previous_rank ?? null,
        points: e.total_points ?? 0,
        // For the scouting card's accuracy — same row, no second read.
        correct: e.pickem?.correct_count ?? 0,
        lastFive: e.pickem?.last_five ?? [],
      });
    }
    return m;
  }, [data?.leagueLeaderboard]);

  /**
   * The viewer's own corner, for the sealed band.
   *
   * ⚠ IT EXISTS BECAUSE `duel.current` DOES NOT, THROUGH HALF THE CYCLE. RLS
   * (116) withholds a sealed week's duel rows, so the header has no bout to
   * read "you" off during phases 1 and 6 — which is most of any given week. The
   * member's own entry was never the part being kept secret.
   *
   * ⚠ `ownName` COMES FROM THE POOL PAYLOAD, not from `duel.names`: that map is
   * built from the two sides of every REVEALED duel and is empty in a pool whose
   * draw has not opened yet. See `useDuel`'s note on the field.
   */
  /**
   * The two one-shot markers, and the phase they decide.
   *
   * ⚠ THE MARKERS ARE READ SEPARATELY FROM THE LEAGUE CONTRACT, on purpose —
   * see `useCeremonyMarkers`. They are per-VIEWER, and the season payload they
   * would otherwise ride on is the one thing the read-path review says to cache.
   */
  const ceremony = useCeremonyMarkers(duel.ownEntryId);

  /**
   * ⚠ ONE DERIVATION FOR ALL SIX PHASES. Nothing on this screen may ask "is it
   * revealed?" or "is it sealed?" for itself — `duelPhase` is the only answer,
   * and its header records what a second ad-hoc chain cost in production.
   *
   * ⚠ IT WAITS FOR THE MARKERS. Until `ready`, the machine would be told nobody
   * has watched anything and would throw a walkout over a member who met their
   * opponent days ago. `failed` is treated the same as "already seen": missing
   * one ceremony is recoverable, replaying it on every app open is not.
   */
  /**
   * ⚠ PULLED OUT AS LOCALS SO THE DEPENDENCY ARRAYS NAME STABLE REFERENCES.
   * `useDuel` returns a fresh object literal every render, so depending on
   * `duel` itself would defeat every memo below it — but each of these fields
   * is individually `useMemo`d inside the hook, so naming them is both correct
   * and something the exhaustive-deps rule can actually check.
   */
  const { current: duelCurrent, sealed: duelSealed, lastSettled: duelLastSettled } = duel;
  const duelCount = duel.duels.length;
  const duelIsInPlay = duel.isInPlay;
  const duelLastSettledAt = duel.lastSettledAt;
  const duelOwnName = duel.ownName;

  const duelPhaseState = useMemo(() => {
    const currentDuelId = duelCurrent?.duel.duel_id ?? null;

    /**
     * ⚠ WHILE THE MARKERS ARE UNKNOWN, BOTH CEREMONIES ARE SUPPRESSED — and
     * suppression is expressed as VALUES rather than as an extra branch, so
     * `duelPhase` keeps exactly one code path.
     *
     * Saying "the reveal I last watched is the one on screen" makes the machine
     * return `scouting`; saying "I last saw the recap at the moment the duel
     * settled" makes `settled_at > seen` false. Both are the honest reading of
     * "we do not know yet, so do not throw a full-screen takeover at anybody".
     */
    const known = ceremony.ready;

    /**
     * ⚠ THE REVEAL COLUMN MAY BE KNOWN-ABSENT, WHICH IS NOT THE SAME AS NULL.
     * Migration 136 is applied by hand, so between the code shipping and the
     * migration running there is a window where the walkout can be OPENED but
     * its dismissal cannot be STORED — which would replay it on every app open.
     * Saying "the reveal I last watched is the one on screen" closes it until
     * the column exists, and it re-arms itself the moment 136 lands.
     */
    const seen = ceremony.markers.lastRevealSeenDuel;
    const revealSeenDuel = !known || seen === MISSING ? currentDuelId : seen;

    return duelPhase({
      hasDraw: duelCount > 0 || duelSealed !== null,
      current: duelCurrent
        ? {
            duelId: duelCurrent.duel.duel_id,
            matchweek: duelCurrent.matchweek,
            settledAt: duelCurrent.duel.settled_at,
          }
        : null,
      sealedMatchweek: duelSealed?.matchweek ?? null,
      isInPlay: duelIsInPlay,
      lastSettledAt: duelLastSettledAt,
      revealSeenDuel,
      recapSeenAt: known ? ceremony.markers.lastRecapSeenAt : duelLastSettledAt,
    });
  }, [
    duelCount,
    duelSealed,
    duelCurrent,
    duelIsInPlay,
    duelLastSettledAt,
    ceremony.ready,
    ceremony.markers,
  ]);

  const [walkoutOpen, setWalkoutOpen] = useState(false);

  /**
   * ⚠ CLOSING COUNTS AS WATCHING, HOWEVER IT IS CLOSED — finished, skipped, or
   * backed out of at two seconds. That is the accessibility floor: if the
   * ceremony cannot render for somebody, they press Reveal, close it, and the
   * band names their opponent. Nobody may be trapped behind an animation that
   * will not play.
   */
  /**
   * ⚠ A NAMED CALLBACK RATHER THAN AN INLINE ARROW, and on this screen that is a
   * performance fact and not a style preference: `onReveal` is a prop of the
   * memoised band, so a fresh closure every render defeats the boundary and each
   * commit costs the collapse another frame. See the note by the Memo block.
   */
  const openWalkout = useCallback(() => setWalkoutOpen(true), []);

  const closeWalkout = useCallback(() => {
    setWalkoutOpen(false);
    const duelId = duelCurrent?.duel.duel_id;
    if (duelId) ceremony.markRevealSeen(duelId);
  }, [duelCurrent, ceremony]);

  /**
   * The recap, built from the bout that most recently settled.
   *
   * ⚠ FROM `lastSettled`, NOT `current`. By the time somebody opens the app on
   * a Tuesday, `current` is already next week's duel — reading the recap off it
   * would recap a week nobody has played.
   */
  const duelRecap = useMemo(() => {
    const b = duelLastSettled;
    if (!b || !duelPhaseState.recapPending) return null;
    return {
      duelId: b.duel.duel_id,
      matchweek: b.matchweek,
      you: {
        name: duelOwnName ?? 'You',
        userId: duelStandings.get(b.you.entryId)?.userId ?? null,
        avatarColour: duelStandings.get(b.you.entryId)?.avatarColour ?? null,
        avatarBuild: duelStandings.get(b.you.entryId)?.avatarBuild ?? null,
        score: b.you.accuracy ?? 0,
      },
      // ⚠ NULL IS A BYE and must stay structural. A bye pays DUEL_BYE, which
      // IS DUEL_TIE, so anything reading the points to detect one calls it a
      // draw against an opponent who never existed.
      them: b.them
        ? {
            name: b.them.name,
            userId: duelStandings.get(b.them.entryId)?.userId ?? null,
            avatarColour: duelStandings.get(b.them.entryId)?.avatarColour ?? null,
            avatarBuild: duelStandings.get(b.them.entryId)?.avatarBuild ?? null,
            score: b.them.accuracy ?? 0,
          }
        : null,
      points: b.you.points,
    };
  }, [duelLastSettled, duelOwnName, duelPhaseState.recapPending, duelStandings]);

  /** ⚠ BOTH BUTTONS STAMP. Reading the story is not a reason to be told the news again. */
  const dismissRecap = useCallback(() => ceremony.markRecapSeen(), [ceremony]);
  const reviewRecap = useCallback(() => {
    ceremony.markRecapSeen();
    if (duelRecap) router.push(`/pool/${id}/duel/${duelRecap.matchweek}`);
  }, [ceremony, duelRecap, id]);

  const duelYou = useMemo(
    () =>
      duel.ownEntryId ? { entryId: duel.ownEntryId, name: duel.ownName ?? 'You' } : null,
    [duel.ownEntryId, duel.ownName],
  );

  const pickemDeadline = (() => {
    const season = pickemLeague.data?.season;
    const open = season?.openMatchweekNumber ?? null;
    if (open === null) return null;
    const mw = season?.matchweeks.find((m) => m.number === open);
    return mw?.lock_at ? { matchweek: open, locksAt: mw.lock_at } : null;
  })();

  const lmsQuery = useQuery({
    queryKey: ['lms', id],
    queryFn: () => fetchLmsState(id),
    enabled: isLms,
  });
  // Implicit toggle: fee tracking is "on" iff the admin has set a
  // positive entry fee in Settings. Drives both the Fees tab visibility
  // in the tab bar and the Fees & Prize Pool card in PoolInfoTab.
  const feesEnabled = (data?.pool.entryFee ?? 0) > 0;
  // A pool's own design, by the one rule (any part saved; lib/poolDesign.ts) — the cards and the
  // header use the same. Its main colour tints the screen; its accent fills the selected tab.
  // ⚠ NOT FOR SHOWDOWN (Ryan, 2026-12-20): the duel page keeps SportPool's look; a Showdown pool's
  // cards and landing page still take its design.
  //
  // ⚠ MEMOISED: it is a prop of the folding band (option A, 2026-12-20), and a fresh object every
  // render would re-render the band mid-scroll — on iOS that is a band that stops moving.
  const designPool = data?.pool ?? null;
  const design = useMemo(
    () =>
      designPool && !isShowdownPool
        ? cardDesign(designPool, leagueColorFor(designPool.externalLeagueId))
        : null,
    [designPool, isShowdownPool],
  );
  const accentColor = design ? design.color : null;
  // The design's accent, which is WHITE when none is chosen: the tabs sit inside the main colour
  // now, so a selected tab filled with the main colour would vanish into it.
  const bandAccent = design ? design.accent : null;
  // Memoised on its two inputs: the tab bar below is itself memoised, and a fresh object every
  // render would rebuild it every render.
  const selectedTab = useMemo(
    () => (accentColor ? selectedTabColours(accentColor, bandAccent) : null),
    [accentColor, bandAccent],
  );
  /**
   * A LIGHT design (dark words, light designs step 3): the header is light, so the clock and battery
   * over it turn dark, and the idle tabs take its dark words. Every other design keeps white.
   */
  const lightDesign = design?.look.light ?? false;
  const bandInk = design ? design.look.quiet : null;
  /** The clock and battery: white over Showdown's band and a design's colour, dark over a light design. */
  const barStyle = poolStatusBarStyle(isShowdownPool, design?.look ?? null);
  // ⚠ Same FIVE arguments as the tab bar's own call, and they have to stay that
  // way: this list orders the PAGER PAGES and that one orders the PILLS. If they
  // disagree, tapping a pill scrolls to somebody else's tab.
  //
  // ⚠ `pool.leagueMode` is in the dependency array, and it is load-bearing. It
  // decides whether the Duel tab exists, so leaving it out would let the pager
  // keep a page list from before the mode was known while the pill strip — which
  // has no memo — already showed Duel. Every pill would then open the tab to its
  // left.
  const visibleTabs = useMemo(
    () => getVisiblePoolTabs(isAdmin, isProgressive, feesEnabled, isLeague, leagueMode),
    [isAdmin, isProgressive, feesEnabled, isLeague, leagueMode],
  );
  /**
   * The tab a pool OPENS on is the first one it offers.
   *
   * Ryan: a Showdown pool should land on Duel. It cannot be a different literal
   * in `useState` — that initialiser runs before `usePoolDetail` resolves, so
   * the mode is not known yet.
   *
   * ⚠⚠ AND IT CANNOT BE AN EFFECT EITHER, which is what the first two attempts
   * were. An effect runs AFTER the commit, so on the render where the pool
   * arrives the screen is committed with the OLD tab against the NEW tab list —
   * and for a Showdown pool that is a real change of position: 'leaderboard'
   * moves from index 0 to index 1, because Duel has just appeared in front of
   * it. The pager effect duly animates to page 1, `handleMomentumScrollEnd`
   * fires when it lands there, reads 'leaderboard' off the settled page and
   * writes it back to state — setting `skipPagerScrollRef` on the way, which
   * suppresses the scroll back. The landing was correct and something else
   * overruled it a frame later: "it opens on Duel then quickly switches".
   *
   * ⚠ SO IT IS AN ADJUSTMENT DURING RENDER — React's documented pattern for
   * deriving state from changed props. React discards this render and re-runs
   * immediately, so nothing is ever committed holding the wrong pairing:
   * `tabIndex` below is computed from the landed tab on the very first render
   * that knows the mode, the pager is never told to go anywhere else, and there
   * is no scroll for the momentum handler to misread.
   *
   * ⚠ GUARDED BY THE POOL ID IN STATE, not a ref. A ref written during render
   * is the thing React's own guidance warns about — it survives the discarded
   * render, so under StrictMode's double invoke the guard has already flipped
   * before the state it guards was ever set. The pool id also re-lands
   * correctly if this screen is ever reused for a different pool.
   *
   * ⚠ AND IT IS `visibleTabs[0]`, NOT `'duel'`. The first tab a mode offers is
   * already the right landing for every mode — Showdown puts Duel in front,
   * everything else leads with Leaderboard, exactly where they landed before.
   * `lib/poolTabs.ts` owns that order and has tests for it.
   */
  const [landedFor, setLandedFor] = useState<string | null>(null);
  if (data && landedFor !== data.pool.poolId) {
    setLandedFor(data.pool.poolId);
    // A `?tab=` deep link is a choice; `useState` already honoured it.
    const deepLinked = tabParam && TAB_PARAM_VALUES.includes(tabParam as PoolTabKey);
    const landing = visibleTabs[0];
    if (!deepLinked && landing && landing !== tab) {
      setTab(landing);
      // The landing tab is the one on screen at once: mount it now, not after
      // a slide that never happens.
      if (!openedTabs.has(landing)) setOpenedTabs(new Set(openedTabs).add(landing));
    }
  }

  /**
   * ⚠ RE-ASSERT THE BAR ON THE WAY BACK IN.
   *
   * The `<StatusBar style="light">` below applies on mount and on a style
   * CHANGE — it does not re-apply when this screen is returned to. The duel
   * decision page pushes on top and sets `dark` (its background is near-white
   * and white glyphs vanish on it), and without this the clock and battery
   * stayed black over the dark Showdown band on the way back.
   *
   * ⚠ THIS SCREEN OWNS THE ANSWER, so this screen gives it. The decision page
   * restoring the bar itself would mean knowing which pool it came from and
   * whether that pool is a Showdown — a fact it has no business holding.
   *
   * ⚠ `'auto'` FOR AN ORDINARY POOL, not `'dark'`: those have no band, so the
   * bar follows the device theme exactly as the root layout sets it.
   *
   * ⚠ IT SITS HERE, BELOW `accentColor`, AND NOT WITH THE OTHER FOCUS EFFECTS.
   * A `useCallback` dependency array is evaluated during RENDER, so reading
   * either of these from further up the component is a temporal-dead-zone
   * ReferenceError rather than a stale value.
   */
  useScreenStatusBar(barStyle);

  /**
   * ⚠ STABLE, BECAUSE IT IS A PROP OF THE MEMOISED TAB STRIP — which is itself a
   * prop of the memoised band. A plain function declaration in the render body
   * (which this was) gets a new identity every render and breaks both boundaries.
   */
  const handleTabTap = useCallback((next: PoolTabKey) => setTab(next), []);

  /**
   * ⚠⚠ ONE `RefreshControl` ELEMENT FOR EVERY PAGE, BUILT ONCE.
   *
   * It used to be constructed inside the `visibleTabs.map`, so every render of
   * this screen allocated five to eight of them and handed each page a prop it
   * had to treat as changed. React instantiates the descriptor once per parent,
   * so sharing it is not sharing STATE — each page still gets its own control.
   */
  const refreshControl = useMemo(
    () => (
      <RefreshControl
        refreshing={refreshing}
        onRefresh={onRefresh}
        // The spinner sits on the page, not the header: a light design's colour (white, yellow…)
        // would vanish there, so it takes SportPool's blue.
        tintColor={accentColor && !lightDesign ? accentColor : theme.colors.primary}
      />
    ),
    [refreshing, onRefresh, accentColor, lightDesign, theme.colors.primary],
  );

  /**
   * The tab strip, hoisted above the early returns so it can be memoised.
   *
   * ⚠⚠ IT IS THE BAND'S `children`, AND THAT IS WHY IT HAD TO MOVE. A freshly
   * built element every render means `children !== prevChildren`, which defeats
   * `memo(ShowdownDuelHeader)` however stable everything else is — and on iOS a
   * band that re-renders mid-drag is a band that stops moving. It sat below the
   * early returns, where no hook may go.
   *
   * ⚠ IT READS `data?.pool`, like every other flag up here, rather than the `pool`
   * destructured below — see the note on `leagueMode`. Null while the pool is
   * loading, which the early returns mean nothing ever renders.
   *
   * ⚠ Still the SAME `PoolTabBar` for every mode and still passed as a child
   * rather than duplicated: two copies of the pill list is how the pager and the
   * pills start disagreeing about tab order.
   */
  const poolIdForTabs = data?.pool.poolId ?? null;
  const tabBar = useMemo(() => {
    if (!poolIdForTabs) return null;
    return (
      <PoolTabBar
        active={tab}
        onChange={handleTabTap}
        isAdmin={isAdmin}
        isProgressive={!!isProgressive}
        feesEnabled={feesEnabled}
        isLeague={isLeague}
        pageOffset={pageOffset}
        accentColor={accentColor}
        selectedFill={selectedTab}
        poolId={poolIdForTabs}
        leagueMode={leagueMode}
        // The Showdown band is lit from both edges, stays dark in both app
        // themes, and the strip sits inside it — so the strip goes transparent
        // AND dark, from the one flag that says where it is.
        onDarkBand={isShowdownPool}
        // A designed pool's strip sits inside its colour band (option A).
        onColourBand={accentColor !== null}
        colourBandInk={bandInk}
      />
    );
  }, [
    tab,
    handleTabTap,
    isAdmin,
    isProgressive,
    feesEnabled,
    isLeague,
    pageOffset,
    accentColor,
    selectedTab,
    bandInk,
    poolIdForTabs,
    leagueMode,
    isShowdownPool,
  ]);
  /** The header floats over the pager and folds: Showdown's band, or a designed pool's. */
  const hasBand = isShowdownPool || accentColor !== null;

  const tabIndex = Math.max(0, visibleTabs.indexOf(tab));

  // A tab that is no longer offered leaves the screen in two minds: `tab` still
  // says 'form', but `indexOf` returns -1 so the pager sits on page 0 and no
  // pill is lit. Reachable via `?tab=form` on a league pool, and via a pool
  // whose visible set changes under the viewer (an admin losing rights, fee
  // tracking switched off). Snap to the first real tab instead.
  //
  // ⚠ ONLY ONCE THE POOL HAS LOADED. Before that the list is a guess without Settings or Duel in
  // it, so a pool opened on either was sent to Leaderboard before it had arrived.
  const offered = offeredTab(tab, visibleTabs, !!data);
  useEffect(() => {
    if (offered === tab) return;
    setTab(offered);
    openTab(offered);
  }, [offered, tab, openTab]);

  // A tab chosen by a TAP (or any other path) mounts once its slide has had
  // time to finish. A swipe has already called `openTab` itself, so for it
  // this does nothing. If the member moves on before it fires, that tab simply
  // is not mounted yet.
  useEffect(() => {
    if (openedTabs.has(tab)) return;
    const t = setTimeout(() => openTab(tab), TAB_MOUNT_AFTER_SLIDE_MS);
    return () => clearTimeout(t);
  }, [tab, openedTabs, openTab]);


  // Stable identity so the memoized Settings panel isn't re-rendered on every
  // tab switch by a fresh inline closure. Reads pool via `data` (optional) so
  // it can sit above the loading/error early-returns without breaking the
  // rules of hooks.
  const handleOpenScoring = useCallback(() => {
    if (!data) return;
    router.push(
      `/pool/${data.pool.poolId}/scoring-config${
        data.pool.predictionMode === 'bracket_picker' ? '?mode=bracket_picker' : ''
      }`,
    );
  }, [data]);

  /**
   * ⚠ THE PAGER APPEARING IS A REASON TO MOVE IT, not only the tab changing. It mounts on its
   * first page, after the spinner; and a tab can sit at the same place in the list before and after
   * the pool loads, so an effect on `tabIndex` alone ran once, at a pager that was not there, and
   * left Leaderboard lit over an empty page. The same two early returns below decide `pagerShown`.
   */
  const pagerShown = !!data && !error;
  const pagerLandedRef = useRef(false);
  useEffect(() => {
    const move = pagerMove({ pagerShown, landed: pagerLandedRef.current, swiped: skipPagerScrollRef.current });
    pagerLandedRef.current = pagerShown;
    skipPagerScrollRef.current = false;
    if (move === 'wait' || move === 'stay') return;
    pagerRef.current?.scrollTo({ x: tabIndex * width, animated: move === 'slide' });
  }, [pagerShown, tabIndex, width]);

  if (loading && !data) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={{ flex: 1, backgroundColor: theme.colors.snow }}
      >
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !data) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={{ flex: 1, backgroundColor: theme.colors.snow }}
      >
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: theme.spacing.xl,
            gap: theme.spacing.md,
          }}
        >
          <Text variant="sectionHeader" align="center">
            Couldn&apos;t load pool
          </Text>
          {error ? (
            <Text variant="body" color="slate" align="center">
              {error}
            </Text>
          ) : null}
          <Button title="Try Again" onPress={refresh} />
        </View>
      </SafeAreaView>
    );
  }

  const {
    pool,
    leaderboard,
    league,
    leagueLeaderboard,
    awards,
    superlatives,
    matchdayMvp,
    matchdayInfo,
  } = data;

  // The viewer's own entry in a league pool, taken from the leaderboard rows
  // rather than fetched — they are already loaded and already scoped to this
  // pool. `/table-prediction` falls back to the caller's first entry when this
  // is null, so a miss is a slower path, never a wrong one.
  const ownLeagueEntryId =
    leagueLeaderboard?.find((e) => e.user_id === pool.currentUserId)?.entry_id ?? null;

  function handleMomentumScrollEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    const nextTab = visibleTabs[i];
    if (nextTab && nextTab !== tab) {
      // The pager already settled at page `i`; suppress the redundant
      // animated scrollTo the tabIndex effect would otherwise fire.
      skipPagerScrollRef.current = true;
      setTab(nextTab);
      // Already settled on it: mount it now.
      openTab(nextTab);
    }
  }

  function renderTab(key: PoolTabKey) {
    switch (key) {
      // Showdown only — `getVisiblePoolTabs` never offers this key elsewhere,
      // so reaching it means the pool has duels.
      case 'duel':
        return (
          <MemoDuelTab
            poolId={pool.poolId}
            standings={duelStandings}
            /* ⚠ THE SAME ANSWER THE BAND USES. One derivation decides whether
               the opponent may be named, so the header and the cards under it
               cannot disagree about whether you currently have one. */
            opponentVisible={duelPhaseState.opponentVisible}
            onScout={setScoutingEntryId}
          />
        );
      case 'room':
        return (
          <MemoShowdownRoom
            poolId={pool.poolId}
            standings={duelStandings}
            /* ⚠ ONLY WHILE THE WALKOUT IS STILL OWED. `revealable` is the one
               phase where a duel is visible to the database and not yet to the
               member; every other phase either has no current duel or has one
               they have already met. */
            unwatchedMatchweek={
              duelPhaseState.phase === 'revealable' ? duelPhaseState.matchweek : null
            }
          />
        );
      case 'leaderboard':
        // ⚠ Showdown gets its OWN board. The shared one shows a single total,
        // and the whole point here is the split — picks and duels are one
        // number since migration 121, and seeing them apart is the reason the
        // Duels view exists at all.
        if (isShowdownPool) {
          return (
            <MemoShowdownLeaderboard
              poolId={pool.poolId}
              entries={leagueLeaderboard ?? []}
              currentUserId={pool.currentUserId}
            />
          );
        }
        return (
          <MemoLeaderboardTab
            poolId={pool.poolId}
            entries={leaderboard}
            currentUserId={pool.currentUserId}
            awards={awards}
            superlatives={superlatives}
            matchdayMvp={matchdayMvp}
            matchdayInfo={matchdayInfo}
            league={league}
            leagueEntries={leagueLeaderboard}
            // The same lock the picker switches on — one fact, one source.
            tableIsLocked={tableIsLocked}
          />
        );
      case 'predictions': {
        // The rule lives in `lib/leagueSurface.ts`. A league pool must never
        // reach the World Cup wizard — its picks are in `league_predictions`,
        // which that wizard never touches, so it rendered empty with nothing to
        // explain why. Picking on a phone is not built and is not being built
        // yet (Ryan, 2026-09-02); this says so rather than showing a broken
        // screen.
        const surface = predictionSurfaceFor({
          isLeague: pool.isLeague,
          leagueMode: pool.leagueMode,
        });
        // Table mode keeps this tab and this name, and lists ENTRIES like the
        // World Cup does — the picking itself is a route away. See
        // `leagueSurface.ts` and `LeagueTableEntriesTab`.
        if (surface === 'league-table') {
          return (
            <MemoLeagueTableEntriesTab
              poolId={pool.poolId}
              entries={leagueLeaderboard ?? []}
              currentUserId={pool.currentUserId}
              isLocked={tableIsLocked}
              lockAt={pool.leagueTableLockAt}
            />
          );
        }
        if (surface === 'league-lms') {
          return (
            <MemoLmsEntriesTab
              poolId={pool.poolId}
              state={lmsQuery.data ?? null}
              loading={lmsQuery.isPending}
              error={
                lmsQuery.isError
                  ? lmsQuery.error instanceof Error
                    ? lmsQuery.error.message
                    : 'The round could not be loaded.'
                  : null
              }
              currentUserId={pool.currentUserId}
            />
          );
        }
        // Pick'em's landing is a MATCHWEEK, then the entries in it — the only
        // league mode whose landing needs a week, because its reveal is
        // per-matchweek rather than one deadline a season. The picking is a
        // route away, like Table's and LMS's and for the same layout reason.
        if (surface === 'league-pickem') {
          return (
            <MemoLeaguePickemEntriesTab
              poolId={pool.poolId}
              entries={leagueLeaderboard ?? []}
              onScout={setScoutingEntryId}
            />
          );
        }
        if (surface === 'league-read-only') {
          return (
            <TabPlaceholder
              icon="iphone.and.arrow.forward"
              title="Make your picks on the web"
              caption="This pool's picking screen isn't on the phone yet. Everything else here is up to date."
            />
          );
        }
        return (
          <MemoPredictionsTab
            poolId={pool.poolId}
            maxEntriesPerUser={pool.maxEntriesPerUser}
            predictionMode={pool.predictionMode}
            predictionDeadline={pool.predictionDeadline}
            isAdmin={pool.isAdmin}
          />
        );
      }
      case 'form':
        // Pick'em and Showdown only: `getVisiblePoolTabs` offers no league pool the World Cup's tab.
        if (pool.isLeague) {
          return (
            <MemoLeagueFormTab
              poolId={pool.poolId}
              entries={leagueLeaderboard ?? NO_LEAGUE_ENTRIES}
              currentUserId={pool.currentUserId}
              competition={pool.competitionName}
              visible={tab === 'form'}
            />
          );
        }
        return pool.predictionMode === 'bracket_picker' ? (
          <MemoBPFormTab poolId={pool.poolId} />
        ) : (
          <MemoFormTab poolId={pool.poolId} />
        );
      case 'scoring':
        // ⚠ The World Cup Scoring tab lists group bonuses, bracket pairings and
        // a top scorer. A table pool awards none of them and pays for things
        // that list names nowhere, so it was describing a different game.
        if (pool.leagueMode === 'table') {
          return <MemoLeagueTableScoring poolId={pool.poolId} entryId={ownLeagueEntryId} />;
        }
        // ⚠ And Last Man Standing awards nothing at all — no points exist in the
        // mode — so the World Cup tab's group bonuses and exact-scoreline prices
        // were not merely unfinished, they were another game's rules.
        if (pool.leagueMode === 'last_man_standing') {
          return (
            <MemoLmsScoring
              state={lmsQuery.data ?? null}
              loading={lmsQuery.isPending}
              error={
                lmsQuery.isError
                  ? lmsQuery.error instanceof Error
                    ? lmsQuery.error.message
                    : 'The rules could not be loaded.'
                  : null
              }
            />
          );
        }
        // ⚠ And Pick'em's World Cup tab carried one line that was WRONG rather
        // than merely irrelevant: at Results depth the engine charges a correct
        // tap at the pool's TOP price (066), and that screen printed "Correct
        // Result — 50" beneath it. A member who called Arsenal to win read that
        // their pick was worth half what it pays.
        // ⚠ SHOWDOWN TOO, and it was falling through to the World Cup tab —
        // group bonuses, a ×8 Final multiplier, penalty shootouts and a
        // 1,000-point Champion bonus, none of which it can score. It is a
        // PICK'EM WITH A LAYER (Decision 9), so it gets the same screen plus
        // the duel card rather than a screen of its own.
        if (pool.leagueMode === 'pickem' || pool.leagueMode === 'showdown') {
          return (
            <MemoLeaguePickemScoring
              poolId={pool.poolId}
              showDuel={pool.leagueMode === 'showdown'}
            />
          );
        }
        return (
          <MemoScoringTab
            poolId={pool.poolId}
            predictionMode={pool.predictionMode}
          />
        );
      case 'info':
        return (
          <MemoPoolInfoTab
            pool={pool}
            // ⚠ Without this the card reads the league SENTINEL — the season's
            // last kickoff, 269 days out on the live pool — under an "Open"
            // badge, while picking actually closes this week.
            // ⚠ BOTH weekly modes now. Pick'em's date was SUPPRESSED rather
            // than corrected when LMS was fixed — the card had no idea which
            // matchweek it was on, and a blank beat a confident wrong date.
            // The league contract carries the matchweeks now, so it can be
            // right instead of absent.
            matchweekDeadline={
              lmsQuery.data?.open_matchweek != null && lmsQuery.data.open_locks_at
                ? { matchweek: lmsQuery.data.open_matchweek, locksAt: lmsQuery.data.open_locks_at }
                : pickemDeadline
            }
          />
        );
      case 'rounds':
        return <MemoRoundsTab poolId={pool.poolId} />;
      case 'members':
        return <MemoMembersTab poolId={pool.poolId} />;
      case 'fees':
        return <MemoFeesTab pool={pool} />;
      case 'settings':
        return (
          <MemoSettingsTab
            pool={pool}
            onSaved={refresh}
            onOpenScoring={handleOpenScoring}
          />
        );
    }
  }

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, backgroundColor: theme.colors.snow }}
    >
      {/* Branded headers paint a dark color band behind the status bar; force
          light icons so the clock/battery stay legible. Unmounts when the
          screen leaves and the root-layout's "auto" style takes over again. */}
      {/*
        ⚠ Also for Showdown, and not only for a branded pool. The duel band is
        dark in BOTH app themes, so in light mode the OS would still be drawing
        a dark clock and battery over it.
      */}
      {barStyle !== 'auto' ? <StatusBar style={barStyle} animated /> : null}
      {/*
        ⚠ SHOWDOWN GETS A DIFFERENT HEADER, and the tab strip moves INSIDE it.
        Every other mode renders exactly what it did before — same header, same
        sibling strip — so this is additive rather than a rewrite of a surface
        four other modes depend on.

        The strip is the same `PoolTabBar` in both branches. It is passed as a
        child rather than duplicated, because two copies of the pill list is how
        the pager and the pills start disagreeing about tab order.
      */}
      {/*
        ⚠ NOT RENDERED HERE FOR SHOWDOWN OR A DESIGNED POOL. Their bands float
        OVER the pager and are drawn after it, further down — see the note by
        the header itself. A pool without a design keeps the ordinary
        arrangement: header, strip, then pager.
      */}
      {hasBand ? null : (
        <>
          <MemoPoolDetailHeader pool={pool} />
          {tabBar}
        </>
      )}
      <Animated.ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
      >
        {visibleTabs.map((key, i) => (
          <MemoTabPage
            key={key}
            index={i}
            width={width}
            pageOffset={pageOffset}
            scrollY={scrollY}
            collapseDistance={hasBand ? collapseDistance : 0}
            paddingTop={hasBand ? bandHeight : 0}
            paddingBottom={theme.spacing.xxxl}
            refreshControl={refreshControl}
          >
            {openedTabs.has(key) ? (
              renderTab(key)
            ) : key === tab ? (
              // Opened, still sliding in: a spinner rather than an empty page.
              <View style={{ paddingTop: theme.spacing.xxxl, alignItems: 'center' }}>
                <ActivityIndicator color={theme.colors.primary} />
              </View>
            ) : null}
          </MemoTabPage>
        ))}
      </Animated.ScrollView>

      {/*
        ⚠ AFTER THE PAGER, AND THAT IS THE WHOLE TRICK. The band is absolutely
        positioned and floats over the content, so sliding it up UNCOVERS what
        was already underneath — no height animates, nothing re-lays out, and it
        runs on the compositor.

        Rendering it before the pager would put the scrolling content on top of
        it. It reports its expanded height back so every page can pad by it.
      */}
      {isShowdownPool ? (
        <MemoShowdownDuelHeader
          poolName={pool.poolName}
          poolCode={pool.poolCode ?? null}
          bout={duel.current}
          sealed={duel.sealed}
          you={duelYou}
          onReveal={duelPhaseState.phase === 'revealable' ? openWalkout : null}
          phase={duelPhaseState.phase}
          /* ⚠ THE SAME ANSWER THE DUEL TAB GETS. The band's right-hand glow is
             the opponent's own colour, so this gates light as well as text. */
          opponentVisible={duelPhaseState.opponentVisible}
          standings={duelStandings}
          kickoffAt={duel.currentKickoff}
          liveScore={duel.liveScore}
          liveNow={duel.liveNow}
          scrollY={scrollY}
          onExpandedHeight={setBandHeight}
          onCollapseDistance={setCollapseDistance}
        >
          {tabBar}
        </MemoShowdownDuelHeader>
      ) : null}
      {/* A designed pool's band (option A, 2026-12-20): the same float-and-fold, so the same place. */}
      {!isShowdownPool && design ? (
        <MemoDesignedPoolHeader
          pool={pool}
          design={design}
          scrollY={scrollY}
          onExpandedHeight={setBandHeight}
          onCollapseDistance={setCollapseDistance}
        >
          {tabBar}
        </MemoDesignedPoolHeader>
      ) : null}

      <BanterFab
        unreadCount={banterUnread}
        onPress={() => banterSheetRef.current?.open()}
      />

      {/*
        ⚠⚠ AFTER THE BAND AND THE FAB, BECAUSE PAINT ORDER IS TREE ORDER. It sat
        directly ABOVE the Showdown band and the band drew straight over it — the
        sheet slid up underneath the matchup header and its backdrop stopped at
        the tab bar. The comment on it even said "after the pager, like the band
        below it", which was true and not the point: being after the PAGER is
        what stops the scrolling content covering it, and being after the BAND is
        what stops the band covering it. Two different siblings, two different
        requirements.

        ⚠ AND STILL BEFORE THE RECAP AND THE WALKOUT, deliberately. Those are
        full-screen ceremonies and they are supposed to take the screen over —
        including over this. The rule down this whole block is that the further
        down you are, the more you cover.
      */}
      <MemoDossierSheet
        poolId={pool.poolId}
        entryId={scoutingEntryId}
        onClose={closeScouting}
      />

      {/*
        ⚠ LAST IN THE TREE, so it covers the band, the pager AND the Banter FAB.
        A floating action button riding over a full-screen ceremony is the one
        thing that would break the takeover, and it is easy to miss because the
        FAB is rendered by a different part of this file.

        ⚠ GUARDED ON THE OPPONENT EXISTING. A bye has no one to walk out, and
        `duelPhase` has no opinion about that — it answers `revealable` for a bye
        week too, because the DRAW has opened either way. The ceremony is the
        wrong shape for "nobody was drawn against you", so the band's own bye
        copy handles it and the marker is never stamped.
      */}
      {/*
        ⚠ THE RESULT IS ALREADY ON THE SCREEN BEHIND THIS. The band, the Room
        and the leaderboard are all correct before it opens — see the sheet's
        own header. This animates news the member could already have read, which
        is what keeps it a flourish rather than a gate.
      */}
      <ShowdownRecapSheet recap={duelRecap} onSkip={dismissRecap} onReview={reviewRecap} />

      {walkoutOpen && duel.current?.them ? (
        <ShowdownWalkout
          matchweek={duel.current.matchweek}
          opponent={{
            name: duel.current.them.name,
            userId: duelStandings.get(duel.current.them.entryId)?.userId ?? null,
            avatarColour: duelStandings.get(duel.current.them.entryId)?.avatarColour ?? null,
            avatarBuild: duelStandings.get(duel.current.them.entryId)?.avatarBuild ?? null,
            /*
              ⚠ THE OPPONENT'S RECORD, FROM THE SAME `duelTable` THE DUELS
              LEADERBOARD RENDERS. Clue 1 has to agree with the board a member
              can open in two taps — a second derivation here is how the
              ceremony ends up announcing a record the standings contradict.

              ⚠ AND IT IS BUILT FROM SETTLED DUELS ONLY, so the seal costs it
              nothing: a week cannot settle without having locked, and a locked
              week is revealed.
            */
            record: {
              won: duel.duelTable.get(duel.current.them.entryId)?.won ?? 0,
              tied: duel.duelTable.get(duel.current.them.entryId)?.tied ?? 0,
              lost: duel.duelTable.get(duel.current.them.entryId)?.lost ?? 0,
            },
            duelPoints: duel.duelTable.get(duel.current.them.entryId)?.duelPoints ?? 0,
            rank: duelStandings.get(duel.current.them.entryId)?.rank ?? null,
          }}
          onClose={closeWalkout}
        />
      ) : null}

      {/* Banter chat — gorhom BottomSheetModal so it only mounts via
          Portal when present()'d. When closed, it's entirely absent
          from the tree — no touch interception on the parent screen
          (the original bug was a plain `BottomSheet` at index={-1}
          reserving a full-screen container on Android even though
          visually invisible). */}
      <BanterSheet
        ref={banterSheetRef}
        poolId={pool.poolId}
        poolName={pool.poolName}
        isAdmin={pool.isAdmin}
        leagueMode={pool.leagueMode}
      />
    </SafeAreaView>
  );
}
