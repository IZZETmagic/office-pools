import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Share, Text as RNText, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandMark } from "@/components/pools/FullColour";
import { Icon, Pressable } from "@/components/ui";
import { getModeLongName } from "@/lib/design/poolMode";
import { designShade, ON_DESIGN, type CardDesign } from "@/lib/poolDesign";
import type { PoolDetailInfo } from "@/lib/usePoolDetail";
import { fontFamilies, useTheme } from "@/theme";

// =============================================================
// A DESIGNED POOL'S HEADER — big at the top, folds as you scroll
// =============================================================
// Option A (Ryan, 2026-12-20): the pool's mark and name large, then the mode, members and
// "Powered by SportPool"; scrolling folds it under a pinned top row that keeps the back and share
// buttons and gains a small mark and the name. The tabs ride in the colour underneath.
//
// ⚠ SHOWDOWN'S MECHANISM, NOT A SECOND ONE (ShowdownDuelHeader). The band floats over the pager
// and is drawn after it; it reports its expanded height so every page pads by it, and how far it
// folds so a swipe keeps the fold (`lib/collapsibleTabs.ts`). It moves by transform and opacity
// only — no height animates, nothing re-lays out.
//
// ⚠ THE COLOUR RUNS LEFT TO RIGHT, NOT CORNER TO CORNER. Two layers paint it — the pinned top row
// and the band sliding under it — and they meet in a straight line. A sideways sweep is the same
// colour at every height, so the join cannot show; a diagonal one would show it at once.
// =============================================================

/** The pinned row: the 36-point back and share buttons plus breathing room. */
const CHROME_ROW = 44;

/** The mark and name in the pinned row, once folded. */
const SMALL_MARK = 26;
const SMALL_PAD = 3;
/** The big mark: a 64-point picture on a 76-point tile, as drawn. */
const BIG_MARK = 64;
const BIG_PAD = 6;

type Props = {
  pool: PoolDetailInfo;
  design: CardDesign;
  /** Shared vertical scroll offset of whichever tab is on screen. */
  scrollY: SharedValue<number>;
  /** The tab strip, drawn inside the colour. */
  children: ReactNode;
  /** The band's expanded height — every page pads by it (nothing else reserves the space). */
  onExpandedHeight?: (h: number) => void;
  /** How far the band folds, measured; 0 until measured. */
  onCollapseDistance?: (d: number) => void;
};

export function DesignedPoolHeader({
  pool,
  design,
  scrollY,
  children,
  onExpandedHeight,
  onCollapseDistance,
}: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const modeLabel = getModeLongName(pool.predictionMode, pool.leagueMode);
  const canShare = pool.status === "open" && (!pool.isPrivate || pool.isAdmin);
  const colours: [string, string] = [
    design.color,
    designShade(design.color, 0.75),
  ];

  /**
   * The big block's height — mark, names, chips. ⚠ IT IS ALSO THE FOLD: the whole block leaves,
   * so the tabs end level with the pinned row. Measured, never guessed (a short guess folds the
   * header before anyone scrolls — see ShowdownDuelHeader).
   */
  const [blockH, setBlockH] = useState(0);
  const slideBy = blockH;

  useEffect(() => {
    onCollapseDistance?.(slideBy);
  }, [slideBy, onCollapseDistance]);

  const slide = useAnimatedStyle(() => {
    if (slideBy === 0) return {};
    const p = interpolate(
      scrollY.value,
      [0, slideBy],
      [0, 1],
      Extrapolation.CLAMP,
    );
    return { transform: [{ translateY: -p * slideBy }] };
  });
  /** The big block fades as it goes, so it is gone before it reaches the top row. */
  const blockFade = useAnimatedStyle(() => {
    if (slideBy === 0) return {};
    const p = interpolate(
      scrollY.value,
      [0, slideBy],
      [0, 1],
      Extrapolation.CLAMP,
    );
    return { opacity: interpolate(p, [0, 0.6], [1, 0], Extrapolation.CLAMP) };
  });
  /** The small mark and name arrive in the top row as the big ones leave. */
  const titleIn = useAnimatedStyle(() => {
    if (slideBy === 0) return { opacity: 0 };
    const p = interpolate(
      scrollY.value,
      [0, slideBy],
      [0, 1],
      Extrapolation.CLAMP,
    );
    const q = interpolate(p, [0.55, 1], [0, 1], Extrapolation.CLAMP);
    return { opacity: q, transform: [{ translateY: (1 - q) * 6 }] };
  });

  async function handleShare() {
    const url = `https://sportpool.io/join/${pool.poolCode}`;
    await Share.share({
      message: `Join "${pool.poolName}" on SportPool!\n\n${url}`,
      url,
    });
  }

  const chromeH = insets.top + theme.spacing.xs + CHROME_ROW;

  return (
    <>
      {/* THE BAND — everything under the top row, and the part that moves. No zIndex: tree order
          puts the top row over it and the Banter sheet over both (see ShowdownDuelHeader). */}
      <Animated.View
        style={[{ position: "absolute", top: 0, left: 0, right: 0 }, slide]}
      >
        <View
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (h > 0) onExpandedHeight?.(h);
          }}
          style={{ paddingTop: chromeH }}
        >
          <Background colours={colours} />
          <Animated.View
            onLayout={(e) => {
              const h = Math.round(e.nativeEvent.layout.height);
              // Guarded: onLayout fires on every re-render.
              if (h > 0 && h !== blockH) setBlockH(h);
            }}
            style={[
              {
                paddingHorizontal: theme.spacing.xl,
                paddingTop: theme.spacing.sm,
                paddingBottom: theme.spacing.md,
                gap: theme.spacing.lg,
              },
              blockFade,
            ]}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.lg,
              }}
            >
              <BrandMark
                design={design}
                size={BIG_MARK}
                pad={BIG_PAD}
                fallback={pool.poolName}
                league={pool.externalLeagueId}
              />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                {/* No banner name saved: the line is left out. */}
                {design.name ? (
                  <RNText
                    numberOfLines={1}
                    style={{
                      fontFamily: fontFamilies.black,
                      fontSize: 11,
                      letterSpacing: 1.2,
                      textTransform: "uppercase",
                      color: "rgba(255,255,255,0.85)",
                    }}
                  >
                    {design.name}
                  </RNText>
                ) : null}
                <RNText
                  accessibilityRole="header"
                  numberOfLines={2}
                  style={{
                    fontFamily: fontFamilies.black,
                    fontSize: 30,
                    lineHeight: 33,
                    color: ON_DESIGN.text,
                  }}
                >
                  {pool.poolName}
                </RNText>
              </View>
            </View>

            {/* "Powered by" ends the chips' row, dropping to a line of its own only when there is
                no room — the website's phone header does the same. */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                columnGap: theme.spacing.sm,
                rowGap: 6,
                flexWrap: "wrap",
              }}
            >
              {pool.isAdmin ? <Chip label="ADMIN" small /> : null}
              <Chip label={modeLabel} />
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
              >
                <Icon
                  name="person.2.fill"
                  tint="rgba(255,255,255,0.85)"
                  size={11}
                />
                <RNText
                  style={{
                    fontFamily: fontFamilies.semibold,
                    fontSize: 12,
                    color: "rgba(255,255,255,0.85)",
                  }}
                >
                  {pool.memberCount}{" "}
                  {pool.memberCount === 1 ? "member" : "members"}
                </RNText>
              </View>
              <RNText
                style={{
                  marginLeft: "auto",
                  fontFamily: fontFamilies.bold,
                  fontSize: 10,
                  color: "rgba(255,255,255,0.55)",
                }}
              >
                Powered by SportPool
              </RNText>
            </View>
          </Animated.View>

          {/* The tab strip. Rides up with the band and ends level with the top row. */}
          {children}
        </View>
      </Animated.View>

      {/* THE TOP ROW — pinned, and drawn over the band so the block slides away behind it. */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          paddingTop: insets.top + theme.spacing.xs,
        }}
      >
        <Background colours={colours} />
        <View
          style={{
            height: CHROME_ROW,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.md,
            paddingHorizontal: theme.spacing.lg,
          }}
        >
          <RoundButton
            icon="chevron.left"
            label="Back"
            onPress={() => router.back()}
          />
          {/* A copy of the big name, so it is hidden from screen readers. */}
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              {
                flex: 1,
                minWidth: 0,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              },
              titleIn,
            ]}
          >
            <BrandMark
              design={design}
              size={SMALL_MARK}
              pad={SMALL_PAD}
              fallback={pool.poolName}
              league={pool.externalLeagueId}
            />
            <RNText
              numberOfLines={1}
              style={{
                flex: 1,
                minWidth: 0,
                fontFamily: fontFamilies.black,
                fontSize: 17,
                color: ON_DESIGN.text,
              }}
            >
              {pool.poolName}
            </RNText>
          </Animated.View>
          {canShare ? (
            <RoundButton
              icon="square.and.arrow.up"
              label="Share pool"
              onPress={handleShare}
            />
          ) : (
            <View style={{ width: 36 }} />
          )}
        </View>
      </View>
    </>
  );
}

/** The design's colour, left to right — see the note at the top for why sideways. */
function Background({ colours }: { colours: [string, string] }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={colours}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
    />
  );
}

function RoundButton({
  icon,
  label,
  onPress,
}: {
  icon: "chevron.left" | "square.and.arrow.up";
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: theme.radii.pill,
        backgroundColor: "rgba(255,255,255,0.18)",
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} tint="#FFFFFF" size={16} weight="semibold" />
    </Pressable>
  );
}

function Chip({ label, small = false }: { label: string; small?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 3,
        borderRadius: theme.radii.pill,
        backgroundColor: "rgba(255,255,255,0.2)",
      }}
    >
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: small ? 10 : 11,
          letterSpacing: small ? 0.4 : 0,
          color: ON_DESIGN.text,
        }}
      >
        {label}
      </RNText>
    </View>
  );
}
