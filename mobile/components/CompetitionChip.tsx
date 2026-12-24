// =============================================================
// CompetitionChip — a competition you can pick: its logo on its colour, then its name
// =============================================================
// ONE chip for every place a member picks a competition, so a league looks like itself
// everywhere: the Pools filter's Competition row and the Results tab's league tables
// (Ryan, 2026-12-22: "logos on both Results and the Pools filter", option C).
//
// The badge is the pool card's rail in a circle: the competition's stripe gradient
// (`getPoolStripe`) with its white mark (`CompetitionMark`: the Premier League lion, the
// Ligue 1 lockup…). A competition with no mark built yet shows its two-letter monogram
// instead (`getCompetitionMonogram`), which is what every chip showed until the logos came
// back on 2026-12-16.
//
// Geometry is the Pools filter's controls (`controlShape.ts`): 44pt tall, the badge
// concentric with the pill. Selected = a ring and a tint in the competition's colour,
// lifted in dark mode where the Premier League's purple would vanish.
// =============================================================

import { LinearGradient } from 'expo-linear-gradient';

import { CompetitionMark, hasCompetitionMark } from '@/components/CompetitionRail';
import {
  BADGE_GAP,
  BADGE_RADIUS,
  BADGE_SIZE,
  CONTROL_HEIGHT,
  CONTROL_RADIUS,
  SELECTION_BORDER,
} from '@/components/pools/controlShape';
import { Pressable, Text } from '@/components/ui';
import { getCompetitionColor, getCompetitionMonogram, getPoolStripe } from '@/lib/design/competition';
import { withLightness } from '@/lib/design/oklch';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

/** The mark's share of the badge: the rail's white mark, sized so the lion and the lockups both read. */
const MARK_SHARE = 0.6;

/** The rail in a circle: a competition's mark, or its monogram, on its colour. Also beside its name on the pool preview. */
export function CompetitionBadge({ competitionId, size, radius }: { competitionId: number | null; size: number; radius: number }) {
  const mark = Math.round(size * MARK_SHARE);
  const monogram = getCompetitionMonogram(competitionId);
  return (
    <LinearGradient
      colors={getPoolStripe(competitionId)}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={{ width: size, height: size, borderRadius: radius, alignItems: 'center', justifyContent: 'center' }}
    >
      {hasCompetitionMark(competitionId) ? (
        <CompetitionMark externalLeagueId={competitionId} width={mark} height={mark} />
      ) : monogram ? (
        <Text style={{ fontFamily: fontFamilies.black, fontSize: 11, lineHeight: 14, color: '#FFFFFF' }}>
          {monogram}
        </Text>
      ) : null}
    </LinearGradient>
  );
}

export function CompetitionChip({
  competitionId,
  name,
  selected,
  onPress,
}: {
  /** `external_league_id` — the api-football league id the colours and marks are keyed by. */
  competitionId: number | null;
  name: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const color = getCompetitionColor(competitionId);
  // The Premier League's purple disappears on a dark sheet; the ring is lifted
  // to a lightness that reads there, the badge keeps the true colour.
  const ring = theme.mode === 'dark' ? withLightness(color, 0.72) : color;
  return (
    <Pressable
      haptic="selection"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        height: CONTROL_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingLeft: BADGE_GAP,
        paddingRight: theme.spacing.lg,
        borderRadius: CONTROL_RADIUS,
        borderWidth: SELECTION_BORDER,
        borderColor: selected ? ring : 'transparent',
        backgroundColor: selected ? withOpacity(ring, 0.14) : theme.colors.mist,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <CompetitionBadge competitionId={competitionId} size={BADGE_SIZE} radius={BADGE_RADIUS} />
      <Text
        style={{
          fontFamily: selected ? fontFamilies.black : fontFamilies.bold,
          fontSize: 14,
          color: theme.colors.ink,
        }}
      >
        {name}
      </Text>
    </Pressable>
  );
}
