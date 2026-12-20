// The way into Customize Design in the app: a card in the pool's Settings tab, second under Share &
// Invite — the website's components/pools/customize/CustomizeDesignCard.tsx. The whole card is the
// button. It shows the pool's own mark when it has a design, and says what's on.

import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BrandMark } from '@/components/pools/FullColour';
import { Icon, Pressable, Text } from '@/components/ui';
import { LANDING_PAGES_OPEN, cardDesign } from '@/lib/poolDesign';
import { leagueColorFor } from '@/lib/design/competition';
import type { PoolDetailInfo } from '@/lib/usePoolDetail';
import { tints, useTheme, withOpacity } from '@/theme';

export function CustomizeDesignCard({ pool }: { pool: PoolDetailInfo }) {
  const theme = useTheme();
  const design = cardDesign(pool, leagueColorFor(pool.externalLeagueId));
  const landingOn = !!pool.brandSlug && pool.brandLandingOn;
  // Until landing pages open to pool admins (build plan steps 7–9), the card doesn't offer one.
  const about = LANDING_PAGES_OPEN
    ? 'Your logo or picture, your colours, the pool card and a landing page to invite people.'
    : 'Your logo or picture, your colours and the pool card.';

  return (
    <Pressable
      onPress={() => router.push(`/pool/${pool.poolId}/customize`)}
      accessibilityRole="button"
      accessibilityLabel={`Customize Design: ${about}`}
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.lg,
        overflow: 'hidden',
        ...theme.shadows.card,
      }}
    >
      {design ? (
        <LinearGradient
          colors={[withOpacity(design.color, tints.medium), 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: theme.spacing.lg }}>
        {design ? (
          <BrandMark design={design} size={40} pad={4} fallback={pool.poolName} league={pool.externalLeagueId} />
        ) : (
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              backgroundColor: withOpacity(theme.colors.primary, tints.soft),
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="sparkles" size={20} color="primary" weight="semibold" />
          </View>
        )}
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="sectionHeader">Customize Design</Text>
          <Text color="slate">{about}</Text>
          {design || landingOn ? (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              {design ? <Chip label="ON" tone="green" /> : null}
              {landingOn ? <Chip label="LANDING PAGE ON" tone="primary" /> : null}
            </View>
          ) : null}
        </View>
        <Icon name="chevron.right" size={18} color="slate" weight="semibold" />
      </View>
    </Pressable>
  );
}

function Chip({ label, tone }: { label: string; tone: 'green' | 'primary' }) {
  const theme = useTheme();
  const ink = tone === 'green' ? theme.colors.greenText : theme.colors.primaryText;
  const base = tone === 'green' ? theme.colors.green : theme.colors.primary;
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: withOpacity(base, tints.soft) }}>
      <Text variant="detail" style={{ color: ink, fontWeight: '700', letterSpacing: 0.5 }}>
        {label}
      </Text>
    </View>
  );
}
