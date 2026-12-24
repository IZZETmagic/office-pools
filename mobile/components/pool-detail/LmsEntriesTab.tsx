import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text as RNText, View } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';

import { Jersey } from '@/components/match/Jersey';
import { ClubMark, Icon, Pressable, Text } from '@/components/ui';
import { LeaderboardAvatar } from './LeaderboardAvatar';
import { clubColorFromCrestUrl } from '@/lib/design/clubColors';
import { fetchLmsHistory, type LmsMember, type LmsPickCell, type LmsState } from '@/lib/api';
import { decodeLmsHistory, pastColumnCount } from '@/lib/lmsHistory';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

// =============================================================
// LAST MAN STANDING — the Predictions tab
// =============================================================
// Ryan, 3 Sep: *"a landing page as usual to allow to show the other members'
// predictions this MW and the previous historic picks, then the actual
// prediction wizard should be straightforward like the web app."* So this is the
// landing, and the picking is a route away — `pool/[id]/survivor/[entryId]`.
//
// ⚠ THE PICKER IS ON ITS OWN ROUTE FOR A LAYOUT REASON, not a navigational one.
// `LeagueTableEntriesTab` paid for this: anything rendered inside this tab sits
// in the pager's ScrollView, where a scrollable child cannot get a height —
// `flex: 1` collapses to content. On its own route it has the whole screen.
//
// ## The wall
//
// A row per member, a column per matchweek in the round, a crest in each cell.
// This mode's whole story is who backed what and when it went wrong, and that is
// a grid, not a list — you read down a column to see this week and across a row
// to see how somebody got here.
//
// ⚠ WHAT IS MISSING FROM `picks` IS NOT NOTHING. The server reads that table
// with the caller's own client so RLS decides what comes back (086: your own
// always, everyone else's only once the matchweek has LOCKED). So an empty cell
// is ambiguous by construction, and `locked_matchweeks` is the only thing that
// resolves it — sealed, or genuinely never picked. Rendering both as a blank
// would accuse half the pool of not turning up.
// =============================================================

// ⚠ 52, AND IT HAS FOLLOWED THE SHIRT TWICE (44 → 48 → 52, 2026-09-20). The
// shirt is the tallest thing in a cell, so the row is sized off it rather than
// chosen: 46 of shirt plus 3pt of air top and bottom. Ten rows cost 80pt more
// than they did this morning; the wall already scrolls and the alternative is
// a code nobody can read.
const ROW_H = 52;
// ⚠ FACES WITH FIRST NAMES, ON A TINTED COLUMN (Ryan, 2026-12-23, option B). First the full names went
// ("remove the user names from this table": a phone cut every one to "Aish…"), then the faces alone were
// hard to tell from the crests and hard to put a name to. The first name now sits UNDER the face, and the
// column is `mist`, so the people read as people and the crests as clubs. Dot, face + first name, trophy.
const NAME_W = 96;
const FACE_W = 48;

/** "Aisha K" → "Aisha". The row's full name stays its accessibility label. */
function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
// ⚠ WIDE ENOUGH FOR THE SHIRT AND ITS PIP. The pip hangs 1pt past the right
// edge of the 46pt shirt, so 56 leaves 4pt a side rather than 3 and 2.
const CELL_W = 56;

type Props = {
  poolId: string;
  state: LmsState | null;
  loading: boolean;
  error: string | null;
  currentUserId: string | null;
};

export function LmsEntriesTab({ poolId, state, loading, error, currentUserId }: Props) {
  const theme = useTheme();

  if (loading && !state) {
    return (
      <View style={{ paddingVertical: theme.spacing.hero, alignItems: 'center' }}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={{ paddingVertical: theme.spacing.xl, paddingHorizontal: theme.spacing.xl, gap: theme.spacing.sm }}>
        <Text variant="sectionHeader" align="center">
          Couldn&apos;t load the round
        </Text>
        <Text variant="body" color="slate" align="center">
          {error}
        </Text>
      </View>
    );
  }

  if (!state?.round) {
    return (
      <View style={{ paddingVertical: theme.spacing.hero, paddingHorizontal: theme.spacing.xl, gap: theme.spacing.md }}>
        <Text variant="sectionHeader" align="center">
          No round open yet
        </Text>
        <Text variant="body" color="slate" align="center">
          Picking starts when the first round opens.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, gap: theme.spacing.lg }}>
      <StatusCard poolId={poolId} state={state} />
      <PicksWall poolId={poolId} state={state} currentUserId={currentUserId} />
    </View>
  );
}

/**
 * Your own round, in one card, before anything about anyone else.
 *
 * ⚠ IN PLAY LEADS AND OPEN FOLLOWS, as two separately labelled decisions. They
 * can never be the same week — in play requires locked, open requires unlocked —
 * and collapsing them into one number is what once had a screen announcing next
 * weekend's club while this weekend decided who survived.
 */
function StatusCard({ poolId, state }: { poolId: string; state: LmsState }) {
  const theme = useTheme();
  const me = state.members.find((m) => m.entry_id === state.my_entry_id) ?? null;
  const myPick = (mw: number | null) =>
    mw === null ? null : state.picks.find((p) => p.entry_id === state.my_entry_id && p.matchweek_number === mw) ?? null;

  const inPlayPick = myPick(state.in_play_matchweek);
  const openPick = myPick(state.open_matchweek);
  const fixtureFor = (clubId: string | undefined) =>
    clubId ? state.fixtures.find((f) => f.club_id === clubId) ?? null : null;

  const card = {
    padding: theme.spacing.md + 2,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    gap: theme.spacing.sm,
    ...theme.shadows.card,
  } as const;

  if (!me) {
    return (
      <View style={card}>
        <Text variant="cardTitle">You&apos;re not in this pool&apos;s round</Text>
        <Text variant="detail" color="slate">
          You can watch it play out below.
        </Text>
      </View>
    );
  }

  // ⚠ Not in the round is NOT out. They joined after it opened — everybody in it
  // has already spent clubs, and starting late with a full twenty would be an
  // advantage nobody else had.
  if (!me.in_round) {
    return (
      <View style={card}>
        <Text variant="cardTitle">You join the next round</Text>
        <Text variant="detail" color="slate">
          This one started before you did, and everyone in it has already spent clubs. You&apos;ll
          start the next one level with everybody else.
        </Text>
      </View>
    );
  }

  if (me.eliminated_matchweek !== null) {
    return (
      <View style={card}>
        <Text variant="cardTitle">You went out in matchweek {me.eliminated_matchweek}</Text>
        <Text variant="detail" color="slate">
          You&apos;re back in as soon as this round ends — everyone starts the next one level.
        </Text>
      </View>
    );
  }

  const canPick = state.open_matchweek !== null && state.my_entry_id !== null;

  return (
    <View style={card}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
        {state.in_play_matchweek !== null ? (
          <WeekBlock
            label={`MW${state.in_play_matchweek} — in play`}
            club={inPlayPick ? { name: inPlayPick.club_name, crest: inPlayPick.crest_url } : null}
            // No fixture line: `fixtures` is the OPEN week's, and narrating an
            // in-play pick with next week's opponent is exactly the bug 115 ends.
            sub={
              inPlayPick
                ? 'The result decides your week.'
                : 'No pick is an elimination once the week settles — we won’t choose for you.'
            }
            danger={!inPlayPick}
          />
        ) : null}

        {state.open_matchweek !== null ? (
          <WeekBlock
            label={`MW${state.open_matchweek} — next up`}
            club={openPick ? { name: openPick.club_name, crest: openPick.crest_url } : null}
            sub={
              openPick
                ? fixtureFor(openPick.club_id)
                  ? `${fixtureFor(openPick.club_id)!.is_home ? 'v ' : 'at '}${fixtureFor(openPick.club_id)!.opponent_name} — you can still change it.`
                  : 'You can still change it.'
                : 'No pick means you’re out — we won’t choose for you.'
            }
            danger={!openPick}
          />
        ) : null}

        {state.in_play_matchweek === null && state.open_matchweek === null ? (
          <WeekBlock
            label="No matchweek to pick"
            club={null}
            sub="The season has no matchweeks left to play."
            danger={false}
          />
        ) : null}
      </View>

      {canPick ? (
        <Pressable
          onPress={() => router.push(`/pool/${poolId}/survivor/${state.my_entry_id}`)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: theme.spacing.sm + 2,
            borderRadius: theme.radii.md,
            backgroundColor: openPick ? withOpacity(theme.colors.primary, 0.1) : theme.colors.primaryFill,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <RNText
            style={{
              fontFamily: fontFamilies.bold,
              fontSize: 13,
              color: openPick ? theme.colors.primary : theme.colors.onPrimary,
            }}
          >
            {openPick ? 'Change your club' : `Pick your club for MW${state.open_matchweek}`}
          </RNText>
          <Icon name="chevron.right" color={openPick ? 'primary' : 'ink'} size={11} />
        </Pressable>
      ) : null}
    </View>
  );
}

function WeekBlock({
  label,
  club,
  sub,
  danger,
}: {
  label: string;
  club: { name: string; crest: string | null } | null;
  sub: string;
  danger: boolean;
}) {
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <Text variant="caption" color="slate">
        {label}
      </Text>
      {club ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {club.crest ? (
            <ClubMark url={club.crest} size={20} />
          ) : null}
          <Text variant="cardTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
            {club.name}
          </Text>
        </View>
      ) : (
        <Text variant="cardTitle" color={danger ? 'red' : 'ink'}>
          {danger ? 'No pick yet' : '—'}
        </Text>
      )}
      <Text variant="detail" color="slate">
        {sub}
      </Text>
    </View>
  );
}

/** A member's cell in one matchweek, resolved to one of five states. */
type CellState =
  /** A club, with its result once settled. `ring`: they took this round, and this was their last week in it. */
  | {
      kind: 'pick';
      name: string;
      abbreviation: string | null;
      crest: string | null;
      result: 'survived' | 'eliminated' | null;
      ring?: boolean;
    }
  /** Their club is hidden from you — the week has not locked. */
  | { kind: 'sealed' }
  /** They were already out, or not in the round. Nothing was owed. */
  | { kind: 'gone' }
  /** Nothing picked, and nothing hiding it. */
  | { kind: 'none'; ring?: boolean }
  /** An earlier round whose picks have not arrived yet. */
  | { kind: 'loading' };

/** The round headings above the matchweeks, once there are earlier rounds to head. */
const BAND_H = 24;

/**
 * Everyone's picks — the whole season (Ryan, 2026-12-23, option B; the website's SurvivorTab draws the
 * same).
 *
 * A column per matchweek, grouped under its round, oldest left; it opens on the current round. The
 * earlier rounds' headings and empty columns come with the round (`past_rounds`), so nothing jumps;
 * their picks are fetched once a whole earlier matchweek is in view (`fetchLmsHistory`) and kept, since a
 * finished round never changes. A three-week round leaves the edge of the last earlier week peeking in
 * on a phone, and that alone does not cost a download.
 *
 * ⚠ IT SCROLLS WITH GESTURE-HANDLER'S SCROLLVIEW, NOT REACT NATIVE'S. The wall sits inside the pool
 * page's sideways tab pager, and on Android the pager takes a sideways drag before a plain inner
 * ScrollView can — the drag slid the whole tab away and the earlier rounds were out of reach (Ryan,
 * 2026-12-23; reproduced on the emulator). iOS hands the drag to the innermost scroller either way.
 * The Form tab learned this first; `poolTabScrollers.guard.test.ts` keeps it learned.
 */
function PicksWall({ poolId, state, currentUserId }: { poolId: string; state: LmsState; currentUserId: string | null }) {
  const theme = useTheme();

  const locked = useMemo(() => new Set(state.locked_matchweeks), [state.locked_matchweeks]);
  const byCell = useMemo(() => {
    const m = new Map<string, LmsPickCell>();
    for (const p of state.picks) m.set(`${p.entry_id}:${p.matchweek_number}`, p);
    return m;
  }, [state.picks]);

  // Same order as the leaderboard, and for the same reason: standing above out,
  // then whoever lasted longer. Two screens disagreeing about who is doing well
  // is worse than either ordering.
  const members = useMemo(
    () =>
      [...state.members].sort((a, b) => {
        const g = (m: LmsMember) => (!m.in_round ? 2 : m.eliminated_matchweek === null ? 0 : 1);
        if (g(a) !== g(b)) return g(a) - g(b);
        if ((a.eliminated_matchweek ?? 0) !== (b.eliminated_matchweek ?? 0)) {
          return (b.eliminated_matchweek ?? 0) - (a.eliminated_matchweek ?? 0);
        }
        return a.display_name.localeCompare(b.display_name);
      }),
    [state.members],
  );

  // ── the earlier rounds ──────────────────────────────────────────────────────────────────────
  const pastRounds = useMemo(() => state.past_rounds ?? [], [state.past_rounds]);
  const hasPast = pastRounds.length > 0;
  const through = hasPast ? pastRounds[pastRounds.length - 1].round_number : 0;
  const pastWidth = pastColumnCount(pastRounds) * CELL_W;
  const [wantHistory, setWantHistory] = useState(false);
  const historyQuery = useQuery({
    queryKey: ['lms-history', poolId, through],
    queryFn: () => fetchLmsHistory(poolId, through),
    enabled: wantHistory && through > 0,
    // A finished round never changes: keep it for the session; a round closing changes `through`.
    staleTime: Infinity,
    gcTime: 60 * 60 * 1000,
  });
  const pastByNumber = useMemo(
    () => new Map((historyQuery.data ? decodeLmsHistory(historyQuery.data) : []).map((r) => [r.roundNumber, r])),
    [historyQuery.data],
  );

  /** Earlier rounds load once a whole earlier matchweek is in view. */
  const askIfInView = useCallback(
    (x: number) => {
      if (!wantHistory && hasPast && pastWidth - x >= CELL_W) setWantHistory(true);
    },
    [wantHistory, hasPast, pastWidth],
  );

  /**
   * THE NEWEST MATCHWEEK IS THE ONE YOU CAME TO READ, so the wall opens scrolled to the end. The earlier
   * rounds' columns are there from the start (empty until loaded), so the width never changes under it.
   */
  const scrollRef = useRef<ScrollView>(null);
  const viewW = useRef(0);
  const opened = useRef(false);
  const onContentSizeChange = (w: number) => {
    if (opened.current || viewW.current === 0) return;
    opened.current = true;
    scrollRef.current?.scrollToEnd({ animated: false });
    askIfInView(Math.max(0, w - viewW.current));
  };

  const cols = useMemo(
    () => [
      ...pastRounds.flatMap((r) =>
        Array.from({ length: r.last_matchweek - r.first_matchweek + 1 }, (_, i) => ({
          key: `p${r.round_number}:${r.first_matchweek + i}`,
          mw: r.first_matchweek + i,
          round: r.round_number,
          past: true,
          divider: i === 0 && r.round_number !== pastRounds[0].round_number,
        })),
      ),
      ...state.matchweeks.map((mw, i) => ({
        key: `c:${mw}`,
        mw,
        round: state.round?.round_number ?? 0,
        past: false,
        divider: i === 0 && hasPast,
      })),
    ],
    [pastRounds, state.matchweeks, state.round?.round_number, hasPast],
  );

  const cellFor = (member: LmsMember, mw: number): CellState => {
    const pick = byCell.get(`${member.entry_id}:${mw}`);
    if (pick) {
      return {
        kind: 'pick',
        name: pick.club_name,
        abbreviation: pick.abbreviation ?? null,
        crest: pick.crest_url,
        result: pick.result,
      };
    }
    if (!member.in_round) return { kind: 'gone' };
    // Out already: no pick was owed for a week they never played.
    if (member.eliminated_matchweek !== null && mw > member.eliminated_matchweek) return { kind: 'gone' };
    if (!locked.has(mw)) return { kind: 'sealed' };
    return { kind: 'none' };
  };

  /** An earlier round's cell. Every week of it locked, so an absent pick is a missing pick. */
  const pastCellFor = (member: LmsMember, roundN: number, mw: number): CellState => {
    const r = pastByNumber.get(roundN);
    if (!r) return { kind: 'loading' };
    const s = r.survivors.get(member.entry_id);
    const pick = r.picks.get(`${member.entry_id}:${mw}`);
    // The gold ring: they took the round, on the last week they played in it.
    const ring = !!s?.won && mw === (s.out ?? r.lastMatchweek);
    if (pick) return { kind: 'pick', ...pick, ring };
    if (!s) return { kind: 'gone' };
    if (s.out !== null && mw > s.out) return { kind: 'gone' };
    return { kind: 'none', ring };
  };

  if (state.matchweeks.length === 0 && !hasPast) {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="caption" color="slate">
          Everyone&apos;s picks
        </Text>
        <Text variant="detail" color="slate">
          Nothing to show until the round&apos;s first matchweek opens.
        </Text>
      </View>
    );
  }

  const line = withOpacity(theme.colors.slate, 0.15);
  const micro = { fontFamily: fontFamilies.bold, fontSize: 9, letterSpacing: 0.5 } as const;

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Text variant="caption" color="slate">
        {hasPast ? 'Everyone’s picks — the season' : `Everyone’s picks — round ${state.round?.round_number}`}
      </Text>

      <View
        style={{
          flexDirection: 'row',
          borderRadius: theme.radii.lg,
          backgroundColor: theme.colors.surface,
          overflow: 'hidden',
          ...theme.shadows.card,
        }}
      >
        {/* Faces and first names stay put; only the weeks scroll. A member's row has to stay
            findable across a whole season. */}
        <View style={{ width: NAME_W, borderRightWidth: 1, borderRightColor: line, backgroundColor: theme.colors.mist }}>
          <View style={{ height: ROW_H * 0.7 + (hasPast ? BAND_H : 0) }} />
          {members.map((m) => (
            <View
              key={m.entry_id}
              style={{
                height: ROW_H,
                justifyContent: 'center',
                paddingLeft: theme.spacing.md,
                paddingRight: 6,
                backgroundColor:
                  m.user_id === currentUserId ? withOpacity(theme.colors.primary, 0.06) : 'transparent',
              }}
            >
              <View
                accessible
                accessibilityLabel={m.display_name}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                {/*
                  ⚠ THE DOT STAYS AND THE FACE JOINS IT. The dot is not decoration — it is
                  still-in / eliminated / joined-late, three states the face cannot say. This
                  strip is the one place in LMS that answers "who is left", so it needs both.
                */}
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: !m.in_round
                      ? theme.colors.slate
                      : m.eliminated_matchweek === null
                        ? theme.colors.greenText
                        : theme.colors.redText,
                  }}
                />
                <View style={{ width: FACE_W, alignItems: 'center' }}>
                  <LeaderboardAvatar
                    userId={m.user_id ?? null}
                    name={m.display_name}
                    avatarBuild={m.avatar_build ?? null}
                    avatarColour={m.avatar_colour ?? null}
                    size={24}
                    rank={1}
                  />
                  <RNText
                    numberOfLines={1}
                    style={{
                      fontFamily: fontFamilies.bold,
                      fontSize: 9,
                      marginTop: 2,
                      maxWidth: FACE_W,
                      color: m.eliminated_matchweek === null ? theme.colors.ink : theme.colors.slate,
                    }}
                  >
                    {firstName(m.display_name)}
                  </RNText>
                </View>
                {m.rounds_won > 0 ? <Icon name="trophy.fill" color="accent" size={9} /> : null}
              </View>
            </View>
          ))}
        </View>

        <GestureScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onLayout={(e) => {
            viewW.current = e.nativeEvent.layout.width;
          }}
          onContentSizeChange={onContentSizeChange}
          onScroll={hasPast ? (e) => askIfInView(e.nativeEvent.contentOffset.x) : undefined}
          scrollEventThrottle={64}
        >
          <View>
            {hasPast ? (
              <View style={{ flexDirection: 'row', height: BAND_H, alignItems: 'flex-end' }}>
                {pastRounds.map((r) => {
                  const span = r.last_matchweek - r.first_matchweek + 1;
                  return (
                    <View
                      key={r.round_number}
                      accessible
                      accessibilityLabel={`Round ${r.round_number}, ${r.winners} won`}
                      style={{
                        width: span * CELL_W - 2,
                        marginHorizontal: 1,
                        height: 20,
                        borderRadius: 6,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 3,
                        backgroundColor: theme.colors.mist,
                      }}
                    >
                      <RNText numberOfLines={1} style={{ ...micro, color: theme.colors.slate }}>
                        {span > 1 ? `Round ${r.round_number}` : `R${r.round_number}`}
                      </RNText>
                      <Icon name="trophy.fill" color="accent" size={8} />
                      <RNText style={{ ...micro, color: theme.colors.slate }}>{r.winners}</RNText>
                    </View>
                  );
                })}
                {state.matchweeks.length > 0 ? (
                  <View
                    style={{
                      width: state.matchweeks.length * CELL_W - 2,
                      marginHorizontal: 1,
                      height: 20,
                      borderRadius: 6,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: withOpacity(theme.colors.primary, 0.1),
                    }}
                  >
                    <RNText numberOfLines={1} style={{ ...micro, color: theme.colors.primaryText }}>
                      Round {state.round?.round_number}
                    </RNText>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', height: ROW_H * 0.7 }}>
              {cols.map((c) => (
                <View
                  key={c.key}
                  style={{
                    width: CELL_W,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderLeftWidth: c.divider ? 2 : 0,
                    borderLeftColor: line,
                  }}
                >
                  <RNText
                    style={{
                      ...micro,
                      color: !c.past && c.mw === state.in_play_matchweek ? theme.colors.primary : theme.colors.slate,
                    }}
                  >
                    MW{c.mw}
                  </RNText>
                </View>
              ))}
            </View>

            {members.map((m) => (
              <View
                key={m.entry_id}
                style={{
                  flexDirection: 'row',
                  height: ROW_H,
                  backgroundColor:
                    m.user_id === currentUserId ? withOpacity(theme.colors.primary, 0.06) : 'transparent',
                }}
              >
                {cols.map((c) => (
                  <WallCell
                    key={c.key}
                    cell={c.past ? pastCellFor(m, c.round, c.mw) : cellFor(m, c.mw)}
                    divider={c.divider}
                  />
                ))}
              </View>
            ))}
          </View>
        </GestureScrollView>
      </View>

      {historyQuery.isError ? (
        <Pressable onPress={() => historyQuery.refetch()} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
          <Text variant="detail" color="primaryText">
            Earlier rounds didn&apos;t load. Try again
          </Text>
        </Pressable>
      ) : null}
      <Text variant="detail" color="slate">
        Clubs stay hidden until their matchweek locks — otherwise the pool could copy the best player.
      </Text>
    </View>
  );
}

function WallCell({ cell, divider = false }: { cell: CellState; divider?: boolean }) {
  const theme = useTheme();
  /** The rule between rounds, and the not-yet-loaded placeholder: one faint slate. */
  const faint = withOpacity(theme.colors.slate, 0.15);

  const base = {
    width: CELL_W,
    height: ROW_H,
    alignItems: 'center',
    justifyContent: 'center',
    // A thin rule before the first matchweek of each round.
    borderLeftWidth: divider ? 2 : 0,
    borderLeftColor: faint,
  } as const;

  /** A round's winner, on the last week they played in it: a gold ring (Ryan, 2026-12-23). */
  const ringed = (ring: boolean | undefined, child: ReactNode) =>
    ring ? (
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: 23,
          borderWidth: 2,
          // The website's softer gold (SurvivorTab), so the two walls ring winners alike.
          borderColor: withOpacity(theme.colors.goldText, 0.6),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {child}
      </View>
    ) : (
      child
    );

  if (cell.kind === 'loading') {
    return (
      <View style={base}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: faint }} />
      </View>
    );
  }

  if (cell.kind === 'sealed') {
    return (
      <View style={base}>
        <Icon name="lock.fill" color="slate" size={11} />
      </View>
    );
  }

  if (cell.kind === 'gone') {
    return (
      <View style={base}>
        <RNText style={{ color: withOpacity(theme.colors.slate, 0.45), fontSize: 13 }}>·</RNText>
      </View>
    );
  }

  if (cell.kind === 'none') {
    return <View style={base}>{ringed(cell.ring, <Icon name="xmark" color="slate" size={10} />)}</View>;
  }

  const colour = clubColorFromCrestUrl(cell.crest);
  const stroke =
    cell.result === 'survived'
      ? theme.colors.greenText
      : cell.result === 'eliminated'
        ? theme.colors.redText
        : null;

  const code = cell.abbreviation?.trim() || cell.name.slice(0, 3).toUpperCase();

  return (
    <View style={base}>
      {ringed(
        cell.ring,
        <View
          accessible
          accessibilityLabel={`${cell.name}, ${outcomeWord(cell.result)}${cell.ring ? ', won the round' : ''}`}
        >
          {/* ⚠⚠ THE CREST AGAIN (2026-12, design review step 5). The crest carries the club; a club with no
              crest URL falls back to the shirt with its three-letter code, and one with no colour either
              to the bare code. The outcome is a pip in the corner — the row already says it twice. */}
          {cell.crest ? (
            <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <ClubMark url={cell.crest} size={36} />
            </View>
          ) : colour ? (
            <Jersey colour={colour} number={null} position={null} label={code} labelPt={9} size={46} />
          ) : (
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: withOpacity(theme.colors.slate, 0.18),
              }}
            >
              <RNText style={{ fontFamily: fontFamilies.black, fontSize: 9, color: theme.colors.ink }}>{code}</RNText>
            </View>
          )}

          {/* ⚠ RINGED IN THE CARD'S OWN WHITE so it reads as a pip sitting ON the
              mark rather than a dot that happens to overlap it. */}
          {stroke ? (
            <View
              style={{
                position: 'absolute',
                right: -1,
                bottom: 0,
                width: 9,
                height: 9,
                borderRadius: 5,
                backgroundColor: stroke,
                borderWidth: 1.5,
                borderColor: theme.colors.surface,
              }}
            />
          ) : null}
        </View>,
      )}
    </View>
  );
}

/** For the screen reader — the pip is a colour and a colour reads as nothing. */
function outcomeWord(result: 'survived' | 'eliminated' | null): string {
  if (result === 'survived') return 'survived';
  if (result === 'eliminated') return 'eliminated';
  return 'not settled yet';
}
