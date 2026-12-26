import { useRef } from 'react';
import {
  type LayoutChangeEvent,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  scrollTo,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { Icon, NotificationDot, Pressable } from '@/components/ui';
import { usePendingActionsOptional } from '@/lib/usePendingActions';
import { ALL_TABS, getVisiblePoolTabs, type PoolTabKey, type TabDef } from '@/lib/poolTabs';
import { fontFamilies, resolveColors, useTheme, withOpacity } from '@/theme';

// Re-exported so every existing consumer keeps importing tabs from the tab
// bar: `lib/poolTabs.ts` owns the rule, this file owns the rendering.
export { getVisiblePoolTabs, type PoolTabKey };

/**
 * Euclidean RGB distance between two #RRGGBB hex strings (0..~441).
 * Used to detect when a brand color is too close to the surrounding bg
 * (in which case the active pill would visually disappear).
 */
function colorDistance(a: string, b: string): number {
  const parse = (hex: string) => {
    const c = hex.replace('#', '');
    return [
      parseInt(c.slice(0, 2), 16),
      parseInt(c.slice(2, 4), 16),
      parseInt(c.slice(4, 6), 16),
    ] as const;
  };
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

type PoolTabBarProps = {
  active: PoolTabKey;
  onChange: (tab: PoolTabKey) => void;
  isAdmin: boolean;
  isProgressive: boolean;
  /**
   * Whether the pool has fee tracking turned on. Admin-only Fees tab is
   * gated on this — when the admin disables fee tracking in Settings
   * (entry_fee cleared to null), the tab disappears on next render.
   */
  feesEnabled: boolean;
  /** Hides the Form tab — a league pool has no analytics to put in it. */
  isLeague?: boolean;
  /**
   * Current fractional page offset of the swipe pager (0 = first page, 1 = second, etc).
   * Wired as a Reanimated SharedValue so the pool detail screen can write
   * to it on the UI thread via useAnimatedScrollHandler without triggering
   * a React re-render of the whole pool detail tree on every scroll frame.
   * This component subscribes via useAnimatedReaction and only fires an
   * imperative scrollTo on the inner ScrollView ref — no setState involved.
   */
  pageOffset?: SharedValue<number>;
  /** Overrides the active-pill color (used for branded pools). */
  accentColor?: string | null;
  /**
   * A designed pool's selected tab (Customize Design step 3): FILLED with the design's accent, the
   * words in the colour that reads on it (`selectedTabColours` in lib/poolDesign). Replaces the 12%
   * tint of the main colour, which on a deep colour such as navy all but vanished in dark mode.
   */
  selectedFill?: { fill: string; ink: string } | null;
  /**
   * Pool the tab bar belongs to. Used to look up notification-dot state via
   * usePendingActions — e.g., Form tab gets a red dot when this pool has any
   * unacknowledged badge_unlock or level_up rows, Predictions tab gets one
   * when there's an unacknowledged deadline_warning. Optional: when omitted
   * (e.g., transitional render) the tab bar renders without dots.
   */
  poolId?: string;
  /** Which league mode, so Showdown can be given its Duel tab. Null elsewhere. */
  leagueMode?: 'pickem' | 'showdown' | 'last_man_standing' | 'table' | null;
  /**
   * Render for a permanently DARK surface: no background of its own, and dark
   * colours whatever the device theme says.
   *
   * ⚠ ONE FLAG, BECAUSE IT IS ONE FACT. The Showdown duel band is lit from both
   * edges and stays dark in both app themes, and the strip sits INSIDE it. Two
   * separate props — "be transparent" and "be dark" — could be set apart from
   * each other, and either half alone is broken: an opaque strip cuts the band's
   * light off in a straight line where the tabs start, and a light-themed strip
   * on a dark band is grey text on near-black.
   *
   * Everywhere else the strip keeps its own background and the user's theme: it
   * scrolls over page content there, where both are what keep it legible.
   */
  onDarkBand?: boolean;
  /**
   * Render inside a designed pool's colour band (option A header, 2026-12-20): no background of
   * its own, idle tabs see-through with their words in white, so the strip sits IN the colour.
   * The selected tab keeps `selectedFill`.
   */
  onColourBand?: boolean;
  /**
   * The idle tabs' words on that colour band: the design's `look.quiet` — white at 78 % on a design
   * that carries white, the dark words on a light one (light designs, step 3). Omitted: white at 78 %.
   */
  colourBandInk?: string | null;
};


// One tab pill. Its active-highlight (background tint, label color, and icon)
// is driven off the pager's `pageOffset` on the UI thread and HARD-SNAPS to
// whichever page is nearest (Math.round) — no tween, no crossfade, just an
// instant switch — so the highlight lands on the tab the moment you swipe to
// it, without the JS-thread re-render lag the old React-state version had. The
// on/off styles are exactly today's active/inactive styles, so it's visually
// identical; it just snaps on the UI thread instead of after a React commit.
function TabPill({
  tab,
  index,
  showDot,
  activeColor,
  activeBg,
  inactiveBg,
  inactiveColor = null,
  pageOffset,
  activeIndex,
  onPress,
  onLayout,
  theme,
}: {
  tab: TabDef;
  index: number;
  showDot: boolean;
  activeColor: string;
  activeBg: string;
  /** Fill for a pill that is not the current tab. */
  inactiveBg: string;
  /** Words and icon of a pill that is not the current tab; null keeps the theme's slate. */
  inactiveColor?: string | null;
  pageOffset?: SharedValue<number>;
  activeIndex: number;
  onPress: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
  theme: ReturnType<typeof useTheme>;
}) {
  const slateColor = inactiveColor ?? theme.colors.slate;

  const bgStyle = useAnimatedStyle(() => {
    const offset = pageOffset?.value ?? activeIndex;
    return { backgroundColor: Math.round(offset) === index ? activeBg : inactiveBg };
  });
  const labelStyle = useAnimatedStyle(() => {
    const offset = pageOffset?.value ?? activeIndex;
    return { color: Math.round(offset) === index ? activeColor : slateColor };
  });
  // Snap the active-tint icon in over the slate base icon (no fade).
  const activeIconStyle = useAnimatedStyle(() => {
    const offset = pageOffset?.value ?? activeIndex;
    return { opacity: Math.round(offset) === index ? 1 : 0 };
  });

  return (
    <View onLayout={onLayout}>
      <Animated.View style={[{ borderRadius: theme.radii.pill, flexShrink: 0 }, bgStyle]}>
        <Pressable
          onPress={onPress}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.sm,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.sm + 2,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <View>
            {inactiveColor ? (
              <Icon name={tab.icon as never} tint={inactiveColor} size={13} weight="semibold" />
            ) : (
              <Icon name={tab.icon as never} color="slate" size={13} weight="semibold" />
            )}
            <Animated.View
              pointerEvents="none"
              style={[{ position: 'absolute', top: 0, left: 0 }, activeIconStyle]}
            >
              <Icon name={tab.icon as never} tint={activeColor} size={13} weight="semibold" />
            </Animated.View>
            {showDot ? <NotificationDot size="sm" top={-4} right={-6} /> : null}
          </View>
          <Animated.Text
            numberOfLines={1}
            style={[
              {
                fontFamily: fontFamilies.bold,
                fontSize: 13,
                lineHeight: 16,
                includeFontPadding: false,
              },
              labelStyle,
            ]}
          >
            {tab.label}
          </Animated.Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export function PoolTabBar({
  active,
  onChange,
  isAdmin,
  isProgressive,
  feesEnabled,
  isLeague = false,
  pageOffset,
  accentColor,
  selectedFill = null,
  poolId,
  leagueMode = null,
  onDarkBand = false,
  onColourBand = false,
  colourBandInk = null,
}: PoolTabBarProps) {
  const appTheme = useTheme();
  // ⚠ Colours only. Spacing, radii and typography are theme-independent, so the
  // strip keeps taking those from the app's theme either way.
  const theme = onDarkBand
    ? { ...appTheme, colors: resolveColors('dark') }
    : appTheme;
  const pending = usePendingActionsOptional();
  const { width: screenWidth } = useWindowDimensions();
  const visible = getVisiblePoolTabs(isAdmin, isProgressive, feesEnabled, isLeague, leagueMode);
  const tabs = ALL_TABS.filter((t) => visible.includes(t.key));

  // Per-tab dot predicate. Form tab surfaces badge unlocks + level ups;
  // Predictions tab surfaces deadline warnings. Other tabs (Leaderboard,
  // Scoring, Info, etc.) don't currently have associated push notifications
  // in this alpha — so no dots for them.
  function tabHasIndicator(tabKey: PoolTabKey): boolean {
    if (!pending || !poolId) return false;
    if (tabKey === 'form') {
      return (
        pending.poolHasPending(poolId, 'badge_unlock') ||
        pending.poolHasPending(poolId, 'level_up')
      );
    }
    if (tabKey === 'predictions') {
      return pending.poolHasPending(poolId, 'deadline_warning');
    }
    return false;
  }
  // If the brand/primary color is visually indistinguishable from the bar's
  // background, fall back to the secondary accent so the active pill remains
  // legible (e.g. a near-white brand on light mode, or a deep navy on dark).
  const proposed = accentColor ?? theme.colors.primary;
  const tinted =
    colorDistance(proposed, theme.colors.snow) < 80 ? theme.colors.accent : proposed;
  const activeColor = selectedFill ? selectedFill.ink : tinted;
  const activeBg = selectedFill ? selectedFill.fill : withOpacity(tinted, 0.12);
  /**
   * ⚠ TRANSLUCENT ONLY OVER A LIT HEADER. `mist` is a solid fill, and on the
   * Showdown band it reads as a row of flat patches punched out of the glow.
   * Dropping it to 45% lets the light through so the pills sit IN the band
   * rather than on top of it.
   *
   * Everywhere else it stays solid: the strip scrolls over page content there,
   * and a see-through pill would pick up whatever happened to be behind it.
   */
  const inactiveBg = onColourBand
    ? // ⚠ NOT 'transparent'. On iOS Reanimated turns it into 0 and skips the write, so a pill
      // you swiped away from kept the accent fill (seen 2026-12-20). Clear white is non-zero.
      'rgba(255,255,255,0)'
    : onDarkBand
      ? withOpacity(theme.colors.mist, 0.45)
      : theme.colors.mist;
  /** The design's words on its colour — the words on its card (`look.quiet`): white, or dark on a light design. */
  const inactiveColor = onColourBand ? (colourBandInk ?? 'rgba(255,255,255,0.78)') : null;
  const activeIndex = tabs.findIndex((t) => t.key === active);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const pillLayoutsRef = useRef<{ x: number; width: number }[]>([]);
  // Mirror of the pill layouts as a shared value so the centering worklet can
  // read pill positions on the UI thread (a plain ref isn't worklet-readable).
  const pillLayouts = useSharedValue<{ x: number; width: number }[]>([]);

  function handlePillLayout(index: number, e: LayoutChangeEvent) {
    const { x, width } = e.nativeEvent.layout;
    pillLayoutsRef.current[index] = { x, width };
    // Fires once per pill on layout (not per frame), so copying the array to
    // the shared value here is cheap.
    pillLayouts.value = pillLayoutsRef.current.slice();
  }

  // Keep the active pill centered as the pager swipes — entirely on the UI
  // thread. This previously hopped to JS every frame (runOnJS → a JS
  // scrollTo), which visibly stuttered once the strip actually had to scroll
  // (i.e. past the first couple of tabs) whenever the JS thread was busy. The
  // same centering math now runs inside the reaction worklet and drives
  // Reanimated's UI-thread scrollTo, so the pills follow the content smoothly
  // regardless of JS-thread load. The 0.005 threshold still filters sub-pixel
  // noise so we don't spam scrollTo at rest.
  //
  // ⚠ IT ALSO REACTS TO THE PILLS BEING MEASURED. A pool opened on a tab puts the pager there in
  // one jump, before any pill has a position; a reaction to the offset alone dropped that jump and
  // left the lit tab off screen (Settings, 2026-12-26).
  useAnimatedReaction(
    () => {
      let measured = true;
      for (let i = 0; i < tabs.length; i++) if (!pillLayouts.value[i]) measured = false;
      return { offset: pageOffset?.value ?? 0, measured };
    },
    (current, previous) => {
      if (!current.measured) return;
      if (previous?.measured && Math.abs(current.offset - previous.offset) < 0.005) return;
      const layouts = pillLayouts.value;
      const n = tabs.length;
      const clamped = Math.max(0, Math.min(current.offset, n - 1));
      const lower = Math.floor(clamped);
      const upper = Math.min(lower + 1, n - 1);
      const alpha = clamped - lower;
      const a = layouts[lower];
      const b = layouts[upper];
      if (!a || !b) return;
      const centerA = a.x + a.width / 2;
      const centerB = b.x + b.width / 2;
      const targetCenter = centerA * (1 - alpha) + centerB * alpha;
      const targetX = Math.max(0, targetCenter - screenWidth / 2);
      scrollTo(scrollRef, targetX, 0, false);
    },
    [tabs.length, screenWidth],
  );

  return (
    <Animated.ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        gap: theme.spacing.sm,
        paddingLeft: theme.spacing.xl,
        paddingRight: theme.spacing.xxl,
        paddingVertical: theme.spacing.sm,
        alignItems: 'center',
      }}
      style={{
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 'auto',
        backgroundColor: onDarkBand || onColourBand ? 'transparent' : theme.colors.snow,
      }}
    >
      {tabs.map((tab, i) => (
        <TabPill
          key={tab.key}
          tab={tab}
          index={i}
          showDot={tabHasIndicator(tab.key)}
          activeColor={activeColor}
          activeBg={activeBg}
          inactiveBg={inactiveBg}
          inactiveColor={inactiveColor}
          pageOffset={pageOffset}
          activeIndex={activeIndex}
          onPress={() => onChange(tab.key)}
          onLayout={(e) => handlePillLayout(i, e)}
          theme={theme}
        />
      ))}
    </Animated.ScrollView>
  );
}
