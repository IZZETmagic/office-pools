// =============================================================
// Card "A · Full colour" — the pieces the app's three pool cards share
// =============================================================
// Ryan, 2026-12-20: a pool with its own design (Customize Design) shows its card in the main
// colour, with the logo on a white tile, the banner name over the pool name, and the SAME chips,
// numbers and status in white; the accent marks the picks ring and the status. The website draws
// the same card (components/pools/AppPoolCard.tsx, HomePoolCard.tsx, DesktopHomeCard.tsx).
//
// The Pools-tab card (PoolListItem), the Home card (home/PoolCard) and the Discover card
// (DiscoverPoolCard) each keep their own layout and branch on `cardDesign(pool)`; only these
// pieces are shared, so a logo, a chip or the gradient cannot differ between them.
// =============================================================

import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, Text as RNText, View } from 'react-native';

import { CompetitionMark, hasCompetitionMark } from '@/components/CompetitionRail';
import {
  DESIGN_GRADIENT_END,
  DESIGN_GRADIENT_START,
  type CardDesign,
  type DesignLook,
} from '@/lib/poolDesign';
import { fontFamilies, resolveColors } from '@/theme';

/**
 * The dark theme's colours, for things drawn ON the design whatever the app's theme: the result
 * dots, the duel dots and the amber. The light theme's shades were made dark for a pale card and
 * are too dim on a deep colour — the website does the same with `.dark-scope`.
 */
export const ON_DESIGN_PALETTE = resolveColors('dark');
const ON_LIGHT_DESIGN_PALETTE = resolveColors('light');

/**
 * The theme a design's dots and amber are drawn from: the dark theme's bright shades on a deep colour,
 * the light theme's darker ones on a light design (dark words, option A, 2026-12-22) — as the website
 * switches between `.dark-scope` and `.light-scope`.
 */
export function designPalette(design: CardDesign) {
  return lookPalette(design.look);
}

/** `designPalette`, from a design's look alone. */
export function lookPalette(look: DesignLook) {
  return look.light ? ON_LIGHT_DESIGN_PALETTE : ON_DESIGN_PALETTE;
}

/** The gradient, filling its parent. Put it first inside a card with `overflow: 'hidden'`. */
export function DesignBackground({ design }: { design: CardDesign }) {
  return (
    <LinearGradient
      colors={design.stops}
      start={DESIGN_GRADIENT_START}
      end={DESIGN_GRADIENT_END}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}

/**
 * The design's mark: the logo on a near-white tile, else the emoji on a faint tile, else the league
 * logo or the banner name's first letter in the design's words. `size` is the picture; the tile adds
 * `pad` around it. On a light design the logo's tile gets a hairline, so it doesn't melt into the card.
 */
export function BrandMark({
  design,
  size,
  pad,
  fallback = '',
  league = null,
}: {
  design: CardDesign;
  size: number;
  pad: number;
  /** Whose first letter to show when there's no logo, emoji, league logo or banner name: the pool's name. */
  fallback?: string;
  /**
   * The pool's competition. With no logo or emoji its league logo stands in, in white (Ryan, 2026-12-20:
   * "when an icon or image is not selected then we should put the league logo there").
   */
  league?: number | null;
}) {
  const box = size + pad * 2;
  const radius = Math.round(size * 0.24);
  if (design.logoUrl) {
    return (
      <View
        style={{
          width: box,
          height: box,
          borderRadius: radius + pad,
          backgroundColor: design.look.logoTile,
          ...(design.look.logoEdge ? { borderWidth: 1, borderColor: design.look.logoEdge } : null),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Image
          source={{ uri: design.logoUrl }}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }
  if (!design.emoji && hasCompetitionMark(league)) {
    const mark = Math.round(size * 0.78);
    return (
      <View
        style={{
          width: box,
          height: box,
          borderRadius: radius + pad,
          backgroundColor: design.look.tile,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CompetitionMark externalLeagueId={league} width={mark} height={mark} ink={design.look.light ? design.look.text : undefined} />
      </View>
    );
  }
  return (
    <View
      style={{
        width: box,
        height: box,
        borderRadius: radius + pad,
        backgroundColor: design.look.tile,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <RNText
        style={{
          fontFamily: design.emoji ? undefined : fontFamilies.black,
          fontSize: Math.round(size * 0.6),
          color: design.look.text,
        }}
      >
        {design.emoji ?? (design.name || fallback.trim()).charAt(0).toUpperCase()}
      </RNText>
    </View>
  );
}

/** The banner name in small capitals, over the pool's name — the Pools-tab and Discover cards. */
export function BannerName({ design }: { design: CardDesign }) {
  // No banner name saved: the line is left out (any part of a design is enough — the one rule).
  if (!design.name) return null;
  return (
    <RNText
      numberOfLines={1}
      style={{
        fontFamily: fontFamilies.black,
        fontSize: 10,
        lineHeight: 13,
        letterSpacing: 1,
        textTransform: 'uppercase',
        color: design.look.soft,
      }}
    >
      {design.name}
    </RNText>
  );
}

/** A chip on the colour, in the design's words: ADMIN, the finished label, the game. */
export function DesignChip({ label, design }: { label: string; design: CardDesign }) {
  return (
    <View
      style={{
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: design.look.chip,
      }}
    >
      <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 10, color: design.look.text, letterSpacing: 0.5 }}>
        {label}
      </RNText>
    </View>
  );
}
