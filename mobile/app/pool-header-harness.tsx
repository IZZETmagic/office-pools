// Dev harness: a designed pool's header inside the pool — the real DesignedPoolHeader with the real
// tab strip in its colour, and the clock and battery set by the same rule as the pool screen — for
// sample designs, dark and light (light designs, step 3). Open it in a dev build with the link
// `officepools-dev://pool-header-harness`. Nothing here reads or writes the database.
//
// ⚠⚠ `__DEV__` IS LOAD-BEARING: a production bundle renders nothing here (Metro strips the branch
// only because the check is a literal `__DEV__`). Sample pools only.

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DesignedPoolHeader } from '@/components/pool-detail/DesignedPoolHeader';
import { PoolTabBar } from '@/components/pool-detail/PoolTabBar';
import { Pressable, Text } from '@/components/ui';
import { cardDesign, poolStatusBarStyle, selectedTabColours } from '@/lib/poolDesign';
import type { PoolTabKey } from '@/lib/poolTabs';
import type { PoolDetailInfo } from '@/lib/usePoolDetail';
import { useTheme } from '@/theme';

const RTG_LOGO =
  'https://ujthamlehjyubbzxbnes.supabase.co/storage/v1/object/public/pool-logos/the-road-to-glory-logo.png';

type Sample = { key: string; label: string; name: string; color: string; accent: string | null; emoji: string | null; logo: string | null };

/** Today's two looks first (they must not move), then the mocked light pairs. */
const SAMPLES: Sample[] = [
  { key: 'rtg', label: 'Navy + Gold', name: 'The Road To Glory', color: '#0F2A44', accent: '#E3A12B', emoji: null, logo: RTG_LOGO },
  { key: 'red', label: 'Red', name: 'Football Daddies', color: '#B91C1C', accent: null, emoji: '⚽', logo: null },
  { key: 'yellow', label: 'Yellow + Navy', name: 'Sunshine League', color: '#FFD100', accent: '#0F2A44', emoji: '🌞', logo: null },
  { key: 'sky', label: 'Sky + Navy', name: 'Sky Blues Office', color: '#8FC9F0', accent: '#13294B', emoji: '☁️', logo: null },
  { key: 'white', label: 'White + Claret', name: 'Claret & Blue', color: '#FFFFFF', accent: '#7A1020', emoji: null, logo: RTG_LOGO },
  { key: 'orange', label: 'Orange + White', name: 'Orange Crush', color: '#F97316', accent: '#FFFFFF', emoji: '🍊', logo: null },
  { key: 'lime', label: 'Lime, no accent', name: 'Lime Street', color: '#A3E635', accent: null, emoji: '🍋', logo: null },
];

function samplePool(s: Sample): PoolDetailInfo {
  return {
    poolId: `harness-${s.key}`,
    poolName: s.name,
    poolCode: 'SAMPLE01',
    predictionMode: 'full_tournament',
    leagueMode: 'pickem',
    isLeague: true,
    externalLeagueId: 39,
    brandName: 'Office League',
    brandEmoji: s.emoji,
    brandColor: s.color,
    brandAccent: s.accent,
    brandLogoUrl: s.logo,
    status: 'open',
    isPrivate: false,
    isAdmin: true,
    memberCount: 12,
  } as PoolDetailInfo;
}

export default function PoolHeaderHarness() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [key, setKey] = useState(SAMPLES[2].key);
  const [tab, setTab] = useState<PoolTabKey>('leaderboard');
  const [bandH, setBandH] = useState(0);
  const scrollY = useSharedValue(0);
  const sample = SAMPLES.find((s) => s.key === key) ?? SAMPLES[0];
  const pool = useMemo(() => samplePool(sample), [sample]);
  const design = useMemo(() => cardDesign(pool), [pool]);
  if (!__DEV__ || !design) return null;
  const selected = selectedTabColours(design.color, design.accent);
  const barStyle = poolStatusBarStyle(false, design.look);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.snow }}>
      <Stack.Screen options={{ headerShown: false }} />
      {barStyle !== 'auto' ? <StatusBar style={barStyle} animated /> : null}
      <ScrollView
        contentContainerStyle={{ paddingTop: bandH + 16, paddingHorizontal: 16, paddingBottom: insets.bottom + 48, gap: 10 }}
      >
        <Text variant="caption" color="slate">Design</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SAMPLES.map((s) => (
            <Pressable
              key={s.key}
              onPress={() => setKey(s.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: s.key === key }}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: theme.radii.pill,
                backgroundColor: s.key === key ? theme.colors.primaryFill : theme.colors.mist,
              }}
            >
              <Text variant="detail" style={{ color: s.key === key ? '#FFFFFF' : theme.colors.ink, fontWeight: '700' }}>
                {s.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text variant="detail" color="slate">
          {`Words ${design.look.words} (${design.look.wordsFrom}) · tab ${selected.fill} / ${selected.ink} · clock ${barStyle}`}
        </Text>
      </ScrollView>
      <DesignedPoolHeader key={key} pool={pool} design={design} scrollY={scrollY} onExpandedHeight={setBandH}>
        <PoolTabBar
          active={tab}
          onChange={setTab}
          isAdmin
          isProgressive={false}
          feesEnabled={false}
          isLeague
          accentColor={design.color}
          selectedFill={selected}
          poolId={pool.poolId}
          leagueMode="pickem"
          onColourBand
          colourBandInk={design.look.quiet}
        />
      </DesignedPoolHeader>
    </View>
  );
}
