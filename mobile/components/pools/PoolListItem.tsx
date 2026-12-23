import { Fragment } from 'react';
import { Text as RNText, View } from 'react-native';

import { CompetitionRail } from '@/components/CompetitionRail';
import {
  BannerName,
  BrandMark,
  DesignBackground,
  DesignChip,
  designPalette,
  lookPalette,
} from '@/components/pools/FullColour';
import { ClubMark, Icon, ProgressRing, Text, Pressable } from '@/components/ui';
import { getCompetitionColor, leagueColorFor } from '@/lib/design/competition';
import { getModeChip, getModeName } from '@/lib/design/poolMode';
import { isAskingForPicks, isWaitingForPicks } from '@/lib/needsPredictions';
import { lmsOut, poolCardBlocks, type PoolCardBlock } from '@/lib/poolCardBlocks';
import { cardDesign, designNeedsEdge, designText, DESIGN_EDGE, type CardDesign, type DesignLook } from '@/lib/poolDesign';
import { isPoolFinished, poolStatusDisplay } from '@/lib/poolStatus';
import { usePendingActionsOptional } from '@/lib/usePendingActions';
import { PinnedName, usePoolMenu, type CardPin } from './PoolMenu';
import type { PoolSummary } from '@/lib/useHomeData';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

// ⚠ MODE_LABEL AND MODE_GRADIENT ARE GONE, and neither was merely plainer than
// what replaced it. Both were three-entry tables keyed on `prediction_mode` —
// the World Cup's bracket modes — read with `?? 'Pool'` and
// `?? MODE_GRADIENT.full_tournament`. Every league pool therefore wore a badge
// reading the word "Pool" and a bar in the WORLD CUP'S BLUE. Measured against
// production on 2026-09-05: 17 pools, across five competitions, all wrong.
//
// The bar now carries the COMPETITION (CompetitionRail) and the mode moved to a
// coloured pill — the same two-part split the web made on 2026-08-29 and the
// home card took on 2026-09-02. This card is the last one to catch up.
//
// A pool with its own design (Customize Design) gets card "A · Full colour" (Ryan, 2026-12-20): the
// whole card in its main colour, the logo on a white tile, the banner name over the pool name, the
// SAME chips, blocks and status in white, the accent on the ring and the status mark. The website's
// AppPoolCard draws the same. Shared pieces: components/pools/FullColour.tsx.

type PoolListItemProps = {
  pool: PoolSummary;
  onPress?: () => void;
  /** The pin, from the screen that lists the card (lib/usePoolPins.ts). None: no pin, no menu row. */
  pin?: CardPin;
};

type DotColors = ReturnType<typeof useTheme>['colors'];

/**
 * Form dot colours, from the theme so light mode gets the darker shades (design system v2 step
 * 2): the fixed hex values were 1.9–2.3:1 on the card's grey strip.
 */
const FORM_COLOR = (c: DotColors): Record<string, string> => ({
  exact: c.tierExact,
  winner_gd: c.tierWinnerGd,
  winner: c.tierWinner,
  miss: c.red,
});

/**
 * A duel outcome's dot — Showdown only.
 *
 * ⚠ NOT the accuracy tiers above. A bye is drawn faint because nothing
 * happened: it is not a result and must not read as one.
 */
const DUEL_COLOR = (c: DotColors): Record<string, string> => ({
  won: c.duelWon,
  tied: c.duelTied,
  lost: c.red,
  bye: c.tierNone,
});

export function PoolListItem({ pool, onPress, pin }: PoolListItemProps) {
  const theme = useTheme();
  const pending = usePendingActionsOptional();
  // Unified per-pool notification count. Combines unread banter messages
  // with unacknowledged pending actions (badge unlocks, level ups,
  // deadline warnings) into a single "things to do for this pool" number.
  // Renders as a small red pill on the card. Displays `99+` past two
  // digits so the badge stays compact.
  const banterUnread = pool.unreadBanterCount;
  const pendingActions = pending?.poolPendingCount?.(pool.poolId) ?? 0;
  const totalCount = banterUnread + pendingActions;
  const countLabel = totalCount > 99 ? '99+' : String(totalCount);
  const design = cardDesign(pool, leagueColorFor(pool.externalLeagueId));
  // ⚠ BOTH ARGUMENTS, ALWAYS. `predictionMode` alone cannot name a league pool
  // — all four league games carry `league_pickem` and the game itself is only
  // in `leagueMode`. Passing one is what produced "Pool".
  const modeLabel = getModeName(pool.predictionMode, pool.leagueMode);
  const modeChip = getModeChip(pool.predictionMode, pool.leagueMode, theme.mode === 'dark');
  const isAdmin = pool.role === 'admin';
  // Use the canonical needsPredictions flag from useHomeData (which
  // accounts for prediction mode + empty entry lists), not a local
  // recomputation. The previous `!pool.hasSubmittedPredictions` got two
  // edge cases wrong: progressive pools where an earlier round was
  // submitted but a new one opened, AND admin-style pools where the
  // user has deleted all their entries.
  //
  // ⚠ THREE STATES, NOT TWO, since migration 185's rule reached the card. A
  // league pool whose matchweek before is still being played owes next week's
  // picks but is not chased for them: amber would be the banner's nag again,
  // and "Submitted" would be untrue. It reads as open, quietly.
  const needsPredictions = isAskingForPicks(pool);
  const waitingForPicks = isWaitingForPicks(pool);
  // Last Man Standing, knocked out of the round: "Out · matchweek 16", not "Submitted" (the picks ring
  // counts out as done). The website's `cardStatus` puts it in the same place.
  const out = lmsOut(pool);
  const outLabel = out ? (out.matchweek != null ? `Out · matchweek ${out.matchweek}` : 'Out') : null;
  // Pool lifecycle state. Once a pool is finished its footer must stop
  // reporting prediction status: "Predictions needed" (amber) is actively
  // misleading on a pool that can no longer be predicted, and "Submitted"
  // is stale trivia. Surface the pool's own state instead. Completed pools
  // only reach this card because the Pools tab shows every status — the
  // home dashboard's list is active-only.
  //
  // Label and finished-ness both come from lib/poolStatus so this card cannot
  // drift from the rest of the app. The previous hand-rolled version branched
  // on status === 'archived', a value nothing has ever written and that
  // migration 025b forbids outright.
  const isFinished = isPoolFinished(pool);
  const finishedLabel = poolStatusDisplay(pool).label;
  // The ring's colour: a design's accent, else the COMPETITION's, so the ring and the rail agree.
  // It used to take the mode gradient's second stop, which is why a Premier League ring was World
  // Cup blue.
  const accentColor = design ? design.look.mark : getCompetitionColor(pool.externalLeagueId);
  const blocks = poolCardBlocks(pool);

  // The long-press menu, shared with the Home card (components/pools/PoolMenu.tsx).
  const menu = usePoolMenu(pool, pin);
  const pinned = !!pin?.pinned;

  return (
    <>
    <Pressable
      onPress={onPress}
      onLongPress={menu.open}
      delayLongPress={350}
      style={({ pressed }) => ({
        backgroundColor: design ? undefined : theme.colors.surface,
        borderRadius: theme.radii.lg,
        // A light card close to the page (a white design on the light theme) gets a hairline.
        ...(design && designNeedsEdge(design.look, theme.colors.snow) ? { borderWidth: 1, borderColor: DESIGN_EDGE } : null),
        overflow: 'hidden',
        flexDirection: 'row',
        opacity: pressed ? 0.85 : 1,
        ...theme.shadows.card,
      })}
    >
      {design ? (
        <>
          <DesignBackground design={design} />
          <FullColourBody
            pool={pool}
            design={design}
            countLabel={totalCount > 0 ? countLabel : null}
            pinned={pinned}
            isAdmin={isAdmin}
            finishedLabel={isFinished ? finishedLabel : null}
            modeLabel={modeLabel}
            status={outLabel ? 'out' : needsPredictions ? 'needed' : waitingForPicks ? 'open' : 'submitted'}
            outLabel={outLabel}
            blocks={blocks}
          />
        </>
      ) : (
      <>
      {/* The competition, down the side (a pool with its own design is drawn above instead).

          ⚠ `default` (46px), NOT the home card's `compact` (30px). At compact's
          22px mark the three wordmark lockups — La Liga, the Bundesliga and
          Ligue 1 — resolve as a shape rather than a readable word; the home
          card accepts that because it is a 244px tile in a horizontal scroller.
          This is a FULL-WIDTH list row and is the one surface that can afford
          the readable mark, so it takes it. The width it costs is paid for
          below. */}
      <CompetitionRail externalLeagueId={pool.externalLeagueId} size="default" />

      <View style={{ flex: 1 }}>
        {/* ⚠ `md` PADDING, NOT `lg`, AND THE STRIP BELOW IS TIGHTER STILL —
            this is where the rail's extra 41px is paid back. Ryan chose to keep
            all five stats (2026-09-05), and five blocks only survive the wider
            rail if the chrome around them gives ground. Budget on a 393pt
            phone: 345 card − 46 rail − 24 padding − 16 strip padding − 4
            dividers − 32 gaps = 223, or ~45pt per block. The card it replaced
            had ~43pt, so nothing here is tighter than what shipped. */}
        <View style={{ padding: theme.spacing.md, gap: theme.spacing.md }}>
          <View style={{ gap: theme.spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              {pinned ? (
                <PinnedName name={pool.poolName} numberOfLines={1} trailing={totalCount > 0 ? <CountPill label={countLabel} /> : null} />
              ) : (
                <Text variant="cardTitle" numberOfLines={1} style={{ flex: 1 }}>
                  {pool.poolName}
                </Text>
              )}
              {!pinned && totalCount > 0 ? (
                <View
                  style={{
                    minWidth: 22,
                    height: 20,
                    paddingHorizontal: 6,
                    borderRadius: 10,
                    backgroundColor: theme.colors.dangerFill,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <RNText
                    style={{
                      fontFamily: fontFamilies.bold,
                      fontSize: 11,
                      color: theme.colors.onDanger,
                      includeFontPadding: false,
                    }}
                  >
                    {countLabel}
                  </RNText>
                </View>
              ) : null}
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.sm,
                flexWrap: 'wrap',
              }}
            >
              {isAdmin ? <Badge label="ADMIN" tone="primary" /> : null}
              {isFinished ? <Badge label={finishedLabel.toUpperCase()} tone="success" /> : null}
              <ModePill label={modeLabel} chip={modeChip} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="person.2.fill" color="slate" size={11} />
                <Text variant="detail" color="slate">
                  {pool.memberCount}
                </Text>
              </View>
            </View>
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.colors.snow,
              borderRadius: theme.radii.md,
              paddingVertical: theme.spacing.md,
              paddingHorizontal: theme.spacing.sm,
              gap: theme.spacing.xs,
            }}
          >
            {/* ⚠ THE BLOCKS ARE THE MODE'S, not a fixed five. This was Rank,
                Points, Level, Form, Picks for every pool — the World Cup's
                shape — so a Showdown card led on ACCURACY points while its
                leaderboard ranks on duel points, a Table card showed five Form
                dots for a mode with one decision a season, and a Last Man
                Standing card showed Points in a mode that has none. What each
                mode shows is decided in lib/poolCardBlocks, which mirrors the
                web's `kpiTiles` calls without copying its layout. */}
            {blocks.map((b, i) => (
              <Fragment key={`${b.kind}-${i}`}>
                {i > 0 ? <Divider /> : null}
                <Block block={b} pool={pool} accent={accentColor} />
              </Fragment>
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
            {isFinished ? (
              <>
                <Icon name="trophy.fill" color="slate" size={14} />
                <Text variant="caption" color="slate">
                  {finishedLabel} &middot; final standings
                </Text>
              </>
            ) : outLabel ? (
              <>
                <Icon name="xmark.circle.fill" color="slate" size={14} />
                <Text variant="caption" color="slate">
                  {outLabel}
                </Text>
              </>
            ) : needsPredictions ? (
              <>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: theme.colors.amber,
                  }}
                />
                {/* `amberText`, not `amber`: a fill colour as small text is 2.15:1 on white. The
                    website's card makes the same change (design review Decision 22). */}
                <Text variant="caption" color="amberText">
                  Predictions needed
                </Text>
              </>
            ) : waitingForPicks ? (
              <>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: theme.colors.slate,
                  }}
                />
                <Text variant="caption" color="slate">
                  Picks open
                </Text>
              </>
            ) : (
              <>
                <Icon name="checkmark.circle.fill" color="green" size={14} />
                <Text variant="caption" color="slate">
                  Submitted
                </Text>
              </>
            )}
          </View>
        </View>
      </View>
      </>
      )}
    </Pressable>
    {menu.sheet}
    </>
  );
}

/**
 * Card "A · Full colour": the same name, chips, blocks and status as the plain card, in white on
 * the pool's own colour. The parent decides every value (status, labels, blocks); this only draws.
 */
function FullColourBody({
  pool,
  design,
  countLabel,
  pinned,
  isAdmin,
  finishedLabel,
  modeLabel,
  status,
  outLabel,
  blocks,
}: {
  pool: PoolSummary;
  design: CardDesign;
  countLabel: string | null;
  pinned: boolean;
  isAdmin: boolean;
  finishedLabel: string | null;
  modeLabel: string;
  status: 'out' | 'needed' | 'open' | 'submitted';
  /** "Out · matchweek 16" when `status` is out. */
  outLabel: string | null;
  blocks: PoolCardBlock[];
}) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, padding: 14, gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <BrandMark design={design} size={34} pad={3} fallback={pool.poolName} league={pool.externalLeagueId} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <BannerName design={design} />
          {pinned ? (
            // The count moves beside the pin, in the corner (PoolMenu.tsx).
            <View style={{ flexDirection: 'row' }}>
              <PinnedName
                name={pool.poolName}
                numberOfLines={1}
                color={design.look.text}
                look={design.look}
                trailing={countLabel ? <CountPill label={countLabel} /> : null}
              />
            </View>
          ) : (
            <Text variant="cardTitle" numberOfLines={1} style={{ color: design.look.text }}>
              {pool.poolName}
            </Text>
          )}
        </View>
        {!pinned && countLabel ? (
          <View
            style={{
              minWidth: 22,
              height: 20,
              paddingHorizontal: 6,
              borderRadius: 10,
              backgroundColor: theme.colors.dangerFill,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RNText
              style={{
                fontFamily: fontFamilies.bold,
                fontSize: 11,
                color: theme.colors.onDanger,
                includeFontPadding: false,
              }}
            >
              {countLabel}
            </RNText>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
        {isAdmin ? <DesignChip label="ADMIN" design={design} /> : null}
        {finishedLabel ? <DesignChip label={finishedLabel.toUpperCase()} design={design} /> : null}
        <DesignChip label={modeLabel} design={design} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="person.2.fill" size={11} tint={designText(design.look, 0.75)} />
          <Text variant="detail" style={{ color: designText(design.look, 0.75) }}>
            {pool.memberCount}
          </Text>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: design.look.strip,
          borderRadius: theme.radii.md,
          paddingVertical: theme.spacing.md,
          paddingHorizontal: theme.spacing.sm,
          gap: theme.spacing.xs,
        }}
      >
        {blocks.map((b, i) => (
          <Fragment key={`${b.kind}-${i}`}>
            {i > 0 ? <Divider color={design.look.divider} /> : null}
            <Block block={b} pool={pool} accent={design.look.mark} look={design.look} />
          </Fragment>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
        {finishedLabel ? (
          <>
            <Icon name="trophy.fill" size={14} tint={design.look.quiet} />
            <Text variant="caption" style={{ color: design.look.quiet }}>
              {finishedLabel} &middot; final standings
            </Text>
          </>
        ) : status === 'out' ? (
          <>
            <Icon name="xmark.circle.fill" size={14} tint={design.look.quiet} />
            <Text variant="caption" style={{ color: design.look.quiet }}>
              {outLabel}
            </Text>
          </>
        ) : status === 'needed' ? (
          <>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: design.look.due ?? designPalette(design).amber }} />
            <Text variant="caption" style={{ color: design.look.text }}>
              Predictions needed
            </Text>
          </>
        ) : status === 'open' ? (
          <>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: design.look.mark }} />
            <Text variant="caption" style={{ color: design.look.quiet }}>
              Picks open
            </Text>
          </>
        ) : (
          <>
            <Icon name="checkmark.circle.fill" size={14} tint={design.look.mark} />
            <Text variant="caption" style={{ color: design.look.quiet }}>
              Submitted
            </Text>
          </>
        )}
      </View>
    </View>
  );
}

/**
 * One block of the strip, whatever kind it is.
 *
 * ⚠ THE MONO FONT IS LOAD-BEARING at this width. Every value is a number or a
 * short token in a ~45pt column, and proportional digits made a 4-digit total
 * wider than a 4-digit one beside it, so the row's columns visibly disagreed.
 */
function Block({
  block,
  pool,
  accent,
  look = null,
}: {
  block: PoolCardBlock;
  pool: PoolSummary;
  accent: string;
  /** On a full-colour card: values and captions in the design's words, its theme's dots. */
  look?: DesignLook | null;
}) {
  const theme = useTheme();
  const strong = look ? look.text : theme.colors.ink;
  const weak = look ? look.muted : theme.colors.slate;
  const labelColor = look ? look.caption : undefined;

  if (block.kind === 'rank') {
    return (
      <BlockShell
        value={block.show ? `#${block.rank}` : '—'}
        valueColor={block.show ? strong : weak}
        label={block.show ? `of ${block.totalEntries.toLocaleString()}` : 'Rank'}
        labelColor={labelColor}
      />
    );
  }

  if (block.kind === 'dots') {
    return (
      <View style={{ flex: 1, alignItems: 'center', gap: theme.spacing.xs }}>
        <FormSparkline results={block.dots} palette={block.palette} look={look} />
        <Text variant="detail" color="slate" numberOfLines={1} style={labelColor ? { color: labelColor } : undefined}>
          {block.label}
        </Text>
      </View>
    );
  }

  if (block.kind === 'club') {
    // Last Man Standing: the club you are backing, as its crest (Ryan, 2026-12-23). A club with no crest
    // in the feed shows its name instead.
    if (!block.crest) {
      return <BlockShell value={block.name} valueColor={strong} label="Club" labelColor={labelColor} />;
    }
    return (
      <View style={{ flex: 1, alignItems: 'center', gap: theme.spacing.xs }}>
        <ClubMark url={block.crest} size={18} role="alone" name={block.name} />
        <Text variant="detail" color="slate" numberOfLines={1} style={labelColor ? { color: labelColor } : undefined}>
          {block.label}
        </Text>
      </View>
    );
  }

  if (block.kind === 'pick') {
    // In the round with no club yet: an empty ring in amber, where the crest will go.
    const amber = look ? (look.due ?? '#FBBF24') : theme.colors.amber;
    return (
      <View style={{ flex: 1, alignItems: 'center', gap: theme.spacing.xs }}>
        <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2.5, borderColor: amber }} />
        <Text variant="detail" color="slate" numberOfLines={1} style={labelColor ? { color: labelColor } : undefined}>
          {block.label}
        </Text>
      </View>
    );
  }

  if (block.kind === 'ring') {
    return (
      <View style={{ flex: 1, alignItems: 'center', gap: theme.spacing.xs }}>
        {/* ⚠ AN ARC, NOT A BORDER. What this replaced drew a full circle whose
            BORDER COLOUR changed across three states with the count inside, so
            3 of 10 and 9 of 10 rendered identically. It also had no idea about
            `isSingleDecision`, so a Predict-the-Table or Last Man Standing pool
            — one decision for the whole season — showed a bogus fraction.
            Shared with the home card so the two cannot say different things
            about the same number. */}
        <ProgressRing
          completed={pool.predictionsCompleted}
          total={pool.predictionsTotal}
          singleDecision={pool.isSingleDecision}
          accent={accent}
          size={22}
          stroke={2.5}
          onDesign={!!look}
          track={look?.ringTrack}
          labelColor={look?.text}
        />
        <Text variant="detail" color="slate" numberOfLines={1} style={labelColor ? { color: labelColor } : undefined}>
          {block.label}
        </Text>
      </View>
    );
  }

  return (
    <BlockShell
      value={block.value}
      valueColor={block.muted ? weak : strong}
      label={block.sub ?? block.label}
      labelColor={labelColor}
      icon={block.icon}
    />
  );
}

/**
 * The two stacked lines every non-graphical block is.
 *
 * Exported for the Discover card, so a public pool's stats strip and your own
 * pool's strip are the same strip.
 */
export function BlockShell({
  value,
  valueColor,
  label,
  labelColor,
  icon,
}: {
  value: string;
  valueColor: string;
  label: string;
  /** A small icon before the figure: the trophy beside Last Man Standing's rounds won. */
  icon?: 'trophy';
  /** A full-colour card's caption white; otherwise the theme's slate. */
  labelColor?: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: theme.spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        {icon === 'trophy' ? <Icon name="trophy.fill" size={11} tint={valueColor} /> : null}
        <RNText
          numberOfLines={1}
          style={{
            fontFamily: fontFamilies.num,
            fontSize: 13,
            color: valueColor,
          }}
        >
          {value}
        </RNText>
      </View>
      <Text variant="detail" color="slate" numberOfLines={1} style={labelColor ? { color: labelColor } : undefined}>
        {label}
      </Text>
    </View>
  );
}

export function Divider({ color }: { color?: string } = {}) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: theme.borders.thin,
        alignSelf: 'stretch',
        backgroundColor: color ?? withOpacity(theme.colors.silver, 0.25),
      }}
    />
  );
}

/**
 * Five dots — of whichever kind this mode produces.
 *
 * ⚠ TWO PALETTES, AND THEY MUST NOT BE ONE. Accuracy grades how close a
 * scoreline was (exact / winner+GD / winner / miss); a duel is won, tied or
 * lost. Painting a duel in the accuracy colours would say the two strips mean
 * the same thing, and gold — the top accuracy tier — would land on a draw.
 */
function FormSparkline({
  results,
  palette,
  look = null,
}: {
  results: string[];
  palette: 'form' | 'duel';
  look?: DesignLook | null;
}) {
  const theme = useTheme();
  // On a full-colour card the dots take the DARK theme's shades whatever the app's theme — or the
  // light theme's darker ones on a light design (dark words).
  const colors = look ? lookPalette(look) : theme.colors;
  const paint = palette === 'duel' ? DUEL_COLOR(colors) : FORM_COLOR(colors);
  const empty = look ? look.emptyDot : theme.colors.mist;
  return (
    <View style={{ flexDirection: 'row', gap: 3, alignItems: 'center', height: 18 }}>
      {Array.from({ length: 5 }).map((_, i) => {
        const r = results[i];
        return (
          <View
            key={i}
            style={{
              width: 7,
              height: 7,
              borderRadius: 3.5,
              backgroundColor: (r ? paint[r] : undefined) ?? empty,
            }}
          />
        );
      })}
    </View>
  );
}

/**
 * The pool's game, in the game's own colour.
 *
 * ⚠ THIS IS THE ONLY PLACE THE MODE IS COLOURED, now that the rail carries the
 * competition — so telling a Showdown pool from a Last Man Standing one at a
 * glance depends entirely on it. Colours and treatment both mirror the web's
 * `.mode-pill`; see lib/design/poolMode.
 */
function ModePill({
  label,
  chip,
}: {
  label: string;
  chip: { base: string; ink: string; tint: number };
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 2,
        borderRadius: theme.radii.pill,
        backgroundColor: withOpacity(chip.base, chip.tint),
      }}
    >
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: 10,
          color: chip.ink,
          letterSpacing: 0.5,
        }}
      >
        {label}
      </RNText>
    </View>
  );
}

function Badge({ label, tone }: { label: string; tone: 'primary' | 'success' }) {
  const theme = useTheme();
  const bg =
    tone === 'primary'
      ? withOpacity(theme.colors.primary, 0.12)
      : withOpacity(theme.colors.green, 0.14);
  // `greenText`, not `green` (colour fixes, 2026-12-16): green on its own tint was 2.0:1 in light.
  const fg = tone === 'primary' ? theme.colors.primary : theme.colors.greenText;
  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 2,
        borderRadius: theme.radii.pill,
        backgroundColor: bg,
      }}
    >
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: 10,
          color: fg,
          letterSpacing: 0.5,
        }}
      >
        {label}
      </RNText>
    </View>
  );
}

/** The unread count, as the card's corner draws it beside the pin. */
function CountPill({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        minWidth: 22,
        height: 20,
        paddingHorizontal: 6,
        borderRadius: 10,
        backgroundColor: theme.colors.dangerFill,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: 11,
          color: theme.colors.onDanger,
          includeFontPadding: false,
        }}
      >
        {label}
      </RNText>
    </View>
  );
}
