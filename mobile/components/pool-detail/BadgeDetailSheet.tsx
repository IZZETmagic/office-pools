import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Image,
  type ImageSourcePropType,
  Modal,
  ScrollView,
  StyleSheet,
  Text as RNText,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, SHEET_RADIUS, Pressable } from '@/components/ui';
import type { BadgeInfo } from '@/lib/api';
import { METAL_COLOR, type TrophyMetal } from '@/lib/leagueTrophies';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

/** One line of the list: a pool it was earned in, or a week. */
export type BadgeSheetPlace = {
  key: string;
  /** Before the title: a pool's league. */
  lead?: ReactNode;
  title: string;
  detail?: string;
  /** On the right: the date, how many times, or the match. */
  aside: string;
  /** Runs once the sheet has closed. */
  onPress?: () => void;
};

/**
 * The Trophy Room's extra: how many times the badge was earned and where. With it the sheet shows
 * the count instead of the tier and the XP bonus (XP is per pool, so a lifetime shelf has no one
 * figure), and lists the pools.
 *
 * A league trophy brings its own picture and metal too, and shows that picture faded, not a lock, while
 * it is still to be won.
 */
export type BadgeSheetTrophy = {
  /** Zero is not won yet. */
  count: number;
  places: BadgeSheetPlace[];
  placesTitle?: string;
  league?: { art: ImageSourcePropType; metal: TrophyMetal };
};

export type BadgeDetailSheetHandle = {
  open: (badge: BadgeInfo, earned: boolean, trophy?: BadgeSheetTrophy) => void;
  close: () => void;
};

// Badge icon mapping is shared with FormTab via ./badge-icons so the chip
// in the form tab and this detail sheet always render the same glyph for
// a given badge ID. Previously these two files maintained independent
// maps and drifted — unlocked badges like lightning_rod / stadium_regular
// rendered as a generic star here because the entries were missing.
import { badgeIcon } from './badge-icons';
import { travel } from '@/lib/reduceMotion';

function rarityColorFor(theme: ReturnType<typeof useTheme>, rarity: string): string {
  switch (rarity) {
    case 'Common':
      return theme.colors.slate;
    case 'Uncommon':
      return theme.colors.greenText;
    case 'Rare':
      return theme.colors.primary;
    case 'Very Rare':
      return '#1281E2';
    case 'Legendary':
      return theme.colors.goldText;
    default:
      return theme.colors.slate;
  }
}

/** How faded a league trophy is while it is still to be won, here and on its tile. */
export const UNWON = 0.45;

/** The small capitals in a tag: a badge's rarity, a trophy's metal. */
const TAG_TEXT = { fontFamily: fontFamilies.bold, fontSize: 10, letterSpacing: 0.4 } as const;

/** Bronze, silver, gold or platinum. The colour is a dot, so the word reads on any ground. */
function MetalTag({ metal }: { metal: TrophyMetal }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xsPlus,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xxs,
        borderRadius: theme.radii.pill,
        backgroundColor: theme.colors.mist,
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: theme.radii.pill, backgroundColor: METAL_COLOR[metal] }} />
      <RNText style={[TAG_TEXT, { color: theme.colors.ink }]}>
        {metal.toUpperCase()}
      </RNText>
    </View>
  );
}

export const BadgeDetailSheet = forwardRef<BadgeDetailSheetHandle>(
  function BadgeDetailSheet(_, ref) {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const [visible, setVisible] = useState(false);
    const [badge, setBadge] = useState<BadgeInfo | null>(null);
    const [earned, setEarned] = useState(false);
    const [trophy, setTrophy] = useState<BadgeSheetTrophy | null>(null);
    // ⚠ `useWindowDimensions`, NOT `Dimensions.get`. The hook re-renders on a
    // rotation, a fold and an iPad split-view drag; the imperative read answers
    // once and then quietly keeps answering for the screen it first saw.
    const { height: screenHeight } = useWindowDimensions();
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(screenHeight)).current;

    useImperativeHandle(ref, () => ({
      open: (b, e, t) => {
        setBadge(b);
        setEarned(e);
        setTrophy(t ?? null);
        setVisible(true);
      },
      close: () => animateOut(),
    }));

    function animateIn() {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: travel(280),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }

    function animateOut(then?: () => void) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 180,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: screenHeight,
          duration: travel(220),
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setVisible(false);
        then?.();
      });
    }

    useEffect(() => {
      if (visible) animateIn();
    }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

    function handleClose() {
      animateOut();
    }

    if (!badge) {
      return (
        <Modal
          visible={visible}
          transparent
          animationType="none"
          onRequestClose={handleClose}
        />
      );
    }

    const color = rarityColorFor(theme, badge.rarity);
    const icon = badgeIcon(badge.id);

    return (
      <Modal
        visible={visible}
        transparent
        animationType="none"
        onRequestClose={handleClose}
        statusBarTranslucent
      >
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View
            style={{
              ...StyleSheet.absoluteFillObject,
              backgroundColor: '#000000',
              opacity: backdropOpacity.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 0.4],
              }),
            }}
          >
            <Pressable style={{ flex: 1 }} onPress={handleClose} />
          </Animated.View>
          <Animated.View
            style={{
              backgroundColor: theme.colors.surface,
              borderTopLeftRadius: SHEET_RADIUS,
              borderTopRightRadius: SHEET_RADIUS,
              // ⚠ A SQUIRCLE, LIKE EVERY OTHER iOS SURFACE — see `sheetChrome`.
              borderCurve: 'continuous' as const,
              // ⚠ AND THE CLIP, so no opaque child can square off the bottom of the
              // curve — the step `sheetChrome` describes.
              overflow: 'hidden',
              // A badge earned in many pools makes a long list: past this the sheet scrolls.
              maxHeight: screenHeight - insets.top - theme.spacing.xl,
              transform: [{ translateY }],
            }}
          >
            <ScrollView
              style={{ flexGrow: 0 }}
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingTop: theme.spacing.md,
                paddingHorizontal: theme.spacing.lg,
                paddingBottom: insets.bottom + theme.spacing.lg,
                gap: theme.spacing.md,
              }}
            >
              <View style={{ alignItems: 'center', gap: theme.spacing.sm }}>
                <Pressable
                  onPress={handleClose}
                  hitSlop={theme.spacing.md}
                  accessibilityLabel="Close"
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    width: 32,
                    height: 32,
                    borderRadius: theme.radii.pill,
                    backgroundColor: withOpacity(theme.colors.ink, 0.06),
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.6 : 1,
                    zIndex: 1,
                  })}
                >
                  <Icon name="xmark" size={12} tint={theme.colors.ink} weight="semibold" />
                </Pressable>

                {trophy?.league ? (
                  <Image
                    source={trophy.league.art}
                    style={{ width: 128, height: 128, opacity: earned ? 1 : UNWON }}
                    resizeMode="contain"
                  />
                ) : (
                <View
                  style={{
                    width: 128,
                    height: 128,
                    borderRadius: 64,
                    backgroundColor: earned && icon.png
                      ? 'transparent'
                      : earned
                        ? withOpacity(color, 0.15)
                        : theme.colors.mist,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {earned ? (
                    icon.png ? (
                      <Image source={icon.png} style={{ width: 128, height: 128 }} resizeMode="contain" />
                    ) : (
                      <Icon name={icon.ios} size={52} tint={color} weight="semibold" />
                    )
                  ) : (
                    <Icon name="lock.fill" size={40} tint={theme.colors.slate} weight="semibold" />
                  )}
                </View>
                )}

                <RNText
                  style={{
                    fontFamily: fontFamilies.bold,
                    fontSize: 20,
                    color: earned ? theme.colors.ink : theme.colors.slate,
                    textAlign: 'center',
                  }}
                  numberOfLines={2}
                >
                  {badge.name}
                </RNText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
                  {badge.rarity ? (
                  <View
                    style={{
                      paddingHorizontal: theme.spacing.sm,
                      paddingVertical: theme.spacing.xxs,
                      borderRadius: theme.radii.pill,
                      backgroundColor: withOpacity(color, 0.15),
                    }}
                  >
                    <RNText style={[TAG_TEXT, { color }]}>{badge.rarity.toUpperCase()}</RNText>
                  </View>
                  ) : null}
                  {trophy?.league ? <MetalTag metal={trophy.league.metal} /> : null}
                  {trophy ? trophy.count === 0 ? null : (
                    <View
                      style={{
                        paddingHorizontal: theme.spacing.sm,
                        paddingVertical: theme.spacing.xxs,
                        borderRadius: theme.radii.pill,
                        backgroundColor: theme.colors.primaryFill,
                      }}
                    >
                      <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 11, color: theme.colors.onPrimary }}>
                        {trophy.count}×
                      </RNText>
                    </View>
                  ) : badge.tier ? (
                    <RNText
                      style={{
                        fontFamily: fontFamilies.semibold,
                        fontSize: 11,
                        color: theme.colors.slate,
                      }}
                    >
                      {badge.tier}
                    </RNText>
                  ) : null}
                </View>
              </View>

              {/* XP bonus pill — not in the Trophy Room, where the badge spans pools */}
              {trophy ? null : (
              <View
                style={{
                  alignSelf: 'center',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.sm,
                  paddingHorizontal: theme.spacing.md,
                  paddingVertical: theme.spacing.xs,
                  borderRadius: theme.radii.pill,
                  backgroundColor: withOpacity(theme.colors.accent, 0.08),
                  borderWidth: theme.borders.standard,
                  borderColor: withOpacity(theme.colors.accent, 0.2),
                }}
              >
                <RNText
                  style={{
                    fontFamily: fontFamilies.semibold,
                    fontSize: 12,
                    color: theme.colors.slate,
                  }}
                >
                  XP Bonus
                </RNText>
                <RNText
                  style={{
                    fontFamily: fontFamilies.num,
                    fontSize: 14,
                    color: theme.colors.goldText,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  +{badge.xp_bonus.toLocaleString()} XP
                </RNText>
              </View>
              )}

              {/* Condition */}
              {badge.condition ? (
              <View
                style={{
                  gap: theme.spacing.xs,
                  padding: theme.spacing.md,
                  borderRadius: theme.radii.md,
                  backgroundColor: withOpacity(theme.colors.primary, 0.06),
                  borderWidth: theme.borders.standard,
                  borderColor: withOpacity(theme.colors.primary, 0.15),
                }}
              >
                <RNText
                  style={{
                    fontFamily: fontFamilies.semibold,
                    fontSize: 11,
                    letterSpacing: 0.6,
                    color: theme.colors.primaryText,
                    textTransform: 'uppercase',
                  }}
                >
                  {(trophy ? trophy.count > 0 : earned) ? 'How you earned it' : 'How to earn'}
                </RNText>
                <RNText
                  style={{
                    fontFamily: fontFamilies.regular,
                    fontSize: 14,
                    color: theme.colors.ink,
                    lineHeight: 20,
                  }}
                >
                  {badge.condition}
                </RNText>
              </View>
              ) : null}

              {/* Where it was earned: the Trophy Room, and a league trophy's weeks */}
              {trophy && trophy.places.length > 0 ? (
                <View>
                  <RNText
                    style={{
                      fontFamily: fontFamilies.semibold,
                      fontSize: 11,
                      letterSpacing: 0.6,
                      color: theme.colors.slate,
                      textTransform: 'uppercase',
                      paddingBottom: theme.spacing.xs,
                    }}
                  >
                    {trophy.placesTitle ?? 'Earned in'}
                  </RNText>
                  {trophy.places.map((place, i) => (
                    <Pressable
                      key={place.key}
                      onPress={place.onPress ? () => animateOut(place.onPress) : undefined}
                      disabled={!place.onPress}
                      accessibilityRole={place.onPress ? 'button' : undefined}
                      accessibilityLabel={[place.title, place.detail, place.aside].filter(Boolean).join(', ')}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: theme.spacing.smPlus,
                        paddingVertical: theme.spacing.md,
                        borderTopWidth: i === 0 ? 0 : theme.borders.standard,
                        borderTopColor: theme.colors.mist,
                        opacity: pressed ? 0.6 : 1,
                      })}
                    >
                      {place.lead}
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <RNText
                          numberOfLines={1}
                          style={{ fontFamily: fontFamilies.bold, fontSize: 14, color: theme.colors.ink }}
                        >
                          {place.title}
                        </RNText>
                        {place.detail ? (
                          <RNText style={{ fontFamily: fontFamilies.medium, fontSize: 12, color: theme.colors.slate }}>
                            {place.detail}
                          </RNText>
                        ) : null}
                      </View>
                      <RNText style={{ fontFamily: fontFamilies.medium, fontSize: 12, color: theme.colors.slate }}>
                        {place.aside}
                      </RNText>
                      {place.onPress ? (
                        <Icon name="chevron.right" size={11} tint={theme.colors.slate} weight="semibold" />
                      ) : null}
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    );
  },
);
