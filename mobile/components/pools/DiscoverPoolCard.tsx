import { View } from 'react-native';

import { BannerName, BrandMark, DesignBackground, ON_DESIGN_PALETTE } from './FullColour';
import { BlockShell, Divider } from './PoolListItem';
import { CompetitionRail } from '@/components/CompetitionRail';
import { Icon, Text, Pressable } from '@/components/ui';
import {
  discoverCardFacts,
  formatCountdown,
  formatSince,
  predictionStyleOf,
  PREDICTION_STYLE_LABEL,
} from '@/lib/discoverCard';
import { withLightness } from '@/lib/design/oklch';
import { getModeChip, getModeName } from '@/lib/design/poolMode';
import { cardDesign, DESIGN_EDGE, designNeedsEdge } from '@/lib/poolDesign';
import { leagueColorFor } from '@/lib/design/competition';
import type { DiscoverPool } from '@/lib/useDiscoverPools';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

type DiscoverPoolCardProps = {
  pool: DiscoverPool;
  onPress?: () => void;
  /**
   * 'hero' is the same card at the top of the pool preview — not a button, no
   * chevron, a bigger name. Preview A is "card A, grown up", so it is card A.
   */
  variant?: 'list' | 'hero';
};

// =============================================================
// A public pool, as someone deciding whether to join sees it
// =============================================================
// Card A (Ryan, 2026-10-09): the My Pools card's family — the competition down
// the side, the game as a pill, a stats strip, a footer — answering what a
// joiner needs: how many are in it, where the season is, and how long until
// picks lock.
//
// ⚠ IT WAS WORLD-CUP-ONLY UNTIL 2026-10-09, the bug the My Pools card had until
// 2026-09-05: a three-entry MODE_LABEL read with `?? 'Pool'`, so both public
// pools that day (Premier League Pick'em) wore the word "Pool" on a World Cup
// blue strip, beside a "232d" deadline that was the end of the season.
//
// ⚠ THE WEBSITE DRAWS THE SAME CARD (components/pools/DiscoverPoolCard.tsx, 2026-12-24).
//
// ⚠ AND ITS PLAYER COUNT WAS ALWAYS 0 to anyone outside the pool — see
// migration 184 and `useDiscoverPools`.
// =============================================================

export function DiscoverPoolCard({ pool, onPress, variant = 'list' }: DiscoverPoolCardProps) {
  const theme = useTheme();
  const isHero = variant === 'hero';
  const isDark = theme.mode === 'dark';
  // A pool with its own design gets card "A · Full colour" (Ryan, 2026-12-20), as on My Pools:
  // the same content in white on its main colour, the logo on a white tile. FullColour.tsx.
  const design = cardDesign(pool, leagueColorFor(pool.externalLeagueId));
  const modeLabel = getModeName(pool.predictionMode, pool.leagueMode);
  const modeChip = getModeChip(pool.predictionMode, pool.leagueMode, isDark);
  const style = predictionStyleOf(pool);
  const depth = style ? PREDICTION_STYLE_LABEL[style] : null;

  const now = new Date();
  const facts = discoverCardFacts(pool, pool.seasonClock, now);
  const countdown = formatCountdown(facts.lockAt, now);
  // Under a day, the countdown takes the amber the app uses for "picks needed",
  // lifted or deepened so it reads on the strip in either theme.
  // On a design's colour the dark theme's amber reads, whatever the app's theme; on a light design
  // (dark words) the countdown is written in the design's words, which always read there.
  const look = design?.look ?? null;
  const soonColor = look
    ? look.light
      ? look.text
      : withLightness(ON_DESIGN_PALETTE.amber, 0.82)
    : withLightness(theme.colors.amber, isDark ? 0.82 : 0.52);
  const ink = look ? look.text : theme.colors.ink;
  const labelColor = look ? look.caption : undefined;
  const dividerColor = look ? look.divider : undefined;

  const since = formatSince(pool.createdAt);
  const footer = pool.adminName ? `Run by ${pool.adminName} · since ${since}` : `Since ${since}`;

  const cardStyle = {
    backgroundColor: design ? undefined : theme.colors.surface,
    borderRadius: theme.radii.lg,
    // A light card close to the page (a white design on the light theme) gets a hairline.
    ...(design && designNeedsEdge(design.look, theme.colors.snow) ? { borderWidth: 1, borderColor: DESIGN_EDGE } : null),
    borderCurve: 'continuous' as const,
    overflow: 'hidden' as const,
    flexDirection: 'row' as const,
    ...theme.shadows.card,
  };
  const a11yLabel = `${pool.poolName}, ${modeLabel}, ${pool.memberCount} ${pool.memberCount === 1 ? 'player' : 'players'}`;

  const body = (
    <>
      {/* The competition, named down the side — as on the My Pools card. A pool with its own
          design is in its colour instead; one identity per card. */}
      {design ? (
        <DesignBackground design={design} />
      ) : (
        <CompetitionRail externalLeagueId={pool.externalLeagueId} size="default" />
      )}

      <View style={{ flex: 1 }}>
        <View style={{ padding: design ? 14 : theme.spacing.md, gap: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            {design ? <BrandMark design={design} size={34} pad={3} fallback={pool.poolName} league={pool.externalLeagueId} /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              {design ? <BannerName design={design} /> : null}
              {/* The My Pools card's name style; the preview's is bigger. */}
              <Text
                variant="cardTitle"
                numberOfLines={isHero ? 2 : 1}
                style={isHero ? { fontFamily: fontFamilies.black, fontSize: 22, lineHeight: 28, color: ink } : { color: ink }}
              >
                {pool.poolName}
              </Text>
            </View>
            {isHero ? null : (
              <Icon
                name="chevron.right"
                color="slate"
                tint={look ? look.soft : undefined}
                size={14}
                weight="semibold"
              />
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.spacing.sm }}>
            {design ? (
              <>
                <Pill label={modeLabel} background={look!.chip} color={look!.text} />
                {depth ? <Pill label={depth} background={look!.chip} color={look!.text} /> : null}
              </>
            ) : (
              <>
                <Pill label={modeLabel} background={withOpacity(modeChip.base, modeChip.tint)} color={modeChip.ink} />
                {depth ? <Pill label={depth} background={theme.colors.mist} color={theme.colors.slate} /> : null}
              </>
            )}
          </View>

          {pool.description ? (
            <Text variant="body" color="slate" numberOfLines={2} style={look ? { color: look.quiet } : undefined}>
              {pool.description}
            </Text>
          ) : null}

          {/* The same strip, blocks and dividers as the My Pools card. */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: look ? look.strip : theme.colors.snow,
              borderRadius: theme.radii.md,
              borderCurve: 'continuous',
              paddingVertical: theme.spacing.md,
              paddingHorizontal: theme.spacing.sm,
              gap: theme.spacing.xs,
            }}
          >
            <BlockShell
              value={String(pool.memberCount)}
              valueColor={ink}
              label={pool.memberCount === 1 ? 'Player' : 'Players'}
              labelColor={labelColor}
            />
            {facts.matchweek ? (
              <>
                <Divider color={dividerColor} />
                {/* A pool that starts later than the open week says so, rather
                    than implying you would be picking this weekend. */}
                <BlockShell
                  value={`${facts.matchweek.startsAt ?? facts.matchweek.current}/${facts.matchweek.total}`}
                  valueColor={ink}
                  label={facts.matchweek.startsAt != null ? 'Starts' : 'Matchweek'}
                  labelColor={labelColor}
                />
              </>
            ) : null}
            {countdown ? (
              <>
                <Divider color={dividerColor} />
                <BlockShell
                  value={countdown.text}
                  valueColor={countdown.soon ? soonColor : ink}
                  label={pool.leagueMode === 'table' ? 'Table locks' : 'Picks lock'}
                  labelColor={labelColor}
                />
              </>
            ) : null}
          </View>

          <Text variant="caption" color="slate" numberOfLines={1} style={look ? { color: look.soft } : undefined}>
            {footer}
          </Text>
        </View>
      </View>
    </>
  );

  if (isHero) {
    return (
      <View accessible accessibilityLabel={a11yLabel} style={cardStyle}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => ({ ...cardStyle, opacity: pressed ? 0.85 : 1 })}
    >
      {body}
    </Pressable>
  );
}

/** The My Pools card's chip size (PoolListItem's ModePill), so the two tabs' cards match. */
function Pill({ label, background, color }: { label: string; background: string; color: string }) {
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: background }}>
      <Text variant="detail" style={{ fontFamily: fontFamilies.bold, letterSpacing: 0.5, color }}>{label}</Text>
    </View>
  );
}
