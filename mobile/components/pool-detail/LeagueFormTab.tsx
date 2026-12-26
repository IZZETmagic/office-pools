import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Text as RNText, View, type TextProps } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { Card, ClubMark, Icon, Pressable, Text } from '@/components/ui';
import type { LeagueLeaderboardEntry } from '@/lib/api';
import {
  formMoved,
  pct,
  tally,
  type DuelResult,
  type FormFixture,
  type FormWeek,
  type LeagueForm,
  type PickResult,
  type PickSide,
  type SideFilter,
} from '@/lib/leagueForm';
import { trophyArt, type FormTrophies, type FormTrophy } from '@/lib/leagueTrophies';
import { ordinal } from '@/lib/ordinal';
import { useTournamentMatches } from '@/lib/TournamentMatchesProvider';
import { useFormWeek, useLeagueForm } from '@/lib/useLeagueForm';
import { fontFamilies, tints, useTheme, withOpacity, type ColorToken, type TextSize, type Theme } from '@/theme';

import { BadgeDetailSheet, UNWON, type BadgeDetailSheetHandle } from './BadgeDetailSheet';
import { EntrySelector } from './EntrySelector';

// =============================================================
// FORM: a league pool's season, for one member (Pick'em and Showdown)
// =============================================================
// The website's tab (`components/pools/form/LeagueFormTab.tsx`), in the app's parts and in the same
// order as its phone view: Last 5 · Season · Weekly points · Where you've sat · Every pick · You and the
// pool · Trophies. The counting is shared (`lib/leagueForm.ts`); every number is worked out in the database.
//
// ⚠ LABELS AND VALUES, NO SENTENCES (Ryan, 2026-12-20).
//
// ⚠ A MISS IS GREY HERE, NOT RED. The form dots elsewhere show five results; this shows a season, and
// most of anybody's season is misses. A wall of red is the one thing this card must not be.
//
// ⚠ NOTHING IN HERE SCROLLS SIDEWAYS. A full season's bars and squares shrink to fit instead, because on
// Android the pool's tab swipe takes a sideways drag first.
// =============================================================

type Props = {
  poolId: string;
  /** The pool's leaderboard rows: they say which entries are yours, and tell this tab when to re-read. */
  entries: LeagueLeaderboardEntry[];
  currentUserId: string | null;
  /** The pool's competition, so another league's goals do not re-read this one. */
  competition: string | null;
  /** Is this the tab on screen? It stays mounted behind the others. */
  visible: boolean;
};

export function LeagueFormTab({ poolId, entries, currentUserId, competition, visible }: Props) {
  const theme = useTheme();
  const { matches } = useTournamentMatches();
  const mine = useMemo(
    () =>
      entries
        .filter((e) => e.user_id === currentUserId)
        .sort((a, b) => a.entry_number - b.entry_number)
        .map((e) => ({ entryId: e.entry_id, entryName: e.entry_name, entryNumber: e.entry_number })),
    [entries, currentUserId],
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const entryId = mine.find((e) => e.entryId === chosen)?.entryId ?? mine[0]?.entryId ?? null;

  const moved = useMemo(
    () =>
      formMoved(
        // The leaderboard's number: picks, plus Showdown's duel points beside them.
        entries.map((e) => ({
          scored_total_points: e.total_points + (e.duel_points ?? 0),
          current_rank: e.current_rank,
        })),
        matches
          .filter((m) => competition !== null && m.competition === competition)
          .map((m) => ({ status: m.status, home_score_ft: m.homeScoreFt, away_score_ft: m.awayScoreFt })),
      ),
    [entries, matches, competition],
  );

  const { data, error, refresh } = useLeagueForm(poolId, entryId, moved, visible);
  const form = data?.form;
  const [matchweek, setMatchweek] = useState<number | null>(null);
  const live = form?.weeks.find((w) => w.matchweek === matchweek)?.live ?? false;
  const week = useFormWeek(poolId, entryId, matchweek, live);

  // The extra room at the foot keeps the last card's numbers clear of the Banter button.
  const pad = { padding: theme.spacing.lg, paddingBottom: theme.spacing.xxxl, gap: theme.spacing.md };

  if (!entryId) return <Message text="No entry in this pool" />;
  if (!form) {
    // ⚠ Only a failed FIRST read says so. A failed re-read keeps the last good numbers on screen.
    return error ? (
      <View style={pad}>
        <Card padding="lg" bordered>
          <Retry text="Couldn’t load your form." onPress={() => void refresh()} />
        </Card>
      </View>
    ) : (
      <View style={{ paddingVertical: theme.spacing.xxxl, alignItems: 'center' }}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }
  return (
    <View style={pad}>
      {mine.length > 1 ? (
        <EntrySelector
          entries={mine}
          activeId={entryId}
          onChange={(id) => {
            setChosen(id);
            setMatchweek(null);
          }}
        />
      ) : null}
      {form.weeks.length === 0 ? (
        <Message text="No matchweeks yet" />
      ) : (
        <FormCards
          // Another entry starts from its own newest week, not the bar tapped on the last one.
          key={entryId}
          form={form}
          trophies={data?.trophies ?? null}
          openWeek={matchweek}
          fixtures={week.data ?? null}
          failed={week.isError && !week.data}
          onOpen={setMatchweek}
          onRetry={week.refetch}
        />
      )}
    </View>
  );
}

/** The week that is open, and its matches once they have loaded. */
type OpenWeek = {
  openWeek: number | null;
  fixtures: FormFixture[] | null;
  failed: boolean;
  onOpen: (matchweek: number | null) => void;
  onRetry: () => void;
};

/** ⚠ MEMOISED: the tab above it hears every live minute and every tab change, and these hear neither. */
const FormCards = memo(function FormCards({
  form,
  trophies,
  ...open
}: { form: LeagueForm; trophies: FormTrophies | null } & OpenWeek) {
  return (
    <>
      <LastFiveCard form={form} />
      <SeasonCard form={form} />
      <PointsCard form={form} />
      <RankCard form={form} />
      <EveryPickCard form={form} {...open} />
      {form.crowd ? <CrowdCard crowd={form.crowd} /> : null}
      {trophies ? (
        <TrophiesCard {...trophies} />
      ) : (
        <FormCard title="Trophies">
          <T size={13} face="medium" color="slate">
            Couldn’t load your trophies.
          </T>
        </FormCard>
      )}
    </>
  );
});

// ---------------------------------------------------------------- pieces

type TProps = Omit<TextProps, 'style'> & {
  size: TextSize | 32;
  face?: keyof typeof fontFamilies;
  color?: ColorToken;
  align?: 'left' | 'center' | 'right';
  style?: TextProps['style'];
};

/** Text at a size on the scale. Numbers pass `face="num"`. */
function T({ size, face = 'semibold', color = 'ink', align, style, ...rest }: TProps) {
  const theme = useTheme();
  return (
    <RNText
      {...rest}
      style={[
        { fontFamily: fontFamilies[face], fontSize: size, color: theme.colors[color], textAlign: align },
        style,
      ]}
    />
  );
}

/** Nobody to finish ahead of, or to be compared with. */
const alone = (form: LeagueForm) => form.field < 2;

const fmt = (n: number) => n.toLocaleString();

function Message({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={{ padding: theme.spacing.xxxl }}>
      <Text variant="body" color="slate" align="center">
        {text}
      </Text>
    </View>
  );
}

function Retry({ text, onPress }: { text: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md }}>
      <T size={13} face="medium" color="slate" style={{ flexShrink: 1 }}>
        {text}
      </T>
      <Pressable onPress={onPress} accessibilityRole="button" hitSlop={theme.spacing.md}>
        <T size={13} face="bold" color="primaryText">
          Try again
        </T>
      </Pressable>
    </View>
  );
}

/** The button that opens a long card out, and closes it again. */
function ShowAll({ all, label, onPress }: { all: boolean; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        marginTop: theme.spacing.lg,
        alignItems: 'center',
        paddingVertical: theme.spacing.md,
        borderRadius: theme.radii.sm,
        backgroundColor: theme.colors.mist,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <T size={13} face="bold">
        {all ? 'Show fewer' : label}
      </T>
    </Pressable>
  );
}

/** "MW 17", with the live dot while that week is still being played. */
function WeekName({ week, size, face, color }: { week: FormWeek } & Pick<TProps, 'size' | 'face' | 'color'>) {
  const theme = useTheme();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}
      accessible
      accessibilityLabel={`Matchweek ${week.matchweek}${week.live ? ', in play' : ''}`}
    >
      <T size={size} face={face} color={color} numberOfLines={1}>
        MW {week.matchweek}
      </T>
      {week.live ? (
        <View
          style={{
            width: theme.spacing.xsPlus,
            height: theme.spacing.xsPlus,
            borderRadius: theme.radii.pill,
            backgroundColor: theme.colors.red,
          }}
        />
      ) : null}
    </View>
  );
}

function FormCard({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Card padding="lg" bordered>
      <View
        style={{
          flexDirection: 'row',
          // A narrow phone drops the aside under the title instead of cutting either short.
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          columnGap: theme.spacing.md,
          rowGap: theme.spacing.xs,
          marginBottom: theme.spacing.md,
        }}
      >
        <Text variant="cardTitle" accessibilityRole="header">
          {title}
        </Text>
        {typeof aside === 'string' ? (
          <T size={13} color="slate">
            {aside}
          </T>
        ) : aside ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.smPlus }}>{aside}</View>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

function Tile({ value, label, gold = false }: { value: string; label: string; gold?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        borderRadius: theme.radii.sm,
        backgroundColor: theme.colors.mist,
        padding: theme.spacing.md,
        gap: theme.spacing.xxs,
      }}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <T size={18} face="num" color={gold ? 'goldText' : 'ink'} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </T>
      <T size={12} face="medium" color="slate">
        {label}
      </T>
    </View>
  );
}

const duelColour = (theme: Theme, r: DuelResult) =>
  ({
    won: theme.colors.duelWon,
    tied: theme.colors.duelTied,
    lost: theme.colors.red,
    bye: theme.colors.tierNone,
    live: theme.colors.tierNone,
  })[r];
const DUEL_TEXT: Record<DuelResult, ColorToken> = {
  won: 'greenText',
  tied: 'amberText',
  lost: 'redText',
  bye: 'slate',
  live: 'slate',
};
const DUEL_LETTER: Record<DuelResult, string> = { won: 'W', tied: 'D', lost: 'L', bye: 'Bye', live: 'Live' };
const DUEL_WORD: Record<DuelResult, string> = { won: 'Beat', tied: 'Drew with', lost: 'Lost to', bye: 'Bye', live: 'Playing' };

// ---------------------------------------------------------------- 1. Last 5

function LastFiveCard({ form }: { form: LeagueForm }) {
  const theme = useTheme();
  const weeks = form.weeks.slice(-5);
  const points = weeks.reduce((sum, w) => sum + w.points, 0);
  return (
    <FormCard title="Last 5" aside={form.rank && !alone(form) ? `${ordinal(form.rank)} of ${form.field}` : null}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm }}>
        <T size={32} face="num">
          {fmt(points)}
        </T>
        <T size={13} color="slate">
          points
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: theme.spacing.xsPlus, marginTop: theme.spacing.md }}>
        {weeks.map((w) => {
          const duel = form.mode === 'showdown' ? w.duel : null;
          const placed = !duel && !alone(form);
          // Gold is for a week won, so not while it is still being played.
          const top = placed && w.finish === 1 && !w.live;
          const one = tally([w]);
          return (
            <View
              key={w.matchweek}
              style={{
                flex: 1,
                alignItems: 'center',
                gap: theme.spacing.xs,
                borderRadius: theme.radii.sm,
                paddingVertical: theme.spacing.smPlus,
                paddingHorizontal: theme.spacing.xxs,
                backgroundColor: duel
                  ? withOpacity(duelColour(theme, duel.result), tints.soft)
                  : top
                    ? withOpacity(theme.colors.accent, tints.medium)
                    : theme.colors.mist,
              }}
            >
              <T
                size={16}
                face="num"
                align="center"
                color={top ? 'goldText' : 'ink'}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ alignSelf: 'stretch' }}
              >
                {placed ? (w.finish ? ordinal(w.finish) : '–') : fmt(w.points)}
              </T>
              {duel ? (
                <T size={12} face="bold" color={DUEL_TEXT[duel.result]}>
                  {DUEL_LETTER[duel.result]}
                </T>
              ) : (
                <T size={12} face="numRegular" color="slate">
                  {placed ? fmt(w.points) : one.made ? `${one.right}/${one.made}` : '–'}
                </T>
              )}
              <WeekName week={w} size={11} color="slate" />
            </View>
          );
        })}
      </View>
    </FormCard>
  );
}

// ---------------------------------------------------------------- 2. Season

function SeasonCard({ form }: { form: LeagueForm }) {
  const theme = useTheme();
  const all = tally(form.weeks);
  const rate = pct(all.right, all.made);
  // Three each, and nothing the cards below already say: "Every pick" carries the count for Showdown.
  const tiles =
    form.mode === 'showdown'
      ? [
          { value: fmt(form.season.total), label: 'Total' },
          { value: fmt(form.season.picks), label: 'Picks' },
          { value: fmt(form.season.duels), label: `Duels ${duelRecord(form.weeks)}` },
        ]
      : [
          { value: fmt(form.season.total), label: 'Total' },
          form.depth === 'results'
            ? { value: `${all.right}/${all.made}`, label: 'Right' }
            : { value: String(all.exact), label: 'Exact scores' },
          { value: rate == null ? '–' : `${rate}%`, label: 'Hit rate' },
        ];
  return (
    <FormCard title="Season" aside={`${form.weeks.length} of ${form.totalWeeks} weeks`}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {tiles.map((t) => (
          <Tile key={t.label} {...t} />
        ))}
      </View>
    </FormCard>
  );
}

function duelRecord(weeks: FormWeek[]): string {
  const n = (r: DuelResult) => weeks.filter((w) => w.duel?.result === r).length;
  return [n('won'), n('tied'), n('lost')].join('–');
}

// ---------------------------------------------------------------- 3. Weekly points

const CHART_HEIGHT = 112;
const POOL_LINE = 3;

function PointsCard({ form }: { form: LeagueForm }) {
  const theme = useTheme();
  const last = form.weeks.length - 1;
  const [picked, setPicked] = useState<number | null>(null);
  const at = picked ?? last;
  const week = form.weeks[at];
  if (!week) return null;
  const top = Math.max(1, ...form.weeks.flatMap((w) => [w.points, w.poolPoints]));
  const roomy = form.weeks.length <= 14;
  const showdown = form.mode === 'showdown';
  const solo = alone(form);
  return (
    <FormCard
      title="Weekly points"
      aside={
        <>
          <WeekName week={week} size={13} />
          <T size={13} color="primaryText">
            You {fmt(week.points)}
          </T>
          {solo ? null : (
            <T size={13} color="goldText">
              Pool {fmt(week.poolPoints)}
            </T>
          )}
        </>
      }
    >
      <View style={{ flexDirection: 'row' }}>
        {form.weeks.map((w, i) => (
          <Pressable
            key={w.matchweek}
            onPress={() => setPicked(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: i === at }}
            accessibilityLabel={`Matchweek ${w.matchweek}: you ${w.points}${solo ? '' : `, pool ${w.poolPoints}`}`}
            // The gap between bars is padding inside each one, so a tap between two still lands on a week.
            style={{ flex: 1, maxWidth: 44, paddingHorizontal: roomy ? 2 : 1, alignItems: 'center', gap: theme.spacing.xsPlus }}
          >
            <View style={{ height: CHART_HEIGHT, alignSelf: 'stretch' }}>
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: Math.max(2, (w.points / top) * CHART_HEIGHT),
                  borderTopLeftRadius: roomy ? theme.radii.tiny : 1,
                  borderTopRightRadius: roomy ? theme.radii.tiny : 1,
                  backgroundColor: theme.colors.primaryFill,
                  opacity: i === at ? 1 : 0.45,
                }}
              />
              {solo ? null : (
                <View
                  style={{
                    position: 'absolute',
                    left: -1,
                    right: -1,
                    bottom: (w.poolPoints / top) * CHART_HEIGHT - POOL_LINE / 2,
                    height: POOL_LINE,
                    borderRadius: theme.radii.pill,
                    backgroundColor: theme.colors.accent,
                  }}
                />
              )}
            </View>
            {showdown && w.duel ? (
              roomy ? (
                <View
                  style={{
                    alignSelf: 'stretch',
                    height: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: theme.radii.xs,
                    backgroundColor: withOpacity(duelColour(theme, w.duel.result), tints.soft),
                  }}
                >
                  <T size={11} face="bold" color={DUEL_TEXT[w.duel.result]}>
                    {w.duel.result === 'bye' || w.duel.result === 'live' ? '–' : DUEL_LETTER[w.duel.result]}
                  </T>
                </View>
              ) : (
                <View
                  style={{
                    width: theme.spacing.xsPlus,
                    height: theme.spacing.xsPlus,
                    borderRadius: theme.radii.pill,
                    backgroundColor: duelColour(theme, w.duel.result),
                  }}
                />
              )
            ) : null}
            {/* Wider than a thin column on purpose: a full season labels every fifth week, and "25" must
                not wrap or be cut to its bar's width. */}
            <View style={{ width: 24, marginHorizontal: -12, alignItems: 'center' }}>
              <T size={10} face="numRegular" color={i === at ? 'ink' : 'slate'} numberOfLines={1}>
                {roomy || i === 0 || i === last || (w.matchweek % 5 === 0 && last - i > 2 && i > 2) ? w.matchweek : ' '}
              </T>
            </View>
          </Pressable>
        ))}
      </View>
    </FormCard>
  );
}

// ---------------------------------------------------------------- 4. Where you've sat

const RANK_HEIGHT = 96;
/** Room at every edge for the line's round ends and the dot on the last week. */
const RANK_INSET = 8;

function RankCard({ form }: { form: LeagueForm }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const weeks = form.weeks.filter((w): w is FormWeek & { rank: number } => w.rank != null);
  if (weeks.length < 2) return null;
  const best = Math.min(...weeks.map((w) => w.rank));
  const now = weeks[weeks.length - 1];
  // Somebody can leave, so an old place can be lower than today's last.
  const last = Math.max(form.field, ...weeks.map((w) => w.rank));
  if (last < 2) return null;
  const x = (i: number) => RANK_INSET + (i / (weeks.length - 1)) * (width - RANK_INSET * 2);
  const y = (r: number) => RANK_INSET + ((r - 1) / (last - 1)) * (RANK_HEIGHT - RANK_INSET * 2);
  return (
    <FormCard
      title="Where you’ve sat"
      aside={
        <>
          <T size={13} color="slate">
            Best {ordinal(best)}
          </T>
          <T size={13} color="primaryText">
            Now {ordinal(now.rank)}
          </T>
        </>
      }
    >
      <View
        style={{ flexDirection: 'row', gap: theme.spacing.sm }}
        accessible
        accessibilityLabel={weeks.map((w) => `Matchweek ${w.matchweek}: ${ordinal(w.rank)}`).join('. ')}
      >
        <View style={{ width: 28, height: RANK_HEIGHT, justifyContent: 'space-between' }}>
          <T size={11} color="slate">
            1st
          </T>
          <T size={11} color="slate">
            {ordinal(last)}
          </T>
        </View>
        <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 ? (
            <Svg width={width} height={RANK_HEIGHT}>
              {[1, last].map((r) => (
                <Line key={r} x1={0} x2={width} y1={y(r)} y2={y(r)} stroke={theme.colors.silver} strokeWidth={1} />
              ))}
              <Polyline
                points={weeks.map((w, i) => `${x(i)},${y(w.rank)}`).join(' ')}
                fill="none"
                stroke={theme.colors.primary}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <Circle
                cx={x(weeks.length - 1)}
                cy={y(now.rank)}
                r={5}
                fill={theme.colors.primaryFill}
                stroke={theme.colors.surface}
                strokeWidth={2}
              />
            </Svg>
          ) : (
            <View style={{ height: RANK_HEIGHT }} />
          )}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={11} color="slate">
              MW {weeks[0].matchweek}
            </T>
            <T size={11} color="slate">
              MW {now.matchweek}
            </T>
          </View>
        </View>
      </View>
    </FormCard>
  );
}

// ---------------------------------------------------------------- 5. Every pick

/** How many weeks "Every pick" opens with. A full season is 38 rows. */
const RECENT_WEEKS = 5;

const SIDES: { key: SideFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'home', label: 'Home' },
  { key: 'draw', label: 'Draw' },
  { key: 'away', label: 'Away' },
];

function squareStyle(theme: Theme, r: PickResult) {
  switch (r) {
    case 'exact':
      return { backgroundColor: theme.colors.tierExact };
    case 'winner_gd':
      return { backgroundColor: theme.colors.tierWinnerGd };
    case 'winner':
      return { backgroundColor: theme.colors.tierWinner };
    case 'miss':
      return { backgroundColor: withOpacity(theme.colors.slate, tints.strong) };
    case 'no_pick':
      return { borderWidth: 1, borderStyle: 'dashed' as const, borderColor: theme.colors.tierNone };
    case 'pending':
      return { borderWidth: 1, borderColor: theme.colors.tierNone };
  }
}

function EveryPickCard({ form, openWeek, fixtures, failed, onOpen, onRetry }: { form: LeagueForm } & OpenWeek) {
  const theme = useTheme();
  const [side, setSide] = useState<SideFilter>('all');
  const [all, setAll] = useState(false);
  const newest = [...form.weeks].reverse();
  const shown = all ? newest : newest.slice(0, RECENT_WEEKS);
  // The same squares across on every row, so they line up and shrink to fit. Ten, or a longer week's own
  // number up to twelve; a week with more than that (18 has happened) runs onto a second line.
  const across = Math.max(10, ...form.weeks.map((w) => w.squares.length).filter((n) => n <= 12));
  const count = tally(form.weeks, side);
  const rate = pct(count.right, count.made);
  const legend: [PickResult, string][] =
    form.depth === 'results'
      ? [['winner', 'Right'], ['miss', 'Miss'], ['no_pick', 'No pick']]
      : [['exact', 'Exact'], ['winner_gd', 'W+GD'], ['winner', 'Winner'], ['miss', 'Miss'], ['no_pick', 'No pick']];
  if (form.weeks.some((w) => w.squares.some((s) => s.result === 'pending'))) legend.push(['pending', 'To play']);
  return (
    <FormCard
      title="Every pick"
      aside={
        <>
          <T size={13} color="slate">
            {count.right} of {count.made} right
          </T>
          {rate == null ? null : (
            <T size={13} color="primaryText">
              {rate}%
            </T>
          )}
        </>
      }
    >
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {SIDES.map((s) => {
          const on = side === s.key;
          return (
            <Pressable
              key={s.key}
              onPress={() => setSide(s.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => ({
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                borderRadius: theme.radii.pill,
                backgroundColor: on ? theme.colors.primaryFill : theme.colors.mist,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <T size={13} face="bold" color={on ? 'onPrimary' : 'slate'}>
                {s.label}
              </T>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: theme.spacing.sm }}>
        {shown.map((w, i) => {
          const isOpen = openWeek === w.matchweek;
          const one = tally([w]);
          return (
            <View
              key={w.matchweek}
              style={i === 0 ? null : { borderTopWidth: theme.borders.thin, borderTopColor: theme.colors.mist }}
            >
              <Pressable
                onPress={() => onOpen(isOpen ? null : w.matchweek)}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={`Matchweek ${w.matchweek}${w.live ? ', in play' : ''}: ${one.right} of ${one.made} right, ${w.points} points`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.sm,
                  paddingVertical: theme.spacing.smPlus,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <View style={{ width: 52 }}>
                  <WeekName week={w} size={12} face="bold" color="slate" />
                </View>
                <Squares week={w} across={across} side={side} />
                <T size={14} face="num" align="right" numberOfLines={1} style={{ width: 44 }}>
                  {fmt(w.points)}
                </T>
                <Icon name={isOpen ? 'chevron.up' : 'chevron.down'} size={12} color="slate" weight="semibold" />
              </Pressable>
              {isOpen ? (
                <WeekPanel week={w} fixtures={fixtures} failed={failed} onRetry={onRetry} solo={alone(form)} />
              ) : null}
            </View>
          );
        })}
      </View>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: theme.spacing.lg,
          rowGap: theme.spacing.xsPlus,
          marginTop: theme.spacing.sm,
        }}
      >
        {legend.map(([r, label]) => (
          <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xsPlus }}>
            <View style={[{ width: 10, height: 10, borderRadius: theme.spacing.xxs }, squareStyle(theme, r)]} />
            <T size={12} face="medium" color="slate">
              {label}
            </T>
          </View>
        ))}
      </View>

      {newest.length > RECENT_WEEKS ? (
        <ShowAll all={all} label={`Show all ${newest.length} weeks`} onPress={() => setAll(!all)} />
      ) : null}
    </FormCard>
  );
}

/** One week's squares, `across` to a line. Short lines are padded so every column stays in line. */
function Squares({ week, across, side }: { week: FormWeek; across: number; side: SideFilter }) {
  const theme = useTheme();
  const lines: FormWeek['squares'][] = [];
  for (let i = 0; i < week.squares.length; i += across) lines.push(week.squares.slice(i, i + across));
  const cell = { flex: 1, maxWidth: 24, aspectRatio: 1 };
  return (
    <View style={{ flex: 1, gap: theme.spacing.xs }}>
      {lines.map((line, n) => (
        <View key={n} style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
          {line.map((s) => (
            // The colour fills the cell from OUTSIDE its layout: a border counts towards a flexed cell's
            // width, even from a child, and the outlined squares came out bigger than the filled ones.
            <View key={s.fixture} style={cell}>
              <View
                style={[
                  {
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    bottom: 0,
                    left: 0,
                    borderRadius: theme.radii.tiny,
                    opacity: side !== 'all' && s.side !== side ? 0.18 : 1,
                  },
                  squareStyle(theme, s.result),
                ]}
              />
            </View>
          ))}
          {Array.from({ length: across - line.length }, (_, k) => (
            <View key={`gap${k}`} style={cell} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** An opened week: the duel, then each match over how the pool split on it (home, draw, away). */
function WeekPanel({
  week,
  fixtures,
  failed,
  onRetry,
  solo,
}: { week: FormWeek; solo: boolean } & Pick<OpenWeek, 'fixtures' | 'failed' | 'onRetry'>) {
  const theme = useTheme();
  const d = week.duel;
  // One width for every row, so the pool's bars line up down the week.
  const chip = fixtures?.some((f) => f.pick?.score) ? 80 : 56;
  const row = (first: boolean) => ({
    paddingVertical: theme.spacing.smPlus,
    gap: theme.spacing.sm,
    borderTopWidth: first ? 0 : theme.borders.thin,
    borderTopColor: theme.colors.silver,
  });
  return (
    <View
      style={{
        marginBottom: theme.spacing.md,
        borderRadius: theme.radii.sm,
        backgroundColor: theme.colors.mist,
        padding: theme.spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm }}>
        <T size={13} face="bold" numberOfLines={1} style={{ flexShrink: 1 }}>
          {d
            ? `${DUEL_WORD[d.result]}${d.opponent ? ` ${d.opponent}` : ''}`
            : week.finish
              ? `${ordinal(week.finish)} that week`
              : ''}
        </T>
        {d && d.theirs != null ? (
          <T size={13} face="numRegular" color="slate">
            {fmt(d.yours)}–{fmt(d.theirs)}
          </T>
        ) : null}
        {solo ? null : (
          <T size={12} color="slate" align="right" style={{ flexGrow: 1 }}>
            The pool’s picks
          </T>
        )}
      </View>
      {failed ? (
        <View style={{ paddingVertical: theme.spacing.lg }}>
          <Retry text="Couldn’t load these matches." onPress={onRetry} />
        </View>
      ) : fixtures ? (
        fixtures.map((f, i) => (
          <View key={f.fixture} style={row(i === 0)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xsPlus }}>
                <ClubMark url={f.home.crestUrl} size={20} />
                <T size={13} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {f.home.name}
                </T>
              </View>
              {f.homeScore == null || f.awayScore == null ? (
                <T size={14} face="num" color="slate">
                  v
                </T>
              ) : (
                <T size={14} face="num">
                  {f.homeScore}–{f.awayScore}
                </T>
              )}
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: theme.spacing.xsPlus,
                }}
              >
                <T size={13} numberOfLines={1} align="right" style={{ flexShrink: 1 }}>
                  {f.away.name}
                </T>
                <ClubMark url={f.away.crestUrl} size={20} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.smPlus }}>
              <PoolSplit fixture={f} />
              <PickChip fixture={f} width={chip} />
            </View>
          </View>
        ))
      ) : (
        // Rows of the real height while they load, so the page below does not jump.
        week.squares.map((s, i) => (
          <View key={s.fixture} style={row(i === 0)}>
            {[0, 1].map((n) => (
              <View
                key={n}
                style={{
                  height: 20,
                  borderRadius: theme.radii.xs,
                  backgroundColor: withOpacity(theme.colors.slate, tints.soft),
                }}
              />
            ))}
          </View>
        ))
      )}
    </View>
  );
}

const CHIP: Partial<Record<PickResult, { fill: ColorToken; text: ColorToken }>> = {
  exact: { fill: 'tierExact', text: 'tierExactText' },
  winner_gd: { fill: 'tierWinnerGd', text: 'tierWinnerGdText' },
  winner: { fill: 'tierWinner', text: 'tierWinnerText' },
};

function PickChip({ fixture: f, width }: { fixture: FormFixture; width: number }) {
  const theme = useTheme();
  const { fill, text } = CHIP[f.result] ?? { fill: 'slate' as const, text: 'slate' as const };
  return (
    <View
      style={{
        width,
        alignItems: 'center',
        borderRadius: theme.radii.pill,
        paddingVertical: theme.spacing.xs,
        backgroundColor: withOpacity(theme.colors[fill], tints.soft),
      }}
    >
      <T size={11} face="num" color={text} numberOfLines={1}>
        {chipText(f)}
      </T>
    </View>
  );
}

function chipText(f: FormFixture): string {
  if (!f.pick) return 'No pick';
  if (f.result === 'pending') return f.pick.score ?? '–';
  const points = f.points > 0 ? `+${f.points}` : '0';
  return f.pick.score ? `${f.pick.score}  ${points}` : points;
}

const SPLIT: PickSide[] = ['home', 'draw', 'away'];

function PoolSplit({ fixture }: { fixture: FormFixture }) {
  const theme = useTheme();
  const label = SPLIT.map((s) => `${fixture.pool[s]} ${s}`).join(', ');
  return (
    <View
      accessible
      accessibilityLabel={`The pool: ${label}${fixture.pick ? `. You: ${fixture.pick.side}` : ''}`}
      style={{
        flex: 1,
        flexDirection: 'row',
        height: 20,
        gap: theme.spacing.xxs,
        borderRadius: theme.radii.xs,
        overflow: 'hidden',
      }}
    >
      {SPLIT.filter((s) => fixture.pool[s] > 0).map((s) => {
        const yours = fixture.pick?.side === s;
        return (
          <View
            key={s}
            style={{
              flexGrow: fixture.pool[s],
              flexBasis: 0,
              minWidth: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: yours ? theme.colors.primaryFill : withOpacity(theme.colors.slate, tints.medium),
            }}
          >
            <T size={11} face="num" color={yours ? 'onPrimary' : 'ink'}>
              {fixture.pool[s]}
            </T>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- 6. You and the pool

function CrowdCard({ crowd }: { crowd: NonNullable<LeagueForm['crowd']> }) {
  const theme = useTheme();
  const share = pct(crowd.agreed, crowd.agreed + crowd.against);
  if (share == null) return null;
  return (
    <FormCard title="You and the pool">
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <Tile value={`${share}%`} label="Same as the pool" />
        <Tile value={`${crowd.agreedRight}/${crowd.agreed}`} label="Right when you agree" />
        <Tile value={`${crowd.againstRight}/${crowd.against}`} label="Right when you don’t" gold />
      </View>
    </FormCard>
  );
}

// ---------------------------------------------------------------- 7. Trophies

const TROPHY_COLUMNS = 3;
/** How many tiles the card opens with: all you have won, two rows at least, and no gap in the last one. */
const firstTrophies = (won: number) => Math.max(2, Math.ceil(won / TROPHY_COLUMNS)) * TROPHY_COLUMNS;

/** What you have won here, newest first, then what this pool can still give. Tap one for its rule. */
function TrophiesCard({ trophies, topDog }: FormTrophies) {
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const sheet = useRef<BadgeDetailSheetHandle>(null);
  const won = trophies.filter((t) => t.count > 0).length;
  const first = firstTrophies(won);
  const shown = all ? trophies : trophies.slice(0, first);
  const rows = Array.from({ length: Math.ceil(shown.length / TROPHY_COLUMNS) }, (_, i) =>
    shown.slice(i * TROPHY_COLUMNS, (i + 1) * TROPHY_COLUMNS),
  );

  // Top Dog always has a holder, so it is never faded.
  const open = (
    t: Pick<FormTrophy, 'id' | 'name' | 'metal' | 'rule'>,
    lit: boolean,
    more: { count: number; places: { title: string; aside: string }[]; placesTitle?: string },
  ) =>
    sheet.current?.open({ id: t.id, name: t.name, condition: t.rule, rarity: '', tier: '', xp_bonus: 0 }, lit, {
      ...more,
      league: { art: trophyArt(t.id), metal: t.metal },
      places: more.places.map((p, i) => ({ key: String(i), ...p })),
    });

  return (
    <FormCard title="Trophies" aside={`${won} of ${trophies.length}`}>
      {topDog ? (
        <Pressable
          onPress={() =>
            open(topDog, true, {
              count: 0,
              places: [{ title: topDog.you ? 'You' : topDog.holder, aside: `Since MW ${topDog.since}` }],
              placesTitle: 'Held by',
            })
          }
          accessibilityRole="button"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.md,
            marginBottom: theme.spacing.md,
            paddingHorizontal: theme.spacing.md,
            paddingVertical: theme.spacing.smPlus,
            borderRadius: theme.radii.md,
            backgroundColor: withOpacity(theme.colors.accent, tints.medium),
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Image source={trophyArt(topDog.id)} resizeMode="contain" style={{ width: 48, height: 48 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14} face="bold">
              {topDog.name}
            </T>
            <T size={13} face="medium" color="slate" numberOfLines={1}>
              {topDog.you ? 'You' : topDog.holder}
            </T>
          </View>
          <T size={12} color="goldText">
            Since MW {topDog.since}
          </T>
        </Pressable>
      ) : null}
      <View style={{ gap: theme.spacing.lg, marginTop: theme.spacing.xs }}>
        {rows.map((row) => (
          <View key={row[0].id} style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            {row.map((t) => (
              <TrophyTile
                key={t.id}
                trophy={t}
                onPress={() =>
                  open(t, t.count > 0, {
                    count: t.count,
                    places: t.wins.map((w) => ({ title: w.when, aside: w.detail ?? '' })),
                  })
                }
              />
            ))}
            {/* A short last row keeps its columns. */}
            {Array.from({ length: TROPHY_COLUMNS - row.length }, (_, i) => (
              <View key={i} style={{ flex: 1 }} />
            ))}
          </View>
        ))}
      </View>
      {trophies.length > first ? (
        <ShowAll all={all} label={`Show all ${trophies.length} trophies`} onPress={() => setAll(!all)} />
      ) : null}
      <BadgeDetailSheet ref={sheet} />
    </FormCard>
  );
}

function TrophyTile({ trophy, onPress }: { trophy: FormTrophy; onPress: () => void }) {
  const theme = useTheme();
  const won = trophy.count > 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        won
          ? `${trophy.name}, won ${trophy.count} ${trophy.count === 1 ? 'time' : 'times'}`
          : `${trophy.name}, not won yet`
      }
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: theme.spacing.xsPlus, opacity: pressed ? 0.7 : 1 })}
    >
      <View>
        <Image source={trophyArt(trophy.id)} resizeMode="contain" style={{ width: 64, height: 64, opacity: won ? 1 : UNWON }} />
        {trophy.count > 1 ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              right: -theme.spacing.xsPlus,
              paddingHorizontal: theme.spacing.xsPlus,
              paddingVertical: theme.spacing.xxs,
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.accent,
            }}
          >
            <T size={11} face="num" color="onAccent">
              ×{trophy.count}
            </T>
          </View>
        ) : null}
      </View>
      <T size={12} face="bold" color={won ? 'ink' : 'slate'} align="center" style={{ alignSelf: 'stretch' }}>
        {trophy.name}
      </T>
      {trophy.when ? (
        <T size={11} face="medium" color="slate" align="center" style={{ alignSelf: 'stretch' }}>
          {trophy.when}
        </T>
      ) : null}
    </Pressable>
  );
}
