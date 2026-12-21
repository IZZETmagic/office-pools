import { router } from 'expo-router';
import { Share, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, Pressable } from '@/components/ui';
import { getModeChip, getModeLongName } from '@/lib/design/poolMode';
import type { PoolDetailInfo } from '@/lib/usePoolDetail';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

// ⚠ The mode's name and colour come from lib/design/poolMode, the module the
// pool card's pill uses. This file used to hold its own three-entry tables
// (the World Cup's bracket modes only), so every league pool's header read
// "Pool" in the primary blue — whichever of the four games it was.

// ⚠ A POOL WITHOUT A DESIGN ONLY. A designed pool's header is `DesignedPoolHeader` (option A,
// 2026-12-20), which folds as you scroll; Showdown's is `ShowdownDuelHeader`.

type PoolDetailHeaderProps = {
  pool: PoolDetailInfo;
};

export function PoolDetailHeader({ pool }: PoolDetailHeaderProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const modeLabel = getModeLongName(pool.predictionMode, pool.leagueMode);
  const modeChip = getModeChip(pool.predictionMode, pool.leagueMode, theme.mode === 'dark');

  async function handleShare() {
    const url = `https://sportpool.io/join/${pool.poolCode}`;
    await Share.share({
      message: `Join "${pool.poolName}" on SportPool!\n\n${url}`,
      url,
    });
  }

  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.xl,
        paddingTop: insets.top + theme.spacing.md,
        paddingBottom: theme.spacing.md,
        gap: theme.spacing.sm,
        backgroundColor: theme.colors.snow,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.spacing.sm,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            borderRadius: theme.radii.pill,
            backgroundColor: withOpacity(theme.colors.ink, 0.06),
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Icon name="chevron.left" color="ink" size={16} weight="semibold" />
        </Pressable>
        {pool.status === 'open' && (!pool.isPrivate || pool.isAdmin) ? (
          <Pressable
            onPress={handleShare}
            hitSlop={12}
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: theme.radii.pill,
              backgroundColor: withOpacity(theme.colors.ink, 0.06),
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Icon name="square.and.arrow.up" color="ink" size={16} weight="semibold" />
          </Pressable>
        ) : null}
      </View>

      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="pageTitle" numberOfLines={2}>
          {pool.poolName}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.sm,
            flexWrap: 'wrap',
          }}
        >
          {pool.isAdmin ? (
            <View
              style={{
                paddingHorizontal: theme.spacing.sm,
                paddingVertical: 3,
                borderRadius: theme.radii.pill,
                backgroundColor: withOpacity(theme.colors.ink, 0.06),
              }}
            >
              <RNText
                style={{
                  fontFamily: fontFamilies.semibold,
                  fontSize: 10,
                  color: theme.colors.slate,
                  letterSpacing: 0.4,
                }}
              >
                ADMIN
              </RNText>
            </View>
          ) : null}
          <View
            style={{
              paddingHorizontal: theme.spacing.sm,
              paddingVertical: 3,
              borderRadius: theme.radii.pill,
              backgroundColor: withOpacity(modeChip.base, modeChip.tint),
            }}
          >
            <RNText
              style={{
                fontFamily: fontFamilies.semibold,
                fontSize: 11,
                color: modeChip.ink,
              }}
            >
              {modeLabel}
            </RNText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="person.2.fill" color="slate" size={11} />
            <Text variant="detail" color="slate">
              {pool.memberCount} {pool.memberCount === 1 ? 'member' : 'members'}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
