import { Platform, Text as RNText, View } from 'react-native';

import { LeaderboardAvatar } from './LeaderboardAvatar';
import { AwardBadge, FormDots, LevelPill, rankColor } from './leaderboard-shared';
import { Icon, Text, Pressable } from '@/components/ui';
import type { LeaderboardEntry, PoolAward } from '@/lib/api';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

type RowProps = {
  entry: LeaderboardEntry;
  rank: number;
  /** Nobody on the board has scored: show "—", not a position won by nothing. */
  unranked?: boolean;
  isCurrentUser: boolean;
  awards: PoolAward[];
  onPress?: () => void;
};

export function LeaderboardRow({ entry, rank, unranked = false, isCurrentUser, awards, onPress }: RowProps) {
  const theme = useTheme();
  const name = entry.entry_name?.trim() ? entry.entry_name : entry.full_name;
  const rankDelta =
    entry.previous_rank !== null && entry.current_rank !== null
      ? entry.previous_rank - entry.current_rank
      : 0;
  const rankFg = unranked ? theme.colors.slate : rankColor(rank, theme);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        padding: theme.spacing.md + 2,
        borderRadius: theme.radii.lg,
        // Current-user row. iOS uses the alpha-based tint + 1.5pt border that
        // renders cleanly via iOS's CoreAnimation compositor. Android uses
        // pre-blended solid hex equivalents — alpha-compositing the border
        // over the tint over elevation created a visible "double container"
        // ring. Android values are also bumped a notch (~15% bg, ~40%
        // border, 2pt) so the row reads as clearly distinct against the
        // surrounding rows; iOS achieves the same visual punch with its
        // softer alpha values thanks to platform shadow/tint rendering.
        // Dark mode gets its own pre-blend over the dark surface — the
        // light-mode hex was blended over white and looked near-white on
        // dark backgrounds.
        backgroundColor: isCurrentUser
          ? Platform.OS === 'android'
            ? theme.mode === 'dark'
              ? '#25304F' // primary(dark) @ 15% pre-blended over surface(dark)
              : '#E2E6FA' // primary @ 15% pre-blended over white
            : withOpacity(theme.colors.primary, 0.08)
          : theme.colors.surface,
        borderWidth: isCurrentUser
          ? Platform.OS === 'android'
            ? 2
            : theme.borders.accent
          : 0,
        borderColor: isCurrentUser
          ? Platform.OS === 'android'
            ? theme.mode === 'dark'
              ? '#354A83' // primary(dark) @ 40% pre-blended over surface(dark)
              : '#B1BDF1' // primary @ 40% pre-blended over white
            : withOpacity(theme.colors.primary, 0.25)
          : 'transparent',
        opacity: pressed ? 0.85 : 1,
        ...theme.shadows.card,
      })}
    >
      {/*
        ⚠⚠ THE NUMBER DOES NOT MOVE — Ryan, having had to say it twice: "Don't move the position
        number. Keep it where it is." An earlier go at the gap below right-aligned this column,
        which shifted the number. That was the wrong side of the problem: what had to move was
        everything AFTER it.

        ⭐ SO THE FIX IS A NEGATIVE `marginRight`, not an alignment change. The column stays 36pt
        with its content CENTRED — the glyph sits exactly where it always did — and the negative
        margin only shortens the space the column consumes after itself, pulling the face, the
        name and the rest leftwards.

        ⚠ 8 is measured, not guessed. Menlo-Bold at 14 advances ~8.4pt a character, so "#1" is
        ~17pt inside a 36pt box and leaves ~9.6pt to its right; "#12" leaves ~5.4. Ranks past #99
        are rare — p95 across every pool is 35 entries — so 8 recovers the common case and the
        remainder is under a point either way.
      */}
      <View style={{ width: 36, alignItems: 'center', marginRight: -theme.spacing.sm }}>
        <RNText
          style={{
            fontFamily: Platform.OS === 'ios' ? 'Menlo-Bold' : 'monospace',
            fontSize: 14,
            fontWeight: '900',
            color: rankFg,
          }}
        >
          {unranked ? '—' : `#${rank}`}
        </RNText>
        {rankDelta !== 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1, marginTop: 2 }}>
            <Icon
              name={rankDelta > 0 ? 'arrowtriangle.up.fill' : 'arrowtriangle.down.fill'}
              color={rankDelta > 0 ? 'green' : 'red'}
              size={8}
            />
            <RNText
              style={{
                fontFamily: fontFamilies.bold,
                fontSize: 9,
                color: rankDelta > 0 ? theme.colors.green : theme.colors.red,
              }}
            >
              {Math.abs(rankDelta)}
            </RNText>
          </View>
        ) : null}
      </View>

      {/*
        ⭐ BETWEEN THE POSITION AND THE NAME — Ryan, 2026-09-28: *"position number, avatar, name,
        username ... just put the avatar in between the position number, username, and name."*

        ⚠ Outside the `flex: 1` block on purpose. Inside it the face would compete with the name
        for the remaining width and shrink on a long entry name; as its own fixed column the
        three parts of the row keep their order at every width.
      */}
      <LeaderboardAvatar
        userId={entry.user_id ?? null}
        name={name}
        avatarBuild={entry.avatar_build ?? null}
        avatarColour={entry.avatar_colour ?? null}
        size={40}
        rank={rank}
      />

      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text variant="cardTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
            {name}
          </Text>
          {isCurrentUser ? (
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: theme.radii.pill,
                backgroundColor: withOpacity(theme.colors.primary, 0.15),
              }}
            >
              <RNText
                style={{
                  fontFamily: fontFamilies.bold,
                  fontSize: 9,
                  color: theme.colors.primary,
                  letterSpacing: 0.5,
                }}
              >
                YOU
              </RNText>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Text variant="detail" color="slate">
            @{entry.username}
          </Text>
          <LevelPill level={entry.level} levelName={entry.level_name} />
        </View>
        {awards.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
            {awards.map((a) => (
              <AwardBadge key={a.type} award={a} />
            ))}
          </View>
        ) : null}
        <FormDots results={entry.last_five} streak={entry.current_streak} />
      </View>

      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <RNText
          style={{
            fontFamily: Platform.OS === 'ios' ? 'Menlo-Bold' : 'monospace',
            fontSize: 17,
            fontWeight: '900',
            color: theme.colors.primary,
          }}
        >
          {entry.total_points.toLocaleString()}
        </RNText>
        <Text variant="detail" color="slate">
          {entry.match_points.toLocaleString()} + {entry.bonus_points.toLocaleString()}
        </Text>
        <Text variant="detail" color="slate">
          {entry.exact_count} exact · {Math.round(entry.hit_rate)}%
        </Text>
      </View>

      <Icon name="chevron.right" color="slate" size={11} />
    </Pressable>
  );
}
