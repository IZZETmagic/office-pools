// The way into Customize Design in the app: a card in the pool's Settings tab, second under Share &
// Invite — the website's components/pools/customize/CustomizeDesignCard.tsx. The whole card is the
// button, and it says what's on.
//
// A designed pool's card wears the design at full strength, as the pool's own card and header do
// (option A, Ryan 2026-12-25: the old faint tint "seems a little washed with colour"). A pool with
// no design keeps the plain card.

import { router } from 'expo-router';
import { View } from 'react-native';

import { BrandMark, DesignBackground, DesignChip } from '@/components/pools/FullColour';
import { Icon, Pressable, Text } from '@/components/ui';
import { DESIGN_EDGE, LANDING_PAGES_OPEN, cardDesign, designNeedsEdge } from '@/lib/poolDesign';
import { leagueColorFor } from '@/lib/design/competition';
import type { PoolDetailInfo } from '@/lib/usePoolDetail';
import { tints, useTheme, withOpacity } from '@/theme';

export function CustomizeDesignCard({ pool }: { pool: PoolDetailInfo }) {
  const theme = useTheme();
  const design = cardDesign(pool, leagueColorFor(pool.externalLeagueId));
  const look = design?.look;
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
        // A light card this close to the page gets a hairline, as its pool card does.
        ...(look && designNeedsEdge(look, theme.colors.snow) ? { borderWidth: 1, borderColor: DESIGN_EDGE } : null),
      }}
    >
      {design ? <DesignBackground design={design} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: theme.spacing.lg }}>
        {design ? (
          <BrandMark design={design} size={52} pad={5} fallback={pool.poolName} league={pool.externalLeagueId} />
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
          <Text variant="sectionHeader" style={look ? { color: look.text } : undefined}>
            Customize Design
          </Text>
          <Text color="slate" style={look ? { color: look.quiet } : undefined}>
            {about}
          </Text>
          {design || landingOn ? (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              {design ? <DesignChip label="ON" design={design} /> : null}
              {landingOn ? (
                design ? <DesignChip label="LANDING PAGE ON" design={design} /> : <LandingChip />
              ) : null}
            </View>
          ) : null}
        </View>
        <Icon name="chevron.right" size={18} color="slate" tint={look?.text} weight="semibold" />
      </View>
    </Pressable>
  );
}

/** On the plain card: a landing page can be on before the pool has a design. */
function LandingChip() {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: withOpacity(theme.colors.primary, tints.soft) }}>
      <Text variant="detail" style={{ color: theme.colors.primaryText, fontWeight: '700', letterSpacing: 0.5 }}>
        LANDING PAGE ON
      </Text>
    </View>
  );
}
