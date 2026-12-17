import { Text as RNText, View } from 'react-native';

import { Icon } from '@/components/ui';
import type { LeagueLeaderboardEntry, LeaderboardEntry, PoolAward } from '@/lib/api';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

/**
 * A form dot's colour, from the theme so light mode gets the darker tier shades (design system
 * v2 step 2): the fixed hex values these replaced were 1.4–2.3:1 on white, too pale to read.
 */
function formColor(
  colors: ReturnType<typeof useTheme>['colors'],
  r: LeaderboardEntry['last_five'][number],
): string {
  switch (r) {
    case 'exact':
      return colors.tierExact;
    case 'winner_gd':
      return colors.tierWinnerGd;
    case 'winner':
      return colors.tierWinner;
    case 'miss':
      return colors.red;
    default:
      return colors.tierNone;
  }
}

export function FormDots({
  results,
  streak,
  size = 8,
}: {
  results: LeaderboardEntry['last_five'];
  streak?: LeaderboardEntry['current_streak'];
  size?: number;
}) {
  const theme = useTheme();
  const showStreak = streak && streak.type !== 'none' && streak.length >= 3;
  const streakColor = streak?.type === 'hot' ? theme.colors.amberText : theme.colors.primary;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      {results.map((r, i) => (
        <View
          key={i}
          style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: formColor(theme.colors, r) }}
        />
      ))}
      {showStreak ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1, marginLeft: 2 }}>
          <Icon
            name={(streak.type === 'hot' ? 'flame.fill' : 'snowflake') as never}
            color={streak.type === 'hot' ? 'amber' : 'primary'}
            size={9}
          />
          <RNText
            style={{
              fontFamily: fontFamilies.bold,
              fontSize: 9,
              color: streakColor,
            }}
          >
            {streak.length}
          </RNText>
        </View>
      ) : null}
    </View>
  );
}

export function LevelPill({ level, levelName }: { level: number; levelName: string }) {
  const theme = useTheme();
  let bg = theme.colors.mist;
  let fg = theme.colors.slate;
  // Levels 10 and 8–9 were the two pills below the text bar (colour fixes, 2026-12-16): white on
  // gold measured 1.63:1, and amber on its own 15% tint 1.91 in light. Gold takes dark text (11.7);
  // amber takes its text shade on a lighter 10% tint (4.65 — on 15% it was 4.47). The website's
  // pill, LeaderboardTab's getLevelPillClasses, says the same.
  if (level === 10) {
    bg = theme.colors.accent;
    fg = theme.colors.onAccent;
  } else if (level >= 8) {
    bg = withOpacity(theme.colors.amber, 0.1);
    fg = theme.colors.amberText;
  } else if (level >= 6) {
    bg = withOpacity(theme.colors.primary, 0.12);
    fg = theme.colors.primary;
  } else if (level >= 4) {
    bg = withOpacity(theme.colors.primary, 0.08);
    fg = theme.colors.primary;
  }
  return (
    <View
      style={{
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: bg,
      }}
    >
      <RNText
        style={{
          fontFamily: fontFamilies.semibold,
          fontSize: 9,
          color: fg,
        }}
      >
        Lv.{level} {levelName}
      </RNText>
    </View>
  );
}

const AWARD_ICON: Record<string, string> = {
  mvp: 'trophy.fill',
  contrarian: 'dice.fill',
  crowd: 'person.3.fill',
  hot: 'flame.fill',
  cold: 'snowflake',
  sharpshooter: 'scope',
};

export function AwardBadge({ award }: { award: PoolAward }) {
  const theme = useTheme();
  const icon = AWARD_ICON[award.type] ?? 'star.fill';
  const palette = awardPalette(award.type, theme);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: palette.bg,
      }}
    >
      <Icon name={icon as never} color={palette.iconToken} size={9} />
      <RNText
        style={{
          fontFamily: fontFamilies.medium,
          fontSize: 9,
          color: palette.fg,
        }}
      >
        {award.label}
      </RNText>
    </View>
  );
}

function awardPalette(type: string, theme: ReturnType<typeof useTheme>) {
  switch (type) {
    case 'mvp':
      return {
        bg: withOpacity(theme.colors.accent, 0.15),
        fg: theme.colors.goldText,
        iconToken: 'accent' as const,
      };
    case 'hot':
      return {
        bg: withOpacity(theme.colors.red, 0.12),
        fg: theme.colors.redText,
        iconToken: 'red' as const,
      };
    case 'contrarian':
    case 'crowd':
    case 'cold':
      return {
        bg: withOpacity(theme.colors.primary, type === 'cold' ? 0.08 : 0.12),
        fg: theme.colors.primary,
        iconToken: 'primary' as const,
      };
    default:
      return {
        bg: theme.colors.mist,
        fg: theme.colors.slate,
        iconToken: 'slate' as const,
      };
  }
}

export function rankColor(rank: number, theme: ReturnType<typeof useTheme>): string {
  if (rank === 1) return theme.colors.goldText;
  if (rank === 2) return theme.colors.slate;
  if (rank === 3) return theme.colors.bronze;
  return theme.colors.ink;
}

/**
 * Rank movement since the engine last scored.
 *
 * Shared rather than copied: Table mode wrote it first, Pick'em needs it
 * identically, and a third hand-kept copy of "which way is up" is how two
 * screens end up disagreeing about whether somebody climbed.
 *
 * ⚠ A null on either rank is a BLANK, not a zero. It means the pool has not
 * scored twice yet, so there is no movement to report — and an arrow pointing
 * nowhere is a claim about a week that has not happened.
 *
 * ⚠ Not used in Last Man Standing, which has no usable rank at all: every rung
 * of the shared cascade is zero there, so the stored rank is entry_id order and
 * the server nulls it out.
 */
export function MovementPill({
  entry,
  floating = false,
}: {
  entry: Pick<LeagueLeaderboardEntry, 'current_rank' | 'previous_rank'>;
  /** Sits on the podium medal rather than under a rank number. */
  floating?: boolean;
}) {
  const theme = useTheme();
  const delta =
    entry.previous_rank !== null && entry.current_rank !== null
      ? entry.previous_rank - entry.current_rank
      : 0;
  if (delta === 0) return null;

  const up = delta > 0;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 1,
        marginTop: floating ? 0 : 2,
        ...(floating
          ? {
              position: 'absolute' as const,
              right: '12%' as const,
              bottom: -2,
              paddingHorizontal: 5,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: up ? theme.colors.successFill : theme.colors.dangerFill,
            }
          : {}),
      }}
    >
      <Icon
        name={up ? 'arrowtriangle.up.fill' : 'arrowtriangle.down.fill'}
        color={floating ? (up ? 'onSuccess' : 'onDanger') : up ? 'green' : 'red'}
        size={floating ? 7 : 8}
      />
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: floating ? 8 : 9,
          color: floating ? (up ? theme.colors.onSuccess : theme.colors.onDanger) : up ? theme.colors.greenText : theme.colors.redText,
        }}
      >
        {Math.abs(delta)}
      </RNText>
    </View>
  );
}

/**
 * Two letters for a person, when there is no picture of them.
 *
 * ⚠ There is no avatar to show — the product stores none, on any table. So this
 * is not a fallback waiting for images, it is the identity mark itself, and the
 * moment `users` grows an avatar column this is the one place both surfaces
 * reach for.
 *
 * First and LAST initial for a multi-word name, so "Sarah Connor" is SC rather
 * than SA; the first two letters for a single word; "?" for nothing, which is
 * better than an empty circle that reads as a failed image.
 */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** The World Cup's member mark: initials in a primary-tinted pill. */
export function InitialsAvatar({ name, size = 34 }: { name: string; size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: theme.radii.pill,
        backgroundColor: withOpacity(theme.colors.primary, 0.12),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: Math.round(size * 0.35),
          color: theme.colors.primaryText,
        }}
      >
        {initialsOf(name)}
      </RNText>
    </View>
  );
}
