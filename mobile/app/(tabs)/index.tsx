import { useFocusEffect } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Text } from '@/components/ui';
import {
  CountdownHero,
  CrewsSection,
  EmptyHome,
  HomeBanner,
  HomeHeader,
  InviteFriendsBanner,
  LiveMatchCard,
  NextKickoffCard,
  PoolCard,
  PredictionsAlertBanner,
  QuickStats,
  UpcomingMatchCard,
} from '@/components/home';
import {
  JoinPoolSheet,
  type JoinPoolSheetHandle,
  PoolCreateJoinSheet,
  type PoolCreateJoinSheetHandle,
} from '@/components/pools';
import { PushAskGate } from '@/components/notifications';
import { homeCrews } from '@/lib/crews';
import { useHomeData } from '@/lib/HomeDataProvider';
import { usePoolPins } from '@/lib/usePoolPins';
import { homeMatchesFrom } from '@/lib/homeMatches';
import { pickInviteTarget } from '@/lib/inviteCard';
import { isAskingForPicks } from '@/lib/needsPredictions';
import { useTournamentMatches } from '@/lib/TournamentMatchesProvider';
import { crewKeys, useMyCrews } from '@/lib/useCrews';
import { homeBannerKey, useHomeBanner } from '@/lib/useHomeBanner';
import type { PoolSummary } from '@/lib/useHomeData';
import { closeInviteCard, useClosedInviteCards } from '@/lib/useInviteCard';
import type { ResultsMatch } from '@/lib/useTournamentMatches';
import { useManualRefresh } from '@/lib/useManualRefresh';
import { useTheme } from '@/theme';

export default function HomeScreen() {
  const theme = useTheme();
  const { data, loading, error, refresh, refreshIfStale } = useHomeData();
  // ⚠ The Home cards read the MERGED match list — World Cup matches and league
  // fixtures — not `useHomeData`. Those two `matches` reads asked the wrong
  // table for a league pool and returned nothing, silently. See
  // `lib/homeMatches.ts` for the whole note.
  const {
    matches,
    refresh: refreshMatches,
    refreshIfStale: refreshMatchesIfStale,
  } = useTournamentMatches();
  const homeMatches = useMemo(() => homeMatchesFrom(matches), [matches]);
  // ⚠ BOTH FEEDS, AND THAT IS THE FIX. This screen renders two things that
  // come from two different hooks — pools and stats from `useHomeData`, the
  // match cards from the shared match feed — and until 2026-09-03 every
  // refresh on it, pull and focus alike, drove only the first.
  //
  // So Home held whatever the match list looked like when the app started.
  // On a phone opened before kick-off that is a fixture still marked
  // `scheduled`: "next kickoff" and "upcoming" for a game already being
  // played, and no Live Now card at all. The Results tab was right about the
  // same fixture at the same moment, for the single reason that it wires its
  // pull and its focus to THIS feed (`results.tsx`) — which is how the
  // asymmetry was found.
  //
  // Your Crews (2026-10-09) is a THIRD feed, the shared `['crews']` query that
  // My Crews reads, so it joins both refreshes below rather than repeat that.
  const queryClient = useQueryClient();
  const { data: crewCards, refetch: refetchCrews } = useMyCrews();
  const crews = useMemo(() => homeCrews(crewCards), [crewCards]);
  const { banner, refetch: refetchBanner, mark: markBanner } = useHomeBanner();
  const refreshAll = useCallback(
    () => Promise.all([refresh(), refreshMatches(), refetchCrews(), refetchBanner()]),
    [refresh, refreshMatches, refetchCrews, refetchBanner],
  );
  // Pull-to-refresh: spinner is bound to user gesture only. Background
  // refreshes (focus, realtime, stale) trigger via `refresh` directly and
  // don't surface the OS-level spinner.
  const { refreshing, onRefresh } = useManualRefresh(refreshAll);
  const initialFocus = useRef(true);
  // Create/Join action sheet opened from the "+" in HomeHeader. Picking
  // "Join with Code" closes this one and opens JoinPoolSheet below.
  const createJoinSheetRef = useRef<PoolCreateJoinSheetHandle | null>(null);
  const joinPoolSheetRef = useRef<JoinPoolSheetHandle | null>(null);
  // Use the staleness-checked refresh on tab focus so quick tab switches
  // don't re-fetch (no spinner flicker). Manual pull-to-refresh still uses
  // the unconditional `refresh`.
  const refreshIfStaleRef = useRef(refreshIfStale);
  refreshIfStaleRef.current = refreshIfStale;
  // The match feed keeps its own 30 s clock, so this is a second staleness
  // question and not a duplicate of the one above — coming back to Home after
  // a while has to be able to answer "has the football moved?" too.
  const refreshMatchesIfStaleRef = useRef(refreshMatchesIfStale);
  refreshMatchesIfStaleRef.current = refreshMatchesIfStale;

  useFocusEffect(
    useCallback(() => {
      if (initialFocus.current) {
        initialFocus.current = false;
        return;
      }
      refreshIfStaleRef.current();
      refreshMatchesIfStaleRef.current();
      // The query cache's own 30 s clock answers "stale?"; a remount never
      // refetches (lib/queryClient.ts), so tab focus has to ask.
      void queryClient.refetchQueries({ queryKey: crewKeys.mine, stale: true });
      void queryClient.refetchQueries({ queryKey: homeBannerKey, stale: true });
    }, [queryClient]),
  );

  const pools = data?.pools ?? [];
  const hasPools = pools.length > 0;
  // In pools, but none open (e.g. World Cup only) — the empty Home says their
  // pools finished rather than that they have none. `allPools` is every
  // membership regardless of status.
  const hasFinishedPools = !hasPools && (data?.allPools ?? []).length > 0;
  // ⚠ ASKED, not merely owed: a league pool whose matchweek before is still
  // being played owes next week's picks and is not chased for them yet — the
  // banner's half of migration 185. See lib/needsPredictions.ts.
  const poolsNeedingPredictions = pools.filter(isAskingForPicks);
  // The "needs more players" card: the first small, not-yet-started pool you
  // run whose card you haven't closed on this phone (lib/inviteCard.ts).
  const closedInviteCards = useClosedInviteCards();
  const inviteTarget = pickInviteTarget(pools, closedInviteCards, Date.now());
  // ⚠ Closing it empties the slot until you next come back to Home. Another
  // pool that qualifies gets the card then — not in the same instant, where it
  // would land under your thumb and read as the × not having worked.
  const [inviteClosedThisVisit, setInviteClosedThisVisit] = useState(false);
  useFocusEffect(useCallback(() => () => setInviteClosedThisVisit(false), []));
  const closeInvite = useCallback((poolId: string) => {
    setInviteClosedThisVisit(true);
    void closeInviteCard(poolId);
  }, []);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: theme.colors.snow }}
    >
      <HomeHeader
        fullName={data?.fullName ?? null}
        onMenuPress={() => createJoinSheetRef.current?.open()}
      />
      {/* Loading / error states sit below the header so the header
          doesn't pop in when data lands. */}
      {loading && !data ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      ) : error && !data ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: theme.spacing.xl,
            gap: theme.spacing.lg,
          }}
        >
          <Text variant="sectionHeader" align="center">
            Couldn&apos;t load home
          </Text>
          <Text variant="body" color="slate" align="center">
            {error}
          </Text>
          <Button title="Try Again" onPress={refresh} />
        </View>
      ) : (
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing.md,
          // Tab bar isn't position:'absolute' (see (tabs)/_layout.tsx
          // tabBarStyle), so content already sits above it — no need
          // for useBottomTabBarHeight() padding (which would return 0
          // until the custom tab bar's onLayout fires and then jump).
          paddingBottom: theme.spacing.xl,
          gap: theme.spacing.xl,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />
        }
      >
        {banner ? <HomeBanner key={banner.id} banner={banner} onMark={markBanner} /> : null}

        {hasPools ? (
          <QuickStats
            bestStreak={data?.bestStreak ?? 0}
            bestRank={data?.bestRank ?? null}
            totalPoints={data?.totalPoints ?? 0}
          />
        ) : null}

        <HomeTournamentSection
          liveMatches={homeMatches.live}
          nextMatch={homeMatches.next}
          matchesToday={homeMatches.matchesToday}
          daysUntilKickoff={data?.daysUntilKickoff ?? 0}
        />

        {poolsNeedingPredictions.length > 0 ? (
          <PredictionsAlertBanner
            count={poolsNeedingPredictions.length}
            onPress={() =>
              router.navigate({
                pathname: '/(tabs)/pools',
                params: { filter: 'pending' },
              })
            }
          />
        ) : null}

        {hasPools ? (
          <YourPoolsSection pools={pools} />
        ) : (
          <View style={{ minHeight: 500 }}>
            <EmptyHome
              hasFinishedPools={hasFinishedPools}
              // Same two paths as the header's "+" menu (PoolCreateJoinSheet).
              onCreatePress={() => router.navigate('/create-pool')}
              onJoinPress={() => joinPoolSheetRef.current?.open()}
            />
          </View>
        )}

        {inviteTarget && !inviteClosedThisVisit ? (
          <InviteFriendsBanner pool={inviteTarget} onClose={() => closeInvite(inviteTarget.poolId)} />
        ) : null}

        {/* Renders nothing without a crew: saving one is an Activity card. */}
        <CrewsSection crews={crews} viewerId={data?.appUserId ?? null} />

        {homeMatches.upcoming.length > 0 ? (
          <View style={{ gap: theme.spacing.md }}>
            <Text variant="sectionHeader">Upcoming Matches</Text>
            <View style={{ gap: theme.spacing.sm }}>
              {homeMatches.upcoming.map((m) => (
                <UpcomingMatchCard
                  key={m.matchId}
                  match={m}
                  onPress={() => router.push(`/match/${m.matchId}`)}
                />
              ))}
            </View>
          </View>
        ) : null}

      </ScrollView>
      )}

      {/* Create/Join action sheet — opened by tapping the "+" in HomeHeader.
          Picking "Join with Code" closes this and opens JoinPoolSheet
          (with a small timeout so the gorhom close + open animations
          sequence cleanly instead of fighting each other). */}
      <PoolCreateJoinSheet
        ref={createJoinSheetRef}
        onJoinPress={() => {
          setTimeout(() => joinPoolSheetRef.current?.open(), 250);
        }}
      />
      <JoinPoolSheet ref={joinPoolSheetRef} />

      {/* The notifications popup — once per phone, for a member whose
          notifications are off (lib/pushAsk.ts). It replaced a dialog that
          only covered people never asked and still described the World Cup. */}
      <PushAskGate />
    </SafeAreaView>
  );
}

function HomeTournamentSection({
  liveMatches,
  nextMatch,
  matchesToday,
  daysUntilKickoff,
}: {
  liveMatches: ResultsMatch[];
  nextMatch: ResultsMatch | null;
  matchesToday: number;
  daysUntilKickoff: number;
}) {
  const theme = useTheme();

  if (liveMatches.length > 0) {
    return (
      <View style={{ gap: theme.spacing.md }}>
        <Text variant="sectionHeader">Live Now</Text>
        <View style={{ gap: theme.spacing.md }}>
          {liveMatches.map((m) => (
            <LiveMatchCard
              key={m.matchId}
              match={m}
              onPress={() => router.push(`/match/${m.matchId}`)}
            />
          ))}
        </View>
      </View>
    );
  }

  // ⚠ THE COUNTDOWN ONLY WINS IF THERE IS NOTHING SOONER, and that clause is
  // new. `CountdownHero` hard-codes the date `2026-06-11` and the words "FIFA
  // World Cup"; the branch is inert today only because that date has passed and
  // `daysUntilKickoff` floors at 0. Without the extra test, any future
  // competition given a kickoff constant would put a World-Cup-branded
  // countdown in front of a member with a Premier League game on tonight.
  //
  // The hero is a World Cup hero. It should say so by yielding to a real
  // fixture, not by relying on arithmetic to stay at zero.
  if (daysUntilKickoff > 0 && !nextMatch) {
    return <CountdownHero daysUntilKickoff={daysUntilKickoff} />;
  }

  if (nextMatch) {
    return (
      <NextKickoffCard
        match={nextMatch}
        matchesToday={matchesToday}
        onPress={() => router.push(`/match/${nextMatch.matchId}`)}
      />
    );
  }

  return null;
}

function YourPoolsSection({ pools }: { pools: PoolSummary[] }) {
  const theme = useTheme();
  // Pins (pool order step 5): hold a card for "Pin to top"; the card moves at once.
  const { viewOf, pinPool } = usePoolPins();
  // A pinned card goes to the front: bring the row back to it, as the phone website's row does.
  const listRef = useRef<FlatList<PoolSummary>>(null);
  return (
    <View style={{ gap: theme.spacing.md }}>
      <View
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Text variant="sectionHeader">Your Pools</Text>
        <Text variant="caption" color="slate">
          {pools.length}
        </Text>
      </View>

      <FlatList
        ref={listRef}
        data={pools}
        keyExtractor={(item) => item.poolId}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -theme.spacing.xl }}
        contentContainerStyle={{
          gap: theme.spacing.md,
          paddingLeft: theme.spacing.xl,
          paddingRight: theme.spacing.xl,
          // Extra vertical padding so the cards' drop shadows + elevation
          // halo render fully instead of being clipped at the FlatList's
          // tight content-height boundary (which sized exactly to the
          // 180px card height before, cutting off the bottom shadow band).
          paddingTop: theme.spacing.xxs,
          paddingBottom: theme.spacing.sm,
        }}
        renderItem={({ item }) => (
          <PoolCard
            pool={item}
            onPress={() => router.navigate(`/pool/${item.poolId}`)}
            pin={{
              ...viewOf(item),
              onPinChange: (on) => {
                void pinPool(item, on);
                if (on) listRef.current?.scrollToOffset({ offset: 0, animated: true });
              },
            }}
          />
        )}
      />
    </View>
  );
}
