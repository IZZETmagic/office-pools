import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { MatchScoutSheet } from '@/components/scouting/MatchScoutSheet';
import { OutcomePicker, type Outcome } from '@/components/pool-detail/OutcomePicker';
import { ClubBar, Pressable } from '@/components/ui';
import { TapScoreField } from '@/components/pool-detail/TapScoreField';
import { Icon, Text } from '@/components/ui';
import { saveLeaguePicks, type LeaguePickBody } from '@/lib/api';
import { defaultWeek, fixturesForWeek, lastLockedWeek, stepWeek, weekState } from '@/lib/pickemWeek';
import {
  leaguePoolQueryKey,
  useEntryPicks,
  useLeaguePool,
  type LeagueMatch,
} from '@/lib/useLeaguePool';
import { useScreenStatusBar } from '@/lib/useScreenStatusBar';
import { hapticFailure, hapticPress } from '@/lib/haptics';
import { useTheme, withOpacity } from '@/theme';
import { useSharedActivity } from '@/lib/ActivityProvider';

// =============================================================
// ONE MATCHWEEK'S PICKS — the picker, and the read-back
// =============================================================
// Ryan, 2026-09-03: *"For the exact scores, this should look kind of similar to
// the World Cup one and operate the same with the tapping to increase the
// scores."* So the Scores control IS the World Cup's — `TapScoreField`, tap to
// increment, long-press to reset, the same haptics. Results depth gets
// `OutcomePicker` instead, because at that depth there is no scoreline.
//
// ## ⚠ ONE SCREEN AT TWO POINTS IN TIME, like the table picker
//
// Whether this edits or reads is decided by two facts, never by a route:
//
//   your entry + the week is OPEN   -> pick
//   anything else                   -> read
//
// A rival's picks are reachable only once their week has locked, which is the
// same rule the landing applies and the same one the server enforces. Your own
// locked week is readable too — the picks were always yours to see.
//
// ⚠ ITS OWN ROUTE, not a branch inside the predictions tab. A scrollable picker
// rendered in the pool's tab pager cannot get a height (`flex: 1` collapses to
// content) — `LeagueTableEntriesTab`'s header records the lesson and the
// survivor picker repeats it.
//
// ## ⚠⚠ A REFUSED WRITE IS SILENT AT THE DATABASE
//
// The matchweek lock is a silent-skip trigger: an upsert it refuses still
// returns success having written nothing. The route reads back and answers 409
// naming how many picks were refused, and this screen SHOWS that rather than
// leaving somebody looking at values the database does not hold. That is the
// whole reason there is no submit button to feel reassured by.
// =============================================================

export default function PickemPickScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  // See the note beside <StatusBar> below.
  useScreenStatusBar('auto');
  const { id: poolId, entryId, mw, name } = useLocalSearchParams<{
    id: string;
    entryId: string;
    mw?: string;
    /**
     * Whose picks these are, carried from the landing.
     *
     * ⚠ It has to come over the route. The league contract's `you.entries` holds
     * only YOUR entries by design, so a rival's name is not on this screen to be
     * looked up — without this the header read "Their picks" over somebody's
     * actual picks, which is worse than useless in a pool of ten.
     */
    name?: string;
  }>();

  const league = useLeaguePool(poolId);
  /**
   * Which fixture's peek is open, if any.
   *
   * ⚠ ON THE SCREEN, NOT ON THE ROW. One `Modal` for the list; a sheet per card
   * would mount ten of them and `useMatchScout` would fetch a scout report for
   * every fixture on screen.
   */
  const [scoutingFixtureId, setScoutingFixtureId] = useState<string | null>(null);
  const qc = useQueryClient();
  const now = Date.now();

  const season = league.data?.season;
  const depth = league.data?.pool.league_depth ?? null;
  // ⚠ `=== 'results'` and nothing else. A NULL depth is Scores, byte for byte
  // with the engine (066); the opposite polarity has shipped three times on web
  // and tells members they are playing a game they are not being scored at.
  const isResults = depth === 'results';

  const ownEntry = league.data?.you.entries.find((e) => e.entry_id === entryId) ?? null;
  const isOwn = ownEntry !== null;

  // ---- which week is on screen -------------------------------------------
  // ⚠ THE SWITCHER LIVES HERE, not on the predictions tab. Ryan moved it on
  // 2026-09-03: the tab answers "whose picks", this screen answers "which week",
  // and a control that spans both belongs to the one it actually governs.
  //
  // ⚠ It DEFAULTS rather than being told. The tab passes no `mw`, so the wizard
  // resolves the week itself and the two screens cannot drift — and a member who
  // left the app on matchweek 12 does not come back to it. `mw` is still
  // honoured when something deep-links a specific week.
  const matchweeks = useMemo(() => season?.matchweeks ?? [], [season]);

  /**
   * ⚠⚠ THE CEILING ON A RIVAL'S PICKS. Ryan, 2026-09-03: *"for other member
   * predictions, these should be readonly and only ever up to the most recent
   * lock date."* Past the last lock lies the week they can still change, and
   * showing that is the one thing this mode cannot survive.
   *
   * ⚠ It bounds BOTH the default and the forward arrow. Defaulting correctly
   * and leaving the arrow free would put the same week one tap away.
   */
  const ceiling = lastLockedWeek(matchweeks, now);

  // Your own opens on the ACTIVE week — the one you came to pick in. A rival's
  // opens on the last one that locked, because that is the newest of theirs that
  // exists to be seen.
  const fallback = isOwn
    ? defaultWeek(
        matchweeks,
        season?.openMatchweekNumber ?? null,
        season?.inPlayMatchweekNumber ?? null,
        now,
      )
    : ceiling;

  const [chosen, setChosen] = useState<number | null>(mw ? Number(mw) : null);
  const week = chosen ?? fallback;
  const matchweek = matchweeks.find((m) => m.number === week);
  const state = weekState(matchweek, season?.openMatchweekNumber ?? null, now);

  const canEdit = isOwn && state === 'open';

  const prevWeek = week === null ? null : stepWeek(matchweeks, week, -1);
  const rawNext = week === null ? null : stepWeek(matchweeks, week, 1);
  // ⚠ A rival's forward arrow stops at the last lock. Your own runs to the end
  // of the season — a future week of your own is empty, not secret.
  const nextWeek = !isOwn && rawNext !== null && ceiling !== null && rawNext > ceiling ? null : rawNext;

  // A rival's picks live behind the reveal gate, so they come from the per-entry
  // route — THIS entry's revealed weeks, not the pool's (until 2026-12-08 this
  // read `/bulk`: every pick in the pool) — and only for a locked week. One read
  // covers every week the arrows can reach. Your own always come from the
  // league contract.
  const picks = useEntryPicks(poolId, isOwn ? null : entryId, !isOwn && state === 'locked');

  const fixtures = useMemo(
    () => (week === null ? [] : fixturesForWeek(season?.matches ?? [], week)),
    [season, week],
  );

  // ---- the values on screen ------------------------------------------------
  // Seeded from the server and then owned locally, because a tap has to land
  // instantly and the save is a consequence rather than the event.
  const [scores, setScores] = useState<Record<string, { home: number | null; away: number | null }>>({});
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [seeded, setSeeded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (seeded || !league.data) return;
    if (isOwn && ownEntry) {
      // What the server already holds — a row per fixture, either depth (see `savedIds` below).
      for (const p of ownEntry.predictions) savedIds.current.add(p.match_id);
      for (const id of Object.keys(ownEntry.outcomes)) savedIds.current.add(id);
      const s: Record<string, { home: number | null; away: number | null }> = {};
      for (const p of ownEntry.predictions) {
        // ⚠ `match_id`. The contract renames the column — see `LeaguePrediction`.
        s[p.match_id] = { home: p.predicted_home_score, away: p.predicted_away_score };
      }
      setScores(s);
      setOutcomes({ ...ownEntry.outcomes });
    }
    setSeeded(true);
  }, [league.data, isOwn, ownEntry, seeded]);

  // A rival's revealed picks — read-only, so they are derived rather than held.
  const theirs = useMemo(() => {
    if (isOwn) return null;
    const s = new Map<string, { home: number | null; away: number | null }>();
    const o = new Map<string, Outcome>();
    for (const p of picks.data?.predictions ?? []) {
      s.set(p.match_id, { home: p.predicted_home_score, away: p.predicted_away_score });
    }
    for (const x of picks.data?.outcomes ?? []) o.set(x.match_id, x.outcome);
    return { scores: s, outcomes: o };
  }, [picks.data, isOwn]);

  // ---- saving --------------------------------------------------------------
  // ⚠ IN-FLIGHT COALESCING, NOT A DEBOUNCE. The table picker chose the same and
  // its header says why: a debounce loses the change that triggered it when the
  // app backgrounds mid-timer. Here every change is queued, one request is in
  // the air at a time, and whatever accumulated while it flew goes next.
  const pending = useRef<Map<string, LeaguePickBody>>(new Map());
  const inFlight = useRef(false);

  // ---- Activity → Needs you -------------------------------------------------
  // "Pick Matchweek N" leaves the moment the open matchweek is fully picked (Ryan, 2026-10-02).
  // Counted the server's way (lib/league/poolCards.ts 2a): a fixture is picked once a row for it
  // is SAVED, whichever depth — so this tracks saves, not what is on screen. If the count ever
  // disagreed with the server, the refetch that follows puts the card back: the server stays the
  // authority, this only means not waiting for it.
  const { settleNeeds, refresh: refreshActivity } = useSharedActivity();
  const savedIds = useRef<Set<string>>(new Set());
  const savedThisVisit = useRef(false);
  const fixturesRef = useRef(fixtures);
  fixturesRef.current = fixtures;
  const weekRef = useRef(week);
  weekRef.current = week;
  const openWeekRef = useRef<number | null>(season?.openMatchweekNumber ?? null);
  openWeekRef.current = season?.openMatchweekNumber ?? null;

  const save = useMutation({
    mutationFn: (predictions: LeaguePickBody[]) =>
      saveLeaguePicks(poolId, { entryId, predictions }),
    onSuccess: (_res, predictions) => {
      setError(null);
      savedThisVisit.current = true;
      for (const p of predictions) savedIds.current.add(p.matchId);
      const fx = fixturesRef.current;
      const open = openWeekRef.current;
      if (open !== null && weekRef.current === open && fx.length > 0 && fx.every((f) => savedIds.current.has(f.match_id))) {
        if (settleNeeds((n) => n.kind === 'pick' && n.entry_id === entryId).length > 0) void refreshActivity();
      }
    },
    onError: (e) => {
      // ⚠⚠ FAILURE ONLY, AND THE ASYMMETRY IS THE DESIGN. This screen autosaves
      // per scoreline, so a success buzz would fire on every tap of every
      // fixture — the rattle `hapticSelection` exists to avoid, on the one
      // screen with the most taps in the app. But a FAILED save currently only
      // sets a string, and a member who is still tapping the next fixture has
      // no reason to look up. One buzz is what makes them.
      hapticFailure();
      setError(e instanceof Error ? e.message : 'Your picks could not be saved.');
    },
  });

  const flush = useCallback(async () => {
    if (inFlight.current || pending.current.size === 0) return;
    inFlight.current = true;
    const batch = [...pending.current.values()];
    pending.current.clear();
    try {
      await save.mutateAsync(batch);
    } catch {
      /* surfaced through onError; the values stay on screen so nothing is lost */
    } finally {
      inFlight.current = false;
      if (pending.current.size > 0) void flush();
    }
  }, [save]);

  // ⚠ The contract is invalidated on the way OUT, not after every save. It is a
  // 165 kB payload; refetching it per tap would be the most expensive thing on
  // the screen, and the local values are already what the member is looking at.
  useEffect(() => {
    return () => {
      if (poolId) void qc.invalidateQueries({ queryKey: leaguePoolQueryKey(poolId) });
      // Needs you shows progress ("4 of 10"); after picking, it is refreshed on the way out rather
      // than when Activity is next opened — so it is already right by the time it is on screen.
      if (savedThisVisit.current) void refreshActivity();
    };
  }, [poolId, qc, refreshActivity]);

  const queue = useCallback(
    (body: LeaguePickBody) => {
      pending.current.set(body.matchId, body);
      void flush();
    },
    [flush],
  );

  function setScore(fixtureId: string, side: 'home' | 'away', value: number) {
    setScores((prev) => {
      const next = { ...prev, [fixtureId]: { ...(prev[fixtureId] ?? { home: null, away: null }), [side]: value } };
      const pair = next[fixtureId];
      // ⚠ Only sent once BOTH halves exist. A scoreline is one prediction, and
      // the route requires both numbers — queueing a half would 400 on every
      // first tap of every fixture.
      if (pair.home !== null && pair.away !== null) {
        queue({ matchId: fixtureId, homeScore: pair.home, awayScore: pair.away });
      }
      return next;
    });
  }

  function setOutcome(fixtureId: string, outcome: Outcome) {
    setOutcomes((prev) => ({ ...prev, [fixtureId]: outcome }));
    queue({ matchId: fixtureId, outcome });
  }

  const title = isOwn ? 'Your picks' : name?.trim() || 'Their picks';
  const loading = league.isPending || (!isOwn && picks.isPending);

  return (
    // `edges={[]}` plus an explicit paddingTop — the top inset does not apply
    // inside a fullScreenModal and the header drew under the status bar.
    <SafeAreaView edges={[]} style={{ flex: 1, backgroundColor: theme.colors.snow, paddingTop: insets.top }}>
      {/*
        ⚠ THE SHOWDOWN BAND LEAKS ITS STATUS BAR IN HERE — Ryan, 2026-09-06.
        This picker is the ONLY route out of the Duel tab's "Your sheet" card, so
        every Showdown member arrives from a screen that has set `style="light"`
        for a band that is dark in both themes. On this `snow` background those
        white glyphs are invisible. Same leak as the duel decision page, one door
        along.

        ⚠ `'auto'`, NOT `'dark'`: `snow` is `#F7F8FC` light and `#121520` dark,
        and `useTheme` resolves it from `useColorScheme()` — the same source
        `'auto'` reads. Hardcoding dark would break the dark-mode case exactly as
        badly as doing nothing breaks the light one.

        ⚠ The declarative tag covers the first paint; the focus effect covers
        every return to it, because expo-status-bar applies on mount and on a
        style CHANGE and never on refocus. Restoring the band's own bar is the
        POOL screen's job — it is the one that knows whether it is a Showdown.
      */}
      <StatusBar style="auto" animated />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing.md,
          // Ryan, 2026-09-03: the title and the week bar were sitting on top of
          // each other. They are two different things — WHOSE picks, and WHICH
          // week — and the gap is what says so.
          paddingBottom: theme.spacing.lg,
        }}
      >
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Icon name="chevron.left" color="ink" size={17} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text variant="cardTitle" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="detail" color="slate">
            {canEdit ? 'Tap to pick' : state === 'locked' ? 'Locked' : 'Not open yet'}
          </Text>
        </View>
        {save.isPending ? <ActivityIndicator size="small" color={theme.colors.primary} /> : null}
      </View>

      {week !== null ? (
        <WeekBar
          week={week}
          state={state}
          lockAt={matchweek?.lock_at ?? null}
          onPrev={() => prevWeek !== null && setChosen(prevWeek)}
          onNext={() => nextWeek !== null && setChosen(nextWeek)}
          hasPrev={prevWeek !== null}
          hasNext={nextWeek !== null}
        />
      ) : null}

      {error ? <SaveError message={error} /> : null}

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      ) : fixtures.length === 0 ? (
        <Empty message="This matchweek has no fixtures." />
      ) : !isOwn && state !== 'locked' ? (
        /* Defence in depth. The landing does not offer this card before the
           lock, and the server would return nothing anyway — but a route can be
           reached directly and must not imply the picks are simply missing. */
        <Empty message="These picks are hidden until the matchweek locks." />
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: theme.spacing.lg,
            paddingBottom: insets.bottom + theme.spacing.hero,
            gap: theme.spacing.sm,
          }}
        >
          {fixtures.map((f) => (
            <FixtureRow
              key={f.match_id}
              fixture={f}
              onScout={() => setScoutingFixtureId(f.match_id)}
              isResults={isResults}
              canEdit={canEdit}
              score={
                isOwn
                  ? scores[f.match_id] ?? { home: null, away: null }
                  : theirs?.scores.get(f.match_id) ?? { home: null, away: null }
              }
              outcome={isOwn ? outcomes[f.match_id] ?? null : theirs?.outcomes.get(f.match_id) ?? null}
              onScore={(side, v) => setScore(f.match_id, side, v)}
              onOutcome={(o) => setOutcome(f.match_id, o)}
            />
          ))}
        </ScrollView>
      )}

      {/* ⚠ ONE SHEET FOR THE WHOLE LIST, keyed on which fixture is open. One
          per row would mount a `Modal` per fixture, and the hook inside would
          fetch a scout report for ten matches nobody asked about. */}
      <MatchScoutSheet
        fixtureId={scoutingFixtureId}
        onClose={() => setScoutingFixtureId(null)}
      />
    </SafeAreaView>
  );
}

/**
 * ⚠ Shown, never swallowed. A 409 here means the database refused some or all
 * of the batch because the week locked — the values are still on screen and are
 * NOT what is stored, which is precisely the state a member must not be left in
 * unknowingly.
 */
function SaveError({ message }: { message: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        marginHorizontal: theme.spacing.lg,
        marginBottom: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radii.md,
        backgroundColor: withOpacity(theme.colors.red, 0.1),
        flexDirection: 'row',
        gap: 8,
        alignItems: 'flex-start',
      }}
    >
      <Icon name="exclamationmark.triangle.fill" color="red" size={13} />
      <Text variant="detail" style={{ flex: 1, color: theme.colors.red }}>
        {message}
      </Text>
    </View>
  );
}

/**
 * ‹ Matchweek 3 › — the season, browsed from inside the wizard.
 *
 * ⚠ The chip states what the WEEK is, not what you have done in it. "Picks
 * close Fri 7:00 pm" is a fact about the pool; a progress count belongs on the
 * predictions tab, where it is about one entry.
 */
function WeekBar({
  week,
  state,
  lockAt,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
}: {
  week: number;
  state: 'open' | 'locked' | 'future';
  lockAt: string | null;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
}) {
  const theme = useTheme();
  const tone = state === 'open' ? theme.colors.green : theme.colors.slate;
  const label =
    state === 'open'
      ? lockAt
        ? `Closes ${shortWhen(lockAt)}`
        : 'Open'
      : state === 'locked'
        ? 'Locked'
        : 'Not open yet';

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.lg,
      }}
    >
      <WeekArrow icon="chevron.left" onPress={onPrev} enabled={hasPrev} />
      <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
        <Text variant="cardTitle">Matchweek {week}</Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 9,
            paddingVertical: 3,
            borderRadius: theme.radii.pill,
            backgroundColor: withOpacity(tone, 0.12),
          }}
        >
          <Icon
            name={(state === 'open' ? 'lock.open' : state === 'locked' ? 'lock' : 'clock') as never}
            color={state === 'open' ? 'green' : 'slate'}
            size={9}
          />
          <Text variant="detail" style={{ color: tone }}>
            {label}
          </Text>
        </View>
      </View>
      <WeekArrow icon="chevron.right" onPress={onNext} enabled={hasNext} />
    </View>
  );
}

function WeekArrow({ icon, onPress, enabled }: { icon: string; onPress: () => void; enabled: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      haptic={false}
      /*
        ⚠ A PRESS, NOT A SELECTION. Stepping the matchweek reloads the whole
        fixture list — it is the same class of move as a bottom-nav tab, not the
        same class as choosing one club inside a card. Giving it the lighter
        `hapticSelection` would make navigating feel like picking.

        No `enabled` guard needed: `disabled` below already stops onPress, so
        the arrow at the end of the season stays silent as well as dimmed.
      */
      onPress={() => {
        hapticPress();
        onPress();
      }}
      disabled={!enabled}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.surface,
        opacity: !enabled ? 0.3 : pressed ? 0.7 : 1,
        ...theme.shadows.card,
      })}
    >
      <Icon name={icon as never} color="slate" size={13} />
    </Pressable>
  );
}

/** A short, device-local "when" — the same shape the predictions tab uses. */
function shortWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}

function Empty({ message }: { message: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.xl }}>
      <Text variant="body" color="slate" align="center">
        {message}
      </Text>
    </View>
  );
}

function FixtureRow({
  fixture,
  isResults,
  canEdit,
  score,
  outcome,
  onScore,
  onOutcome,
  onScout,
}: {
  fixture: LeagueMatch;
  isResults: boolean;
  canEdit: boolean;
  /** Opens the peek. ⚠ Never disabled with `canEdit` — see the button. */
  onScout: () => void;
  score: { home: number | null; away: number | null };
  outcome: Outcome | null;
  onScore: (side: 'home' | 'away', value: number) => void;
  onOutcome: (o: Outcome) => void;
}) {
  const theme = useTheme();
  // ⚠ Club name is `country_name` and the crest is `flag_url` — the positional
  // mapping `fixtureToMatch` applies so league fixtures can be drawn by
  // components written for national teams. Reaching for `name` yields undefined
  // and renders a blank, not an error.
  const home = fixture.home_team;
  const away = fixture.away_team;

  return (
    <View
      style={{
        padding: theme.spacing.md,
        borderRadius: theme.radii.lg,
        backgroundColor: theme.colors.surface,
        gap: theme.spacing.sm,
        ...theme.shadows.card,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Text variant="detail" color="slate" style={{ flex: 1 }}>
          {kickoff(fixture)}
        </Text>
        {fixture.is_completed ? (
          <Text variant="detail" color="slate">
            FT {fixture.home_score_ft}–{fixture.away_score_ft}
          </Text>
        ) : null}

        {/*
          ⚠⚠ IT IS NEVER DISABLED, AND NOT BY `canEdit`. The picker locks when
          the matchweek does, but a scout report is a read — it is worth MORE
          after the lock, when a member is looking back at what they filed, and
          a control that vanishes the moment the week closes teaches people it
          was never really theirs.

          ⚠ AND IT DOES NOT BLOCK THE PICK. It sits on the header row rather
          than beside the steppers, so the gesture to open it cannot be confused
          with the gesture to change a score.
        */}
        <Pressable
          onPress={onScout}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Scout ${fixture.home_team?.country_name ?? 'home'} against ${fixture.away_team?.country_name ?? 'away'}`}
          style={({ pressed }) => ({
            width: 28,
            height: 28,
            borderRadius: theme.radii.pill,
            backgroundColor: withOpacity(theme.colors.primary, 0.12),
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Icon name="binoculars" size={14} color="primary" />
        </Pressable>
      </View>

      {/*
        ⚠ TWO LAYOUTS, AND RESULTS DOES NOT DRAW THE CLUBS TWICE. At Scores the
        clubs label two steppers, so they are their own row. At Results the
        clubs ARE the buttons — rendering a name row above them would print
        every fixture twice and push the control off the card.
      */}
      {isResults ? (
        <OutcomePicker
          value={outcome}
          onChange={onOutcome}
          home={{
            name: home?.country_name ?? 'Home',
            shortName: home?.short_name ?? null,
            abbr: home?.country_code ?? null,
            crestUrl: home?.flag_url ?? null,
          }}
          away={{
            name: away?.country_name ?? 'Away',
            shortName: away?.short_name ?? null,
            abbr: away?.country_code ?? null,
            crestUrl: away?.flag_url ?? null,
          }}
          disabled={!canEdit}
        />
      ) : (
        /*
          ⚠ NAMES OUTBOARD, CRESTS INBOARD — the order Ryan specified, and it
          reads better than the mirror: each crest sits against the number it
          belongs to, so which box is whose needs no working out.
          `name · crest · [ ] · [ ] · crest · name`

          The budget, re-measured at 375pt on 2026-09-19 when the crests became
          colour bars: 319 after screen and card padding, less 99 for the
          scoreline block, 28 for the two 14pt bar slots and 16 of gaps leaves
          **88 a name** — up from 66.

          ⚠ AND THAT ENDED THE SHRINKING. At 66 the row was already scaling
          "Bournemouth" down to ~0.92 just to fit at 12pt, which is why the
          names read small. It needs 83.2 at 14pt and now has 88, so every name
          renders at full size. Everything longer ("Crystal Palace", "Nott'm
          Forest") is more than one word and breaks across two lines instead.

          ⚠ THE FIELDS ARE 42, DOWN FROM 44. Thickening the bar to 6 cost 4pt
          and the names had 4.8 of slack, so it came off the fields instead —
          they keep their full HEIGHT, which is the half of a tap target that
          matters when the thumb is travelling down a list.
        */
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <ClubName team={home} side="home" />
          <Crest team={home} />
          {/*
            ⚠ THE SCORELINE IS ONE THING, so it is one box with its own tighter
            spacing. Ryan asked for more air between the score inputs and the
            crests; giving the whole row that gap would have pushed the two
            numbers apart as well, and they belong together — the dash is
            between them precisely to say so.

            Fixed width by construction (44 + 4 + dash + 4 + 44), which is what
            keeps the block centred and both crests on the same x down the list.
          */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <TapScoreField
              value={score.home}
              onChange={(v) => onScore('home', v)}
              disabled={!canEdit}
              width={42}
            />
            <Text variant="detail" color="slate">
              –
            </Text>
            <TapScoreField
              value={score.away}
              onChange={(v) => onScore('away', v)}
              disabled={!canEdit}
              width={42}
            />
          </View>
          <Crest team={away} />
          <ClubName team={away} side="away" />
        </View>
      )}
    </View>
  );
}

/**
 * The club's colour, in a slot of its own.
 *
 * ⚠⚠ A FIXED-WIDTH SIBLING, not a child of the name. Ryan, 2026-09-03: *"the
 * logos should all be aligned straight down on either side of the scores."*
 * They were not, and could not be: the crest lived inside a `flex: 1` box with
 * the name, so its x drifted with the length of the word beside it and no two
 * rows agreed. Everything except the two names is now a fixed width, which
 * makes the row symmetric BY CONSTRUCTION — the score block lands dead centre
 * and both bars land on the same x on every card in the list.
 *
 * ⚠ IT WAS THE CREST UNTIL 2026-09-19. That was the provider's artwork
 * (drafts/2026-09-13_ip_exposure_audit.md §5). The slot narrowed from 26pt to
 * 14 with it, and the 24pt that freed went to the names (14pt) and then to the
 * bar itself (6×28). Fixed width either way, so the alignment this comment
 * argues for survives.
 */
function Crest({ team }: { team: LeagueMatch['home_team'] }) {
  // ⚠ THE CREST URL IS STILL THE KEY, even though nothing draws it any more:
  // `clubColorFromCrestUrl` reads the club's provider id out of the last path
  // segment. See mobile/lib/design/clubColors.ts.
  return (
    <View style={{ width: 14, alignItems: 'center' }}>
      <ClubBar url={team?.flag_url ?? null} height={28} />
    </View>
  );
}

/**
 * The club's name, outboard of its crest.
 *
 * ⚠ THE SHORT NAME, not the full one and not the three-letter code. Ryan:
 * *"it doesn't have to be the three-letter acronym — it could be Man United,
 * Man City."* Those forms are exactly what `shortClubName` already produces,
 * and the contract carries them in `short_name`; the code is right for the
 * Results control, where three buttons share a row, and wrong here.
 *
 * ⚠ `country_name` is the FULL name and the fallback — the World Cup field
 * names again. Every fixture in the three live seasons carries a `short_name`,
 * so the fallback should never fire.
 *
 * ⚠⚠ HOME IS RIGHT-ALIGNED, AWAY IS LEFT-ALIGNED — both toward their colour bar.
 *
 * This was CENTRED for one commit, on the reasoning that a short name like
 * "Leeds" would otherwise hang off an edge. That was backwards. Centring is
 * what made it hang: in a 66pt slot "Leeds" floated in the middle while
 * "Bournemouth" filled it, so the gap between a name and its own crest changed
 * on every row and nothing lined up down the list.
 *
 * Aligned toward the bar, the slot's inner edge is fixed — so every home
 * name ENDS on the same x and every away name BEGINS on the same x, all the
 * way down. Ryan, 2026-09-03: *"the last letter of the names matches all the
 * way down… the first letter of all the teams matches."*
 *
 * ⚠ The two slots stay the only flexible things in the row. Equal flex is what
 * holds the scoreline in the middle; the alignment only decides where the text
 * sits inside a slot whose edges are already fixed.
 */
function ClubName({ team, side }: { team: LeagueMatch['home_team']; side: 'home' | 'away' }) {
  const theme = useTheme();
  const label = team?.short_name?.trim() || team?.country_name || 'TBD';
  return (
    /*
      ⚠ 14pt SINCE 2026-09-19, MATCHING `OutcomePicker`. This was 12 because
      the names only had ~66pt: at 13 "Bournemouth" (the longest club name
      across the three live seasons that cannot wrap, being one word) needed to
      shrink to 0.84, under the 0.85 floor, so it would have truncated.

      The crests became 4pt colour bars and their slots went 26pt → 12, and the
      row gap went 8 → 4, which gives a name 88. "Bournemouth" needs 83.2 at
      14pt, so it fits at full size with 4.8 to spare — and nothing on the row
      is being scaled down any more.

      ⚠ THE TWO DEPTHS MUST AGREE. Results renders its names in a button at
      14pt; a member switching pools sees the same club at the same size. If one
      moves, move the other — Ryan asked for exactly this on 2026-09-19.

      ⚠ The shrink net stays as the backstop for a competition with a longer
      name than any of the 58 measured here. Floored at 0.85 so nothing can
      shrink into illegibility, and the two-line allowance still does the work
      for every multi-word name.
    */
    <Text
      variant="body"
      numberOfLines={2}
      adjustsFontSizeToFit
      minimumFontScale={0.85}
      style={{
        flex: 1,
        fontSize: 14,
        lineHeight: 17,
        color: theme.colors.ink,
        // Toward the bar: the home name ends against it, the away name starts
        // against it. That inner edge is fixed, so the column lines up.
        textAlign: side === 'home' ? 'right' : 'left',
      }}
    >
      {label}
    </Text>
  );
}

function kickoff(f: LeagueMatch): string {
  // ⚠ `status_detail` and `original_match_date` are what mark a postponement.
  // A moved game showing its old kickoff as though it were on is a bug both
  // surfaces have shipped before.
  if (f.original_match_date && f.status_detail) return f.status_detail;
  if (!f.match_date) return 'Date TBC';
  const d = new Date(f.match_date);
  if (Number.isNaN(d.getTime())) return 'Date TBC';
  return d.toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}
