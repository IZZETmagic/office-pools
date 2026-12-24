// Dev harness: the app's three pool cards — the Home card, the Pools-tab card and the Discover card
// — plain and in Customize Design's "A · Full colour", from sample pools. Open it in a dev build
// with the link `officepools://pool-cards-harness`. Nothing here reads or writes the database.
//
// ⚠⚠ `__DEV__` IS LOAD-BEARING: a production bundle renders nothing here (Metro strips the branch
// only because the check is a literal `__DEV__`). Sample pools and people only.

import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PoolCard } from '@/components/home/PoolCard';
import { DiscoverPoolCard } from '@/components/pools/DiscoverPoolCard';
import { PoolListItem } from '@/components/pools/PoolListItem';
import { Text } from '@/components/ui';
import type { HomeLeagueFacts } from '@/lib/api';
import type { SeasonClock, TableFacts } from '@/lib/discoverCard';
import type { DiscoverPool } from '@/lib/useDiscoverPools';
import type { PoolSummary } from '@/lib/useHomeData';
import { useTheme } from '@/theme';

const RTG_LOGO =
  'https://ujthamlehjyubbzxbnes.supabase.co/storage/v1/object/public/pool-logos/the-road-to-glory-logo.png';

const MEMBERS = [
  { userId: 'u1', initials: 'TW', avatarBuild: null, avatarColour: null },
  { userId: 'u2', initials: 'DA', avatarBuild: null, avatarColour: null },
  { userId: 'u3', initials: 'IC', avatarBuild: null, avatarColour: null },
];

const base = (o: Partial<PoolSummary> & Pick<PoolSummary, 'poolId' | 'poolName'>): PoolSummary => ({
  poolCode: 'SAMPLE01',
  predictionMode: 'full_tournament',
  leagueMode: null,
  brandName: null,
  brandEmoji: null,
  brandColor: null,
  brandAccent: null,
  brandLogoUrl: null,
  status: 'open',
  predictionDeadline: null,
  tournamentId: 't1',
  externalLeagueId: 39,
  memberCount: 12,
  members: MEMBERS,
  currentRank: 2,
  totalPoints: 7600,
  level: { number: 6, name: 'Analyst' },
  totalEntries: 12,
  hasScoringStarted: true,
  hasSubmittedPredictions: true,
  needsPredictions: false,
  picksDue: false,
  predictionsCompleted: 10,
  predictionsTotal: 10,
  isSingleDecision: false,
  league: null,
  role: 'member',
  joinedAt: '2026-08-01T00:00:00Z',
  isPrivate: true,
  formResults: ['exact', 'winner', 'miss', 'winner_gd', 'winner'],
  accuracyStats: null,
  unreadBanterCount: 0,
  pinnedAt: null,
  ...o,
});

const SHOWDOWN = {
  leagueMode: 'showdown',
  openMatchweek: 17,
  matchweekCount: 38,
  showdown: { duelPoints: 2000, won: 4, tied: 1, lost: 3, recentDuels: ['won', 'lost', 'tied', 'bye', 'won'] },
  lms: null,
} as unknown as HomeLeagueFacts;

const CARDS: PoolSummary[] = [
  base({
    poolId: 'p-rtg',
    poolName: 'The Road To Glory',
    brandName: 'Road To Glory',
    brandColor: '#0F2A44',
    brandAccent: '#E3A12B',
    brandLogoUrl: RTG_LOGO,
    status: 'completed',
    externalLeagueId: 1,
    role: 'admin',
    memberCount: 35,
    currentRank: 7,
    totalEntries: 42,
    totalPoints: 8150,
    level: { number: 9, name: 'Oracle' },
    formResults: ['miss', 'miss', 'miss', 'winner', 'miss'],
  }),
  base({
    poolId: 'p-red',
    poolName: 'Friday Night Showdown at the Red Lion',
    predictionMode: 'league_pickem',
    leagueMode: 'showdown',
    league: SHOWDOWN,
    brandName: 'The Red Lion',
    brandColor: '#7A1020',
    brandEmoji: '🦁',
    currentRank: 4,
    totalPoints: 5250,
    hasSubmittedPredictions: false,
    needsPredictions: true,
    predictionsCompleted: 3,
    unreadBanterCount: 3,
  }),
  base({
    poolId: 'p-green',
    poolName: 'Greenfield Office Pool',
    brandName: 'Greenfield Office',
    brandColor: '#0B5D3B',
    brandAccent: '#34D972',
    hasScoringStarted: false,
    currentRank: null,
    predictionsCompleted: 6,
    hasSubmittedPredictions: false,
    needsPredictions: true,
  }),
  // Not every part set (Ryan, 2026-12-20): an emoji and colours, no banner name — Test La Liga's case.
  base({ poolId: 'p-noname', poolName: 'Test La Liga', externalLeagueId: 140, brandEmoji: '🍺', brandColor: '#C2410C', brandAccent: '#7FA4FF' }),
  // A banner name only: SportPool's navy, white marks, the letter.
  base({ poolId: 'p-nameonly', poolName: 'Friday Five-a-Side', brandName: 'Five-a-Side Club' }),
  // Light designs (option A, 2026-12-22): dark words, a lighter strip, the light theme's dots.
  base({ poolId: 'p-yellow', poolName: 'Football Daddies (Prem)', brandName: 'Football Daddies', brandEmoji: '⚽', brandColor: '#FFD100', brandAccent: '#0F2A44', memberCount: 3, totalEntries: 3 }),
  base({
    poolId: 'p-sky',
    poolName: 'Prem 2026/27 Showdown',
    predictionMode: 'league_pickem',
    leagueMode: 'showdown',
    league: SHOWDOWN,
    brandName: 'Prem Showdown',
    brandEmoji: '🥊',
    brandColor: '#8FC9F0',
    brandAccent: '#13294B',
    hasSubmittedPredictions: false,
    predictionsCompleted: 0,
  }),
  // White + Claret, the logo: its tile gets a hairline on the white card.
  base({ poolId: 'p-white', poolName: 'The Office Pick’em', brandName: 'The Office', brandLogoUrl: RTG_LOGO, brandColor: '#FFFFFF', brandAccent: '#7A1020' }),
  // Orange with a white second colour: white doesn't read, so the words fall back to ink; the league logo in ink.
  base({ poolId: 'p-orange', poolName: 'Sunday League', brandColor: '#F97316', brandAccent: '#FFFFFF', needsPredictions: true, hasSubmittedPredictions: false, predictionsCompleted: 4 }),
  base({ poolId: 'p-plain', poolName: 'Prem 2026/27 Pick’em', role: 'admin' }),
];

const fromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const DISCOVER_CLOCK: SeasonClock = {
  openMatchweek: 17,
  openLockAt: fromNow(41),
  openFixtureCount: 10,
  openLockLeadMinutes: 60,
  total: 38,
  lockAt: { 17: fromNow(41), 18: fromNow(120) },
};
const DISCOVER_LMS = { leagueMode: 'last_man_standing', seasonClock: DISCOVER_CLOCK };
const DISCOVER_TABLE: TableFacts = {
  clubs: 20, bandsOnly: false, exact: 100, step: 20, champion: 500, top: 100, topSet: 250,
  europa: 50, conference: null, relegation: 100, topN: 4, relegationN: 3,
};

const discover = (o: Partial<DiscoverPool> & Pick<DiscoverPool, 'poolId' | 'poolName'>): DiscoverPool => ({
  poolCode: 'SAMPLE02',
  description: 'Fridays at the Red Lion. One duel a week, bragging rights all season.',
  predictionMode: 'league_pickem',
  leagueMode: 'showdown',
  leagueDepth: null,
  leagueStartMatchweek: null,
  leagueTableLockAt: null,
  externalLeagueId: 39,
  createdAt: '2026-08-01T00:00:00Z',
  brandName: null,
  brandEmoji: null,
  brandColor: null,
  brandAccent: null,
  brandLogoUrl: null,
  status: 'open',
  predictionDeadline: null,
  memberCount: 18,
  adminName: 'redlion',
  seasonClock: null,
  gameFacts: null,
  ...o,
});

const DISCOVER: DiscoverPool[] = [
  discover({ poolId: 'd-red', poolName: 'Friday Night Showdown', brandName: 'The Red Lion', brandColor: '#7A1020', brandEmoji: '🦁' }),
  discover({
    poolId: 'd-rtg',
    poolName: 'The Road To Glory',
    brandName: 'Road To Glory',
    brandColor: '#0F2A44',
    brandAccent: '#E3A12B',
    brandLogoUrl: RTG_LOGO,
    description: null,
  }),
  discover({ poolId: 'd-plain', poolName: 'Prem Showdown League', description: null }),
  // Every game's own numbers (2026-12-24), plain and in a design with the league's logo in the strip.
  // Countdowns are worked out from now, so these are dated from now too.
  discover({ poolId: 'g-pickem', poolName: 'The Friday Five', leagueMode: 'pickem', seasonClock: DISCOVER_CLOCK }),
  discover({ poolId: 'g-showdown', poolName: 'Oak Street Showdown', seasonClock: DISCOVER_CLOCK, gameFacts: { firstDuel: 18 } }),
  discover({ poolId: 'g-lms', poolName: 'Survivors', ...DISCOVER_LMS, gameFacts: { round: { number: 3, startsAt: 14, lockAt: fromNow(-400), entries: 12, standing: 7 } } }),
  discover({ poolId: 'g-lms-open', poolName: 'Last One In', ...DISCOVER_LMS, externalLeagueId: 140, gameFacts: { round: { number: 4, startsAt: 17, lockAt: fromNow(41), entries: 12, standing: 12 } } }),
  discover({ poolId: 'g-table', poolName: 'Final Table', leagueMode: 'table', leagueTableLockAt: fromNow(150), gameFacts: { table: DISCOVER_TABLE } }),
  discover({ poolId: 'g-table-closed', poolName: 'Table Talk', leagueMode: 'table', externalLeagueId: 135, leagueTableLockAt: fromNow(-900), gameFacts: { table: DISCOVER_TABLE } }),
  discover({ poolId: 'g-cup', poolName: 'Office World Cup', predictionMode: 'progressive', leagueMode: null, externalLeagueId: 1, gameFacts: { stage: { key: 'round_16', lockAt: fromNow(54) } } }),
  discover({ poolId: 'g-bracket', poolName: 'Bracket Busters', predictionMode: 'bracket_picker', leagueMode: null, externalLeagueId: 1, predictionDeadline: fromNow(150) }),
  discover({ poolId: 'gd-lms', poolName: 'Survivors', ...DISCOVER_LMS, externalLeagueId: 135, brandName: 'Calcio Club', brandEmoji: '🔥', brandColor: '#111827', brandAccent: '#F2A93B', gameFacts: { round: { number: 3, startsAt: 14, lockAt: fromNow(-400), entries: 192, standing: 104 } } }),
  discover({ poolId: 'gd-table', poolName: 'Final Table', leagueMode: 'table', externalLeagueId: 78, brandName: 'Die Runde', brandEmoji: '📋', brandColor: '#FFD100', brandAccent: '#111827', leagueTableLockAt: fromNow(150), gameFacts: { table: DISCOVER_TABLE } }),
  discover({ poolId: 'gd-cup', poolName: 'Office World Cup', predictionMode: 'progressive', leagueMode: null, externalLeagueId: 1, brandName: 'Road To Glory', brandColor: '#7A1F2B', brandAccent: '#C9A227', brandLogoUrl: RTG_LOGO, gameFacts: { stage: { key: 'round_16', lockAt: fromNow(54) } } }),
  discover({ poolId: 'gd-liga', poolName: 'Oak Street Showdown', externalLeagueId: 140, brandName: 'Oak Street', brandEmoji: '🌳', brandColor: '#F4E7B8', brandAccent: '#2E7D4F', seasonClock: DISCOVER_CLOCK, gameFacts: { firstDuel: 18 } }),
];

// Pool order step 5: the same cards pinned, and a plain one with a long name — the pin sits in the
// corner and drops below a name that needs the width.
const PINNED: PoolSummary[] = [
  ...CARDS.filter((c) => c.status !== 'completed'),
  base({ poolId: 'p-long', poolName: 'Football Daddies Standing Office Sweepstake', unreadBanterCount: 2 }),
  base({ poolId: 'p-short', poolName: 'Ligue My Crack' }),
];
const HARNESS_PIN = { pinned: true, canPin: true, onPinChange: () => {} };

export default function PoolCardsHarness() {
  const theme = useTheme();
  if (!__DEV__) return null;
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.colors.snow }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
        <Text variant="caption" color="slate">Home</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {CARDS.map((p) => <PoolCard key={p.poolId} pool={p} />)}
        </ScrollView>
        <Text variant="caption" color="slate">Pools</Text>
        <View style={{ gap: 12 }}>
          {CARDS.map((p) => <PoolListItem key={p.poolId} pool={p} />)}
        </View>
        <Text variant="caption" color="slate">Pinned</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {PINNED.map((p) => <PoolCard key={p.poolId} pool={p} pin={HARNESS_PIN} />)}
        </ScrollView>
        <View style={{ gap: 12 }}>
          {PINNED.map((p) => <PoolListItem key={p.poolId} pool={p} pin={HARNESS_PIN} />)}
        </View>
        <Text variant="caption" color="slate">Discover</Text>
        <View style={{ gap: 12 }}>
          {DISCOVER.map((p) => <DiscoverPoolCard key={p.poolId} pool={p} />)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
