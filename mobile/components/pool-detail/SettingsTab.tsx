import { useEffect, useMemo, useState, type ComponentType } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Text as RNText,
  TextInput,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { ConfirmDialog, Icon, Text, Pressable } from '@/components/ui';
import { CustomizeDesignCard } from '@/components/customize/CustomizeDesignCard';
import { router } from 'expo-router';

import {
  archivePool,
  fetchTableDeadline,
  stopParticipating,
  updateTableDeadline,
  type TableDeadlineStatus,
} from '@/lib/api';
import { useHomeData } from '@/lib/HomeDataProvider';
import { usePoolEntries } from '@/lib/usePoolEntries';
import type { PoolDetailInfo } from '@/lib/usePoolDetail';
import { supabase } from '@/lib/supabase';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

// Lazy native-module loads so this screen doesn't crash on dev clients that
// haven't been rebuilt with the new native deps. Falls back to non-functional
// stubs that surface a one-line "rebuild needed" alert.
let Clipboard: typeof import('expo-clipboard') | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Clipboard = require('expo-clipboard');
} catch {
  Clipboard = null;
}

let DateTimePicker: ComponentType<{
  value: Date;
  mode?: 'date' | 'time' | 'datetime' | 'countdown';
  display?: 'default' | 'spinner' | 'clock' | 'calendar' | 'compact' | 'inline';
  onChange?: (event: unknown, date?: Date) => void;
}> | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  DateTimePicker = require('@react-native-community/datetimepicker').default;
} catch {
  DateTimePicker = null;
}

type Props = {
  pool: PoolDetailInfo;
  onSaved?: () => void;
  onOpenScoring?: () => void;
};

type EditableState = {
  name: string;
  description: string;
  status: string;
  /** Join-ability, independent of `status` (migration 025). */
  acceptingMembers: boolean;
  isPrivate: boolean;
  maxEntries: number;
  maxParticipants: number;
  deadline: Date;
  // Fee tracking is implicit on entry_fee > 0 (matches the web's
  // semantics and the existing Pool Info card gate). The toggle below
  // is purely UX sugar: ON exposes the amount + currency editors and
  // saves the parsed amount; OFF clears entry_fee back to null on
  // save, which also hides the Fees tab from the admin tab bar.
  feesEnabled: boolean;
  // Kept as a string while editing so partial input ("12.") is valid
  // mid-typing — only parsed to a number at save time.
  entryFee: string;
  entryFeeCurrency: string;
};

// Mirrors the web SettingsTab currency dropdown options. Display label
// is the ISO code + symbol; the value stored in pools.entry_fee_currency
// is the bare ISO code.
const CURRENCY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'USD', label: 'USD ($)' },
  { code: 'EUR', label: 'EUR (€)' },
  { code: 'GBP', label: 'GBP (£)' },
  { code: 'CAD', label: 'CAD (C$)' },
  { code: 'AUD', label: 'AUD (A$)' },
  { code: 'MXN', label: 'MXN ($)' },
  { code: 'BRL', label: 'BRL (R$)' },
  { code: 'JPY', label: 'JPY (¥)' },
  { code: 'CHF', label: 'CHF (Fr)' },
  { code: 'BMD', label: 'BMD ($)' },
];

const JOIN_URL_BASE = 'https://sportpool.io/join/';

export function SettingsTab({ pool, onSaved, onOpenScoring }: Props) {
  const theme = useTheme();
  // Used after a successful pool delete to invalidate the home dashboard's
  // pool list so the deleted card disappears immediately when we navigate
  // back to the home tab.
  const { refresh: refreshHomeData } = useHomeData();
  // Drives the "Stop Participating" row's visibility. usePoolEntries
  // subscribes to pool_entries realtime for this user's member_id, so
  // the count updates live — the row disappears immediately when the
  // last entry is removed, with no manual refresh needed.
  const { entries: userEntries } = usePoolEntries(pool.poolId);
  const hasParticipation = userEntries.length > 0;

  const initial = useMemo<EditableState>(
    () => ({
      name: pool.poolName,
      description: pool.description ?? '',
      status: pool.status,
      acceptingMembers: pool.acceptingMembers ?? true,
      isPrivate: pool.isPrivate,
      maxEntries: pool.maxEntriesPerUser,
      maxParticipants: pool.maxParticipants ?? 0,
      // ⚠ WHICH COLUMN THIS EDITS DEPENDS ON THE POOL — see `handleSave`.
      deadline: (pool.leagueMode === 'table' ? pool.leagueTableLockAt : pool.predictionDeadline)
        ? new Date((pool.leagueMode === 'table' ? pool.leagueTableLockAt : pool.predictionDeadline)!)
        : new Date(),
      feesEnabled: (pool.entryFee ?? 0) > 0,
      entryFee: pool.entryFee != null && pool.entryFee > 0 ? String(pool.entryFee) : '',
      entryFeeCurrency: pool.entryFeeCurrency || 'USD',
    }),
    [pool],
  );

  // ⚠ `leagueMode`, but only after `isLeague` has already decided the card is
  // shown at all — a pool can carry a season with a NULL mode.
  const isTableMode = pool.isLeague && pool.leagueMode === 'table';
  // ⚠ `isLeague` first, then the mode — two production pools carry a season with
  // a NULL mode, and a NULL must never be read as "this is Last Man Standing".
  const isLmsMode = pool.isLeague && pool.leagueMode === 'last_man_standing';
  // ⚠ `isLeague` first, then the mode — same rule as the two above.
  const isShowdownMode = pool.isLeague && pool.leagueMode === 'showdown';

  const [edit, setEdit] = useState<EditableState>(initial);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [showDeadlinePicker, setShowDeadlinePicker] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  // No delete state: "Delete Pool" was removed in favour of a reversible
  // archive (decision 2026-07-25, migration 040). True deletion is a
  // service-role support action. Do not re-add a delete control here.
  // Stop Participating uses two ConfirmDialog instances — one to ask,
  // one to acknowledge. `stopParticipatingBusy` keeps both the
  // destructive-confirm and any reopen-of-row gated while the API call
  // is in flight. `stopParticipatingSummary` carries the post-success
  // body text (carries the entry-count returned by the endpoint).
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [stopParticipatingBusy, setStopParticipatingBusy] = useState(false);
  const [stopParticipatingSummary, setStopParticipatingSummary] = useState<string | null>(
    null,
  );
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [stopParticipatingError, setStopParticipatingError] = useState<string | null>(
    null,
  );

  // Parse the in-progress fee string to its numeric form (or null when
  // empty / NaN) so the dirty check matches what handleSave will actually
  // persist — typing "12." vs "12" both round to 12 and shouldn't read
  // as a change. Currency only matters when fees are enabled.
  const editFeeNum = (() => {
    const n = parseFloat(edit.entryFee);
    return Number.isFinite(n) && n > 0 ? n : null;
  })();
  const initialFeeNum = (() => {
    const n = parseFloat(initial.entryFee);
    return Number.isFinite(n) && n > 0 ? n : null;
  })();
  const editEffectiveFee = edit.feesEnabled ? editFeeNum : null;
  const initialEffectiveFee = initial.feesEnabled ? initialFeeNum : null;
  const hasChanges =
    edit.name !== initial.name ||
    edit.description !== initial.description ||
    edit.status !== initial.status ||
    edit.acceptingMembers !== initial.acceptingMembers ||
    edit.isPrivate !== initial.isPrivate ||
    edit.maxEntries !== initial.maxEntries ||
    edit.maxParticipants !== initial.maxParticipants ||
    edit.deadline.getTime() !== initial.deadline.getTime() ||
    editEffectiveFee !== initialEffectiveFee ||
    (editEffectiveFee !== null && edit.entryFeeCurrency !== initial.entryFeeCurrency);

  async function handleCopy(kind: 'code' | 'link') {
    if (!Clipboard) {
      Alert.alert(
        'Rebuild needed',
        'Copy uses a native module that ships in the next dev build.',
      );
      return;
    }
    const value = kind === 'code' ? pool.poolCode : `${JOIN_URL_BASE}${pool.poolCode}`;
    await Clipboard.setStringAsync(value);
    setCopiedKey(kind);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function handleSave() {
    if (!hasChanges || saving) return;
    setSaving(true);
    try {
      const updates: Record<string, unknown> = {
        pool_name: edit.name.trim(),
        description: edit.description.trim() || null,
        status: edit.status,
        accepting_members: edit.acceptingMembers,
        is_private: edit.isPrivate,
        // Forced, not merely un-offered: hiding a control does not stop it
        // submitting the state it was already holding.
        max_entries_per_user: pool.isLeague ? 1 : edit.maxEntries,
        max_participants: edit.maxParticipants > 0 ? edit.maxParticipants : null,
        // ⚠ NEVER ON A LEAGUE POOL, AND THIS IS NOT TIDINESS.
        //
        // `prediction_deadline` is a real deadline for a World Cup pool. On a
        // LEAGUE pool it is a SENTINEL: the create route sets it to the season's
        // last kickoff because the column is NOT NULL and a league locks per
        // matchweek, and it sits there so `isDeadlinePassed` reads false all
        // season.
        //
        // `computeReveal` turns a PASSED `prediction_deadline` into
        // `{ revealed: true, scope: 'all' }` (lib/predictions/revealGate.ts) —
        // every member's entire entry, every matchweek, shown to the whole pool.
        // So an admin nudging this field on a league pool could open everybody's
        // picks. The web stopped writing it here for that reason; mobile was
        // still doing it.
        //
        // Table mode's real deadline goes through `/table-deadline` below, which
        // announces the move. Every other league mode has no single deadline to
        // edit at all — it locks per matchweek — so the card is hidden.
        ...(pool.isLeague ? {} : { prediction_deadline: edit.deadline.toISOString() }),
        // Implicit toggle: a positive entry_fee means fee tracking is on;
        // null means it's off (Fees tab hides, Pool Info card hides). The
        // currency is always persisted so re-enabling later remembers
        // the admin's last choice.
        entry_fee: editEffectiveFee,
        entry_fee_currency: edit.entryFeeCurrency,
      };
      const { error } = await supabase.from('pools').update(updates).eq('pool_id', pool.poolId);
      if (error) throw error;
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
      onSaved?.();
    } catch (err) {
      Alert.alert("Couldn't save", err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setSaving(false);
    }
  }

  // "Stop Participating" — admin-only action that pulls the admin out of
  // the competition without removing them from the pool. They keep the
  // admin role, the settings tab, banter access, etc. Only their
  // pool_entries (and the cascading predictions / scores / bracket picks
  // — every child of pool_entries is ON DELETE CASCADE) get cleaned up,
  // so they no longer appear on the leaderboard. This is NOT a "leave"
  // event — no pool_membership_events row is written and no
  // pool_left / pool_removed activity card is generated.
  //
  // Routed through /api/pools/[pool_id]/stop-participating rather than a
  // direct client-side supabase.delete on pool_entries because three of
  // the cascade children (bonus_scores, match_scores, player_scores)
  // have RLS enabled with no user-facing DELETE policy. A client
  // cascade would get rejected by those children and roll back the
  // whole transaction — producing the original "Unknown error" Alert
  // (PostgrestError isn't a real Error subclass so `instanceof Error`
  // returned false and we fell through to the generic fallback). The
  // server endpoint uses the admin client to bypass RLS, same pattern
  // as /leave and /api/notifications/member-removed.
  // "Stop Participating" — admin-only action that pulls the admin out of
  // the competition without removing them from the pool. They keep the
  // admin role, the settings tab, banter access, etc. Only their
  // pool_entries (and the cascading predictions / scores / bracket picks
  // — every child of pool_entries is ON DELETE CASCADE) get cleaned up,
  // so they no longer appear on the leaderboard. This is NOT a "leave"
  // event — no pool_membership_events row is written and no
  // pool_left / pool_removed activity card is generated.
  //
  // Routed through /api/pools/[pool_id]/stop-participating rather than a
  // direct client-side supabase.delete on pool_entries because three of
  // the cascade children (bonus_scores, match_scores, player_scores)
  // have RLS enabled with no user-facing DELETE policy. A client
  // cascade would get rejected by those children and roll back the
  // whole transaction. The server endpoint uses the admin client to
  // bypass RLS, same pattern as /leave and /api/notifications/member-removed.
  async function performStopParticipating() {
    setStopParticipatingBusy(true);
    try {
      const result = await stopParticipating(pool.poolId);
      // ⚠ NO CLIENT RE-RANK. The server re-ranks inside /stop-participating
      // (2026-12-08). The `fetch('/api/…/recalculate')` that used to sit here
      // was a RELATIVE URL, which React Native cannot resolve, so it never
      // reached the server. Don't reintroduce it (see /recalculate's header).
      // Refresh the home dashboard (your card's entry list shrinks)
      // and the in-screen pool detail (leaderboard re-renders without
      // your standings). usePoolEntries' realtime sub already removes
      // the row from the PredictionsTab + collapses the Stop
      // Participating row here; the refreshes below are
      // belt-and-suspenders for surfaces that don't subscribe directly.
      void refreshHomeData();
      onSaved?.();
      // Build the post-success summary. The count comes from the
      // endpoint so the user knows exactly what was removed.
      const count = result?.removed_entries ?? 0;
      setStopParticipatingSummary(
        count > 0
          ? `${count} ${count === 1 ? 'entry' : 'entries'} and the associated predictions and scores have been removed from ${pool.poolName}. You're still the admin.`
          : `You're still the admin of ${pool.poolName}.`,
      );
      setShowStopConfirm(false);
    } catch (err) {
      // Robust message extraction: PostgrestError-shaped errors don't
      // pass `instanceof Error` so we have to probe `.message` on a
      // plain object too. Without this the Alert previously read
      // "Unknown error", which is what hid the original RLS failure.
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            && typeof (err as { message: unknown }).message === 'string'
            ? (err as { message: string }).message
            : 'Unknown error';
      setShowStopConfirm(false);
      setStopParticipatingError(message);
    } finally {
      setStopParticipatingBusy(false);
    }
  }

  function handleArchive() {
    setShowArchiveConfirm(true);
  }

  // Archive goes through the API, which stamps archived_at, writes the audit
  // row and tells every member. The previous version wrote status='completed'
  // straight from the app — which was a lie (it overwrote the competition
  // lifecycle) and told nobody.
  async function performArchive() {
    setShowArchiveConfirm(false);
    try {
      await archivePool(pool.poolId);
      // Refresh the home dashboard first so the archived pool is already gone
      // from the list by the time we land back on the home tab.
      void refreshHomeData();
      onSaved?.();
      router.replace('/(tabs)');
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Unknown error');
    }
  }

  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: hasChanges || savedFlash ? 90 : theme.spacing.xxxl,
        gap: theme.spacing.lg,
      }}
    >
      {/* Share & Invite — QR is inline (not behind a modal) so an admin
          can hold the phone up and let someone scan immediately without
          an extra tap. Pool code sits directly under as the spoken /
          typed fallback. */}
      <Card>
        <Caption>Share & Invite</Caption>
        <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
          {/* White QR card — solid background per QR best practice
              (consistent contrast regardless of card theme). */}
          <View
            style={{
              padding: theme.spacing.md,
              borderRadius: theme.radii.lg,
              backgroundColor: '#FFFFFF',
              ...theme.shadows.card,
            }}
          >
            {/* QR foreground is intentionally hard-coded — `theme.colors.ink`
                flips to near-white in dark mode, which would render the
                code invisible against the (also white) QR background and
                break scanning. QR contrast must stay dark-on-light
                regardless of the user's system theme. */}
            <QRCode
              value={`${JOIN_URL_BASE}${pool.poolCode}`}
              size={180}
              color="#1B2340"
              backgroundColor="#FFFFFF"
            />
          </View>
          <View style={{ alignItems: 'center', gap: 2 }}>
            <RNText
              style={{
                fontFamily: fontFamilies.medium,
                fontSize: 13,
                color: theme.colors.slate,
              }}
            >
              Pool Code
            </RNText>
            <RNText
              style={{
                fontFamily: fontFamilies.bold,
                fontSize: 22,
                color: theme.colors.ink,
                fontVariant: ['tabular-nums'],
                letterSpacing: 2,
                textAlign: 'center',
                // Android's text-measurement doesn't include the trailing
                // letter-spacing in the Text node's content width — the
                // last glyph gets clipped. iOS measures correctly so the
                // fix is Android-only. paddingRight matches the
                // letterSpacing value to give the trailing space room.
                ...Platform.select({ android: { paddingRight: 2 }, default: {} }),
              }}
            >
              {pool.poolCode}
            </RNText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <ShareButton
            label={copiedKey === 'code' ? 'Copied!' : 'Copy Code'}
            active={copiedKey === 'code'}
            icon={copiedKey === 'code' ? 'checkmark' : 'doc.on.doc'}
            onPress={() => handleCopy('code')}
          />
          <ShareButton
            label={copiedKey === 'link' ? 'Copied!' : 'Copy Link'}
            active={copiedKey === 'link'}
            icon={copiedKey === 'link' ? 'checkmark' : 'link'}
            onPress={() => handleCopy('link')}
          />
        </View>
      </Card>

      {/* Customize Design — second, under Share & Invite (Ryan, 2026-12-20), as on the website. */}
      <CustomizeDesignCard pool={pool} />

      {/* Pool Info */}
      <Card>
        <Caption>Pool Info</Caption>
        <FieldRow label="Name">
          <TextInputBox
            value={edit.name}
            onChange={(v) => setEdit({ ...edit, name: v })}
            placeholder="Pool name"
          />
        </FieldRow>
        <FieldRow label="Description">
          <TextInputBox
            value={edit.description}
            onChange={(v) => setEdit({ ...edit, description: v })}
            placeholder="What's this pool about?"
            multiline
          />
        </FieldRow>
      </Card>

      {/* Status — lifecycle only. 'Closed' used to live here meaning "no new
          members"; that join-ability concept now has its own card below
          (migration 025). */}
      <Card>
        <Caption>Status</Caption>
        <SegmentedPicker
          value={edit.status}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'completed', label: 'Completed' },
          ]}
          onChange={(v) => setEdit({ ...edit, status: v })}
        />
        <RNText
          style={{
            fontFamily: fontFamilies.regular,
            fontSize: 12,
            color: theme.colors.slate,
          }}
        >
          {statusDescription(edit.status)}
        </RNText>
      </Card>

      {/* New members — independent of status */}
      <Card>
        <Caption>New Members</Caption>
        <SegmentedPicker
          value={edit.acceptingMembers ? 'yes' : 'no'}
          options={[
            { value: 'yes', label: 'Accepting' },
            { value: 'no', label: 'Not accepting' },
          ]}
          onChange={(v) => setEdit({ ...edit, acceptingMembers: v === 'yes' })}
        />
        <RNText
          style={{
            fontFamily: fontFamilies.regular,
            fontSize: 12,
            color: theme.colors.slate,
          }}
        >
          {edit.acceptingMembers
            ? 'Anyone with the code can join.'
            : 'No new members can join. The pool stays visible to existing members.'}
        </RNText>
        {/*
          ⚠ IN SHOWDOWN THIS CONTROL HAS A CONSEQUENCE NO OTHER MODE HAS. The
          join route calls `regenerateDuelSchedule` (verified: join/route.ts),
          so accepting a member REDRAWS every duel that has not been played. An
          admin toggling this is deciding whether the season's fixture list
          stays as it is.

          The two protections are worth stating because they are what make it
          safe: a settled duel is never rewritten, and migration 100 leaves the
          matchweek in progress alone — so nobody's opponent changes after they
          have picked.
        */}
        {isShowdownMode && edit.acceptingMembers ? (
          <RNText
            style={{
              fontFamily: fontFamilies.regular,
              fontSize: 12,
              lineHeight: 17,
              color: theme.colors.slate,
              marginTop: theme.spacing.sm,
            }}
          >
            Accepting a new member redraws every duel that has not been played yet. Results
            already settled are never rewritten, and the matchweek in progress is left alone —
            a joiner starts from the following one.
          </RNText>
        ) : null}
      </Card>

      {/* Visibility */}
      <Card>
        <Caption>Visibility</Caption>
        <SegmentedPicker
          value={edit.isPrivate ? 'private' : 'public'}
          options={[
            { value: 'public', label: 'Public' },
            { value: 'private', label: 'Private' },
          ]}
          onChange={(v) => setEdit({ ...edit, isPrivate: v === 'private' })}
        />
        <RNText
          style={{
            fontFamily: fontFamilies.regular,
            fontSize: 12,
            color: theme.colors.slate,
          }}
        >
          {/* ⚠ THESE TWO USED TO SAY THE SAME THING — "only people with the
              pool code" and "anyone with the pool code" — so the control
              described no difference at all. `is_private` is what Discover
              filters on (`useDiscoverPools` and `/api/pools/search` both
              `.eq('is_private', false)`), so PUBLIC means findable WITHOUT a
              code. The web has always said so; this now matches it. */}
          {edit.isPrivate
            ? 'Only people with the pool code can join. It stays out of Discover.'
            : 'Listed in Discover, so people can find and join it without a code.'}
        </RNText>
      </Card>

      {/* Prediction Entries
          ⚠ NOT OFFERED ON A LEAGUE POOL — one entry per member, always.
          Nothing pinned it before: an admin could set 3 on a table pool and the
          second entry would be unreachable for ever, because the picker and
          `/table-prediction` both resolve to the member's FIRST entry. It would
          sit at 0 all season. Showdown is worse — the draw is per entry, so a
          member would be drawn against people twice with one side unplayable.
          Every league pool in production is already at 1. */}
      {pool.isLeague ? null : (
      <Card>
        <Caption>Prediction Entries</Caption>
        <RNText
          style={{
            fontFamily: fontFamilies.regular,
            fontSize: 12,
            color: theme.colors.slate,
          }}
        >
          Allow members to submit multiple prediction entries. Each is scored independently on the leaderboard.
        </RNText>
        <RNText
          style={{
            fontFamily: fontFamilies.medium,
            fontSize: 12,
            color: theme.colors.slate,
            marginTop: 4,
          }}
        >
          Max entries per member
        </RNText>
        <EntryCountPicker
          value={edit.maxEntries}
          onChange={(v) => setEdit({ ...edit, maxEntries: v })}
        />
        {edit.maxEntries > 1 ? (
          <InfoBox>
            Members can create up to {edit.maxEntries} entries (e.g. "Serious", "Fun"). Each appears as its own row on the leaderboard.
          </InfoBox>
        ) : null}
      </Card>
      )}

      {/* Max members */}
      <Card>
        <Caption>Max Members</Caption>
        <SettingsRow
          label="Cap on total members"
          subtitle={edit.maxParticipants === 0 ? 'No limit' : undefined}
        >
          <Stepper
            value={edit.maxParticipants}
            min={0}
            max={500}
            step={edit.maxParticipants < 20 ? 1 : 10}
            onChange={(v) => setEdit({ ...edit, maxParticipants: v })}
          />
        </SettingsRow>
        {/*
          ⚠ AN ODD ROSTER MEANS A BYE, EVERY WEEK, FOR SOMEBODY. The circle
          method pads an odd entry count with a NULL partner (migration 083) and
          rotates it, so the cap an admin chooses decides whether byes exist at
          all. Worth saying at the moment they choose it rather than leaving
          them to notice in November.

          ⚠ It reads the CAP, which is what the admin controls here — the live
          roster can be odd under an even cap. Saying "you have an odd number
          today" would be a different claim from a different source.
        */}
        {isShowdownMode && edit.maxParticipants > 0 && edit.maxParticipants % 2 === 1 ? (
          <RNText
            style={{
              fontFamily: fontFamilies.regular,
              fontSize: 12,
              lineHeight: 17,
              color: theme.colors.slate,
              marginTop: theme.spacing.sm,
            }}
          >
            An odd number of members means one person sits out each matchweek. The bye rotates so
            everybody gets the same number, and it is worth the same as a tie.
          </RNText>
        ) : null}
      </Card>

      {/*
        ⚠ THE DEADLINE CARD IS NOT UNIVERSAL.
        · World Cup — `prediction_deadline`, edited here, as always.
        · Table mode — its own card below, writing `league_table_lock_at`
          through a route that announces the move.
        · Pick'em / Showdown / LMS — HIDDEN. They lock per MATCHWEEK, so there
          is no single date to edit; the field that looks like one is the
          sentinel described in `handleSave`, and offering it invites the exact
          edit that reveals everybody's picks.
      */}
      {isTableMode ? (
        <TableDeadlineCard
          poolId={pool.poolId}
          lockAt={pool.leagueTableLockAt}
          onMoved={onSaved}
        />
      ) : null}

      {/*
        ⚠ THE ABSENCE NEEDS A SENTENCE. Three cards an admin has seen on every
        other pool — the deadline, prediction entries, scoring config — are gone
        from this screen, and nothing said why. An admin hunting a setting that
        does not exist is a support question, and "it isn't there" is a worse
        answer than the reason.

        Nothing here is editable, deliberately: this mode has no prices
        (`league_pool_settings` holds `table_*` columns only), no date to set
        (the lock is each matchweek's own), and no round length to choose (a
        round ends when one player is left). Saying so plainly is the whole
        card — it is the mechanism written out, not a placeholder for controls
        that are coming.
      */}
      {isLmsMode ? <LmsRulesCard /> : null}

      {/*
        ⚠ THE SAME ABSENCE, AND IT NEEDED THE SAME SENTENCE. A Showdown admin
        loses the deadline card, the entries card and scoring config exactly as
        an LMS admin does, and until now only LMS said why. An admin hunting a
        setting that does not exist is a support question, and "it isn't there"
        is a worse answer than the reason.

        ⚠ THE DRAW IS THE POINT OF THIS CARD. It is the one thing an admin might
        reasonably expect to control and must not: it is made at pool creation
        by the circle method, and regenerating it is something JOINING and
        LEAVING do, not something a person does. Saying so also forecloses the
        support question that follows — "can you tell me who I've got next".
      */}
      {isShowdownMode ? <ShowdownRulesCard /> : null}

      {pool.isLeague ? null : (
      <Card>
        <Caption>
          {pool.predictionMode === 'progressive' ? 'Group Stage Deadline' : 'Prediction Deadline'}
        </Caption>
        {pool.predictionMode === 'progressive' ? (
          <InfoBox>
            Round deadlines are managed separately. This deadline applies to the initial group stage.
          </InfoBox>
        ) : null}
        <Pressable
          onPress={() => {
            if (!DateTimePicker) {
              Alert.alert(
                'Rebuild needed',
                'Date picker uses a native module that ships in the next dev build.',
              );
              return;
            }
            setShowDeadlinePicker(true);
          }}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: theme.spacing.sm,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text variant="body" color="slate">
            Locks at
          </Text>
          <RNText
            style={{
              fontFamily: fontFamilies.bold,
              fontSize: 14,
              color: theme.colors.ink,
            }}
          >
            {formatDeadline(edit.deadline)}
          </RNText>
        </Pressable>
        {showDeadlinePicker && DateTimePicker ? (
          <DateTimePicker
            value={edit.deadline}
            mode="datetime"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(_e: unknown, picked?: Date) => {
              if (Platform.OS !== 'ios') setShowDeadlinePicker(false);
              if (picked) setEdit({ ...edit, deadline: picked });
            }}
          />
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: theme.spacing.xs,
            justifyContent: 'flex-end',
          }}
        >
          <QuickDeadlineButton
            label="Tournament Start"
            onPress={() => setEdit({ ...edit, deadline: TOURNAMENT_START })}
          />
          <QuickDeadlineButton
            label="1 Day Before"
            onPress={() => setEdit({ ...edit, deadline: addHours(TOURNAMENT_START, -24) })}
          />
          <QuickDeadlineButton
            label="1 Week Before"
            onPress={() => setEdit({ ...edit, deadline: addHours(TOURNAMENT_START, -168) })}
          />
        </View>
        <DeadlineCountdown deadline={pool.predictionDeadline} />
      </Card>
      )}

      {/*
        ⚠ `pool_settings` IS THE WORLD CUP'S TABLE. This screen edits group
        bonuses, bracket pairings and a top scorer; a league pool's prices live
        in `league_pool_settings` and are read by `league_score_table`. Offering
        it on a league pool is offering an admin controls that change nothing —
        worse than absent, because they appear to work.
      */}
      {pool.isLeague ? null : <ScoringConfigCard onPress={onOpenScoring} />}

      {/* Entry Fees — explicit toggle on top of the entry_fee column.
          Disabled clears the fee on save and hides the Fees tab in the
          pool detail; enabled exposes the amount + currency editors. */}
      <Card>
        <Caption>Entry Fees</Caption>
        <RNText
          style={{
            fontFamily: fontFamilies.regular,
            fontSize: 12,
            color: theme.colors.slate,
          }}
        >
          Track per-entry fees and payments. When off, the Fees tab is hidden and no fee info shows on the pool.
        </RNText>
        <SegmentedPicker
          value={edit.feesEnabled ? 'on' : 'off'}
          options={[
            { value: 'off', label: 'Disabled' },
            { value: 'on', label: 'Enabled' },
          ]}
          onChange={(v) => setEdit({ ...edit, feesEnabled: v === 'on' })}
        />
        {edit.feesEnabled ? (
          <>
            <FieldRow label="Fee per entry">
              <FeeAmountInput
                value={edit.entryFee}
                onChange={(v) => setEdit({ ...edit, entryFee: v })}
                currency={edit.entryFeeCurrency}
              />
            </FieldRow>
            <FieldRow label="Currency">
              <CurrencyPicker
                value={edit.entryFeeCurrency}
                onChange={(v) => setEdit({ ...edit, entryFeeCurrency: v })}
              />
            </FieldRow>
            {editFeeNum !== null ? (
              <InfoBox>
                Each entry will cost{' '}
                {formatFeeForPreview(editFeeNum, edit.entryFeeCurrency)}. Track payments in the Fees tab.
              </InfoBox>
            ) : (
              <InfoBox>Enter an amount above to start tracking fees.</InfoBox>
            )}
          </>
        ) : null}
      </Card>

      {/* Danger Zone */}
      <Card>
        <RNText
          style={{
            fontFamily: fontFamilies.bold,
            fontSize: 11,
            color: theme.colors.redText,
            letterSpacing: 0.5,
            textTransform: 'uppercase',
          }}
        >
          Danger Zone
        </RNText>
        {/* Only surface "Stop Participating" while there are entries to
            remove — once `userEntries.length === 0` (either after the
            user just tapped this row, or because they were always an
            admin-only member with no entries), the action is a no-op
            and would confuse them. usePoolEntries' realtime sub keeps
            this gate accurate without a manual refresh. */}
        {hasParticipation ? (
          <DangerRow
            icon="person.crop.circle.badge.minus"
            title="Stop Participating"
            subtitle="Delete your entries; stay on as admin"
            color={theme.colors.amberText}
            onPress={() => setShowStopConfirm(true)}
          />
        ) : null}
        <DangerRow
          icon="archivebox"
          title="Archive Pool"
          subtitle="Files it away for everyone; you can restore it"
          color={theme.colors.amberText}
          onPress={handleArchive}
        />
      </Card>

      {hasChanges || savedFlash ? (
        <SaveBar saving={saving} flashSaved={savedFlash} onSave={handleSave} />
      ) : null}

      {/* Destructive confirm — asks "really?" before clearing entries.
          Same floating-card chrome as the PromptDialog in PredictionsTab,
          via the shared ConfirmDialog primitive. */}
      <ConfirmDialog
        visible={showStopConfirm}
        title="Stop Participating"
        description={`Remove your entries from ${pool.poolName}? Your predictions, standings, and scores will be deleted, but you'll stay on as admin managing the pool.`}
        cancelLabel="Cancel"
        confirmLabel="Stop Participating"
        destructive
        busy={stopParticipatingBusy}
        onCancel={() => setShowStopConfirm(false)}
        onConfirm={() => void performStopParticipating()}
      />

      {/* Post-success acknowledgement — single-button dialog so the
          user has a clear "got it" moment. Tells them how many entries
          were removed and that they're still the admin. */}
      <ConfirmDialog
        visible={stopParticipatingSummary !== null}
        title="You're no longer participating"
        description={stopParticipatingSummary ?? ''}
        confirmLabel="OK"
        onConfirm={() => setStopParticipatingSummary(null)}
      />

      {/* Failure path — kept on the same primitive so error feedback
          uses the same visual language as the success path. */}
      <ConfirmDialog
        visible={stopParticipatingError !== null}
        title="Couldn't update participation"
        description={stopParticipatingError ?? ''}
        confirmLabel="OK"
        destructive
        onConfirm={() => setStopParticipatingError(null)}
      />

      <ConfirmDialog
        visible={showArchiveConfirm}
        title="Archive Pool"
        description="Nothing is deleted. The pool moves to Archived in everyone's profile, read-only, and stops counting toward trophies and stats until it's restored. Every member will be told that you archived it. You can restore it at any time."
        cancelLabel="Cancel"
        confirmLabel="Archive"
        destructive
        onCancel={() => setShowArchiveConfirm(false)}
        onConfirm={() => void performArchive()}
      />

      <ConfirmDialog
        visible={archiveError !== null}
        title="Couldn't archive"
        description={archiveError ?? ''}
        confirmLabel="OK"
        destructive
        onConfirm={() => setArchiveError(null)}
      />
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.lg,
        padding: theme.spacing.lg,
        gap: 10,
        ...theme.shadows.card,
      }}
    >
      {children}
    </View>
  );
}

function Caption({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <RNText
      style={{
        fontFamily: fontFamilies.bold,
        fontSize: 11,
        color: theme.colors.slate,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
      }}
    >
      {children}
    </RNText>
  );
}

function Divider() {
  const theme = useTheme();
  return (
    <View
      style={{
        height: 0.5,
        backgroundColor: withOpacity(theme.colors.silver, 0.5),
        marginVertical: 4,
      }}
    />
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <RNText
        style={{
          fontFamily: fontFamilies.medium,
          fontSize: 12,
          color: theme.colors.slate,
        }}
      >
        {label}
      </RNText>
      {children}
    </View>
  );
}

function SettingsRow({
  label,
  subtitle,
  children,
}: {
  label: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingVertical: 4,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <RNText
          style={{ fontFamily: fontFamilies.semibold, fontSize: 14, color: theme.colors.ink }}
        >
          {label}
        </RNText>
        {subtitle ? (
          <RNText
            style={{
              fontFamily: fontFamilies.regular,
              fontSize: 11,
              color: theme.colors.slate,
            }}
          >
            {subtitle}
          </RNText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function TextInputBox({
  value,
  onChange,
  placeholder,
  multiline,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  const theme = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.slate}
      multiline={multiline}
      style={{
        fontFamily: fontFamilies.regular,
        fontSize: 14,
        color: theme.colors.ink,
        backgroundColor: theme.colors.mist,
        borderRadius: theme.radii.sm,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: multiline ? theme.spacing.sm : 10,
        minHeight: multiline ? 60 : undefined,
        textAlignVertical: multiline ? 'top' : 'auto',
      }}
    />
  );
}

function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
      }}
    >
      <StepperButton
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - step))}
        icon="minus"
      />
      <RNText
        style={{
          minWidth: 40,
          textAlign: 'center',
          fontFamily: fontFamilies.bold,
          fontSize: 16,
          color: theme.colors.ink,
          fontVariant: ['tabular-nums'],
        }}
      >
        {value === 0 ? '∞' : value}
      </RNText>
      <StepperButton
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + step))}
        icon="plus"
      />
    </View>
  );
}

function StepperButton({
  disabled,
  onPress,
  icon,
}: {
  disabled: boolean;
  onPress: () => void;
  icon: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: withOpacity(theme.colors.ink, 0.06),
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.3 : pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} tint={theme.colors.ink} size={14} weight="bold" />
    </Pressable>
  );
}

function ShareButton({
  label,
  active,
  icon,
  onPress,
}: {
  label: string;
  active: boolean;
  icon: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const color = active ? theme.colors.greenText : theme.colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: theme.radii.sm,
        backgroundColor: active
          ? withOpacity(theme.colors.green, 0.12)
          : withOpacity(theme.colors.primary, 0.12),
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} tint={color} size={12} weight="semibold" />
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: 13,
          color,
        }}
      >
        {label}
      </RNText>
    </Pressable>
  );
}

function SaveBar({
  saving,
  flashSaved,
  onSave,
}: {
  saving: boolean;
  flashSaved: boolean;
  onSave: () => void;
}) {
  const theme = useTheme();
  const color = flashSaved ? theme.colors.greenText : theme.colors.primary;
  return (
    <View
      style={{
        position: 'absolute',
        left: theme.spacing.lg,
        right: theme.spacing.lg,
        bottom: theme.spacing.md,
      }}
    >
      <Pressable
        onPress={onSave}
        disabled={saving || flashSaved}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.spacing.sm,
          paddingVertical: 14,
          borderRadius: theme.radii.md,
          backgroundColor: withOpacity(color, 0.2),
          borderWidth: 1,
          borderColor: withOpacity(color, 0.3),
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {flashSaved ? (
          <Icon name="checkmark" tint={color} size={14} weight="bold" />
        ) : null}
        <RNText
          style={{
            fontFamily: fontFamilies.bold,
            fontSize: 14,
            color,
          }}
        >
          {flashSaved ? 'Saved' : saving ? 'Saving…' : 'Save Changes'}
        </RNText>
      </Pressable>
    </View>
  );
}

// World Cup 2026 kickoff (matches iOS Settings tab tournamentStartDate).
const TOURNAMENT_START = new Date('2026-06-11T13:00:00');

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3600 * 1000);
}

// Lifecycle only — whether new members can join is a separate axis, described
// by its own card (migration 025).
function statusDescription(status: string): string {
  switch (status) {
    case 'open':
      return 'Pool is running.';
    case 'completed':
      return 'Tournament is over. No new activity allowed.';
    default:
      return '';
  }
}

function SegmentedPicker<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: theme.colors.mist,
        borderRadius: theme.radii.md,
        padding: 3,
        gap: 3,
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => ({
              flex: 1,
              paddingVertical: 8,
              borderRadius: theme.radii.md - 3,
              backgroundColor: active ? theme.colors.surface : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.8 : 1,
              shadowColor: '#000',
              shadowOpacity: active ? 0.08 : 0,
              shadowRadius: 4,
              shadowOffset: { width: 0, height: 1 },
            })}
          >
            <RNText
              style={{
                fontFamily: active ? fontFamilies.bold : fontFamilies.medium,
                fontSize: 13,
                color: active ? theme.colors.ink : theme.colors.slate,
              }}
            >
              {opt.label}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

function EntryCountPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        borderRadius: theme.radii.md,
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
        const active = n === value;
        return (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            style={({ pressed }) => ({
              flex: 1,
              paddingVertical: 10,
              backgroundColor: active ? theme.colors.primaryFill : theme.colors.mist,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <RNText
              style={{
                fontFamily: active ? fontFamilies.bold : fontFamilies.regular,
                fontSize: 13,
                color: active ? theme.colors.onPrimary : theme.colors.ink,
                fontVariant: ['tabular-nums'],
              }}
            >
              {n}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

function InfoBox({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        padding: 10,
        borderRadius: theme.radii.sm,
        backgroundColor: withOpacity(theme.colors.primary, 0.08),
      }}
    >
      <Icon name="info.circle.fill" tint={theme.colors.primary} size={14} weight="semibold" />
      <RNText
        style={{
          flex: 1,
          fontFamily: fontFamilies.regular,
          fontSize: 12,
          lineHeight: 17,
          color: theme.colors.slate,
        }}
      >
        {children}
      </RNText>
    </View>
  );
}

function QuickDeadlineButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: theme.radii.pill,
        backgroundColor: withOpacity(theme.colors.primary, 0.1),
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <RNText
        style={{
          fontFamily: fontFamilies.semibold,
          fontSize: 11,
          color: theme.colors.primaryText,
        }}
      >
        {label}
      </RNText>
    </Pressable>
  );
}

/**
 * Table mode's deadline — the one genuine deadline decision in the product.
 *
 * ⚠ IT SAVES ON ITS OWN, not with the rest of the form. Moving it announces
 * itself to the pool, and the route AWAITS that announcement: a deadline that
 * moves in silence is the unfair version of an extension, because the members
 * who filed on time are the only ones who never learn they may revise. Bundling
 * it into the pool UPDATE is what made the announcement optional on the web.
 *
 * ⚠ NO "Tournament Start" PRESETS. Those are World Cup constants and mean
 * nothing to a league. What an admin needs here instead is how many people have
 * filed — which comes from `league_table_filing_status`, returning booleans and
 * no orderings, because migration 104 closed the admin's read on rivals' tables.
 */
/**
 * What a Last Man Standing admin does NOT control, and why.
 *
 * Read-only on purpose. Every line here is a rule the database owns:
 *
 *   the lock      `league_matchweeks.lock_at` — per matchweek, and migration 101
 *                 moved it to an hour before that week's first kickoff. There is
 *                 no single season date an admin could set.
 *   the round     `league_lms_settle` closes it when one player is left and
 *                 opens the next in the SAME transaction. Nobody opens rounds.
 *   the prices    there are none. `league_pool_settings` holds `table_*` columns
 *                 only, because this mode scores nothing.
 *
 * ⚠ It replaces three cards that are hidden on this screen, not two. The
 * deadline card would offer the league SENTINEL — editing which is what could
 * reveal every member's picks (see `handleSave`) — Prediction Entries is forced
 * to one for any league pool, and Scoring Config edits `pool_settings`, which is
 * the World Cup's table and changes nothing here.
 */
function ShowdownRulesCard() {
  const theme = useTheme();
  const lines: Array<[string, string]> = [
    [
      'The draw is made week by week',
      'Opponents come from a round-robin of everyone in the pool, so everybody meets everybody. The first draw is 24 hours before the first kickoff, and each week’s pairings are locked when they’re revealed. Members see one opponent at a time — you cannot change it, and you cannot open it early.',
    ],
    [
      'Picks lock per matchweek',
      'An hour before that week’s first kickoff — there is no date to set.',
    ],
    [
      'A duel is priced by the engine',
      'A win, a tie and a bye are fixed values added to what the picks scored. They are not pool settings.',
    ],
    [
      'Joining and leaving redraw it',
      'Any week not yet revealed is redrawn when somebody joins or leaves, so a late joiner is in the next draw. A revealed week never changes, and a duel already played is never rewritten.',
    ],
  ];

  return (
    <Card>
      <Caption>How this pool runs</Caption>
      <RNText style={{ fontFamily: fontFamilies.regular, fontSize: 11, color: theme.colors.slate }}>
        Set by the fixture list and the draw, not by you
      </RNText>
      <View style={{ marginTop: theme.spacing.sm, gap: theme.spacing.sm }}>
        {lines.map(([lead, rest]) => (
          <View key={lead} style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Icon name="checkmark.circle.fill" color="slate" size={13} />
            <RNText
              style={{
                flex: 1,
                fontFamily: fontFamilies.regular,
                fontSize: 12.5,
                lineHeight: 18,
                color: theme.colors.slate,
              }}
            >
              <RNText style={{ fontFamily: fontFamilies.bold, color: theme.colors.ink }}>
                {lead}
              </RNText>
              {` — ${rest}`}
            </RNText>
          </View>
        ))}
      </View>
    </Card>
  );
}

function LmsRulesCard() {
  const theme = useTheme();
  const lines: Array<[string, string]> = [
    ['Picks lock per matchweek', 'An hour before that week’s first kickoff — there is no date to set.'],
    ['Rounds run themselves', 'A round ends when one player is left, and the next opens straight away with everybody back in.'],
    ['Nothing is priced', 'There are no points in this mode. Members are ranked by rounds won.'],
  ];

  return (
    <Card>
      <Caption>How this pool runs</Caption>
      <RNText style={{ fontFamily: fontFamilies.regular, fontSize: 11, color: theme.colors.slate }}>
        Set by the fixture list, not by you
      </RNText>
      <View style={{ marginTop: theme.spacing.sm, gap: theme.spacing.sm }}>
        {lines.map(([lead, rest]) => (
          <View key={lead} style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Icon name="checkmark.circle.fill" color="slate" size={13} />
            <RNText
              style={{
                flex: 1,
                fontFamily: fontFamilies.regular,
                fontSize: 12.5,
                lineHeight: 18,
                color: theme.colors.slate,
              }}
            >
              <RNText style={{ fontFamily: fontFamilies.bold, color: theme.colors.ink }}>{lead}.</RNText>{' '}
              {rest}
            </RNText>
          </View>
        ))}
      </View>
    </Card>
  );
}

function TableDeadlineCard({
  poolId,
  lockAt,
  onMoved,
}: {
  poolId: string;
  lockAt: string | null;
  onMoved?: () => void;
}) {
  const theme = useTheme();
  const [status, setStatus] = useState<TableDeadlineStatus | null>(null);
  const [pending, setPending] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const s = await fetchTableDeadline(poolId);
        if (!cancelled) setStatus(s);
      } catch {
        // Non-fatal. The field still works without the count, and failing loudly
        // would block an admin from moving a deadline because we could not tell
        // them how many had filed.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [poolId, lockAt]);

  const current = pending ?? (lockAt ? new Date(lockAt) : null);
  const hasPassed = status?.hasPassed ?? false;

  async function commit(next: Date) {
    setBusy(true);
    try {
      const res = await updateTableDeadline(poolId, next);
      setPending(null);
      // `announced: false` means the move LANDED but nobody was told. The admin
      // is the only person who can fix that, so it is said plainly rather than
      // folded into a success toast.
      Alert.alert(
        res.wasReopened ? 'Table reopened' : 'Deadline moved',
        res.announced
          ? 'Everyone in the pool has been told.'
          : (res.error ?? 'The pool could not be told — let them know yourself.'),
      );
      onMoved?.();
    } catch (err) {
      // The trigger's own words: "a table deadline cannot be set in the past",
      // "the tables in this pool were revealed at …". Written to be read by a
      // person, so they are shown unchanged rather than replaced.
      Alert.alert("Couldn't move the deadline", err instanceof Error ? err.message : 'Unknown error');
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Caption>Table deadline</Caption>
      <InfoBox>
        One prediction rides on this date. Moving it forward reopens the pool and tells everyone;
        it cannot be set in the past.
      </InfoBox>

      <Pressable
        onPress={() => {
          if (!DateTimePicker) {
            Alert.alert('Rebuild needed', 'The date picker needs a native rebuild of the app.');
            return;
          }
          setShowPicker(true);
        }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: theme.spacing.sm,
        }}
      >
        <Text variant="body" color="slate">Locks at</Text>
        <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 14, color: theme.colors.ink }}>
          {current ? formatDeadline(current) : 'Not set'}
        </RNText>
      </Pressable>

      {showPicker && DateTimePicker ? (
        <DateTimePicker
          value={current ?? new Date()}
          mode="datetime"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_e: unknown, picked?: Date) => {
            if (Platform.OS !== 'ios') setShowPicker(false);
            if (picked) setPending(picked);
          }}
        />
      ) : null}

      {status ? (
        <Text variant="detail" color="slate">
          {status.filed} of {status.total} {status.total === 1 ? 'entry has' : 'entries have'} filed
          a table
          {hasPassed ? ' · the deadline has passed and tables are revealed' : ''}
        </Text>
      ) : null}

      {pending ? (
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, justifyContent: 'flex-end' }}>
          <QuickDeadlineButton label="Cancel" onPress={() => setPending(null)} />
          <QuickDeadlineButton
            label={busy ? 'Saving…' : hasPassed ? 'Reopen the table' : 'Move the deadline'}
            onPress={() => {
              if (!busy) void commit(pending);
            }}
          />
        </View>
      ) : null}

      <DeadlineCountdown deadline={lockAt} />
    </Card>
  );
}

function DeadlineCountdown({ deadline }: { deadline: string | null }) {
  const theme = useTheme();
  if (!deadline) return null;
  const date = new Date(deadline);
  const now = Date.now();
  const diffMs = date.getTime() - now;
  const passed = diffMs < 0;
  const absHours = Math.abs(diffMs) / 3600000;
  const absDays = Math.floor(absHours / 24);
  const remainHours = Math.floor(absHours - absDays * 24);
  const text = passed
    ? `Deadline passed ${absDays > 0 ? `${absDays}d ago` : `${remainHours}h ago`}`
    : absDays > 0
      ? `${absDays}d ${remainHours}h until lock`
      : `${remainHours}h until lock`;
  const color = passed ? theme.colors.redText : theme.colors.greenText;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 6,
        paddingTop: 4,
      }}
    >
      <Icon
        name={passed ? 'exclamationmark.circle.fill' : 'clock.fill'}
        tint={color}
        size={11}
        weight="semibold"
      />
      <RNText
        style={{
          fontFamily: fontFamilies.semibold,
          fontSize: 12,
          color,
        }}
      >
        {text}
      </RNText>
    </View>
  );
}

function DangerRow({
  icon,
  title,
  subtitle,
  color,
  onPress,
}: {
  icon: string;
  title: string;
  subtitle: string;
  color: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} tint={color} size={16} weight="semibold" />
      <View style={{ flex: 1, gap: 2 }}>
        <RNText
          style={{
            fontFamily: fontFamilies.bold,
            fontSize: 14,
            color,
          }}
        >
          {title}
        </RNText>
        <RNText
          style={{
            fontFamily: fontFamilies.regular,
            fontSize: 11,
            color: theme.colors.slate,
          }}
        >
          {subtitle}
        </RNText>
      </View>
      <Icon name="chevron.right" tint={theme.colors.slate} size={11} weight="semibold" />
    </Pressable>
  );
}

function ScoringConfigCard({ onPress }: { onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.lg,
        padding: theme.spacing.lg,
        opacity: pressed && onPress ? 0.85 : 1,
        ...theme.shadows.card,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <Icon name="slider.horizontal.3" tint={theme.colors.primary} size={18} weight="semibold" />
        <View style={{ flex: 1, gap: 2 }}>
          <RNText
            style={{
              fontFamily: fontFamilies.bold,
              fontSize: 15,
              color: theme.colors.ink,
            }}
          >
            Scoring Configuration
          </RNText>
          <RNText
            style={{
              fontFamily: fontFamilies.regular,
              fontSize: 12,
              color: theme.colors.slate,
            }}
          >
            View point values for matches and bonuses
          </RNText>
        </View>
        <Icon name="chevron.right" tint={theme.colors.slate} size={11} weight="semibold" />
      </View>
    </Pressable>
  );
}

function formatDeadline(d: Date): string {
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

// Numeric input restricted to currency-amount shapes. Strips anything
// other than digits and a single decimal, so partial input like "12."
// stays valid mid-type but garbage characters never reach state.
// Mirrors the web Settings tab's <Input type="number" step="0.01"> —
// just done in JS because RN's TextInput numeric keyboards still allow
// stray taps on some Android IMEs.
function FeeAmountInput({
  value,
  onChange,
  currency,
}: {
  value: string;
  onChange: (v: string) => void;
  currency: string;
}) {
  const theme = useTheme();
  const symbol = currencySymbol(currency);
  function sanitize(v: string): string {
    // Allow digits and at most one decimal point. Drop leading zeros
    // only when followed by another digit (so "0" and "0.5" still work).
    const cleaned = v.replace(/[^0-9.]/g, '');
    const firstDot = cleaned.indexOf('.');
    if (firstDot === -1) return cleaned;
    return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
  }
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.mist,
        borderRadius: theme.radii.sm,
        paddingHorizontal: theme.spacing.md,
        gap: 6,
      }}
    >
      <RNText
        style={{
          fontFamily: fontFamilies.semibold,
          fontSize: 14,
          color: theme.colors.slate,
        }}
      >
        {symbol}
      </RNText>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(sanitize(v))}
        placeholder="0.00"
        placeholderTextColor={theme.colors.slate}
        keyboardType="decimal-pad"
        inputMode="decimal"
        style={{
          flex: 1,
          fontFamily: fontFamilies.regular,
          fontSize: 14,
          color: theme.colors.ink,
          paddingVertical: 10,
        }}
      />
    </View>
  );
}

// Horizontal pill row of supported currencies. Compact enough that all
// 10 options stay in scroll reach without a modal — matches the visual
// language of the QuickDeadlineButton row above.
function CurrencyPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
      }}
    >
      {CURRENCY_OPTIONS.map((opt) => {
        const active = opt.code === value;
        return (
          <Pressable
            key={opt.code}
            onPress={() => onChange(opt.code)}
            style={({ pressed }) => ({
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: theme.radii.pill,
              backgroundColor: active
                ? theme.colors.primary
                : withOpacity(theme.colors.primary, 0.1),
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <RNText
              style={{
                fontFamily: fontFamilies.bold,
                fontSize: 11,
                color: active ? '#FFFFFF' : theme.colors.primary,
                letterSpacing: 0.3,
              }}
            >
              {opt.label}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

function currencySymbol(code: string): string {
  // Cheap, locale-independent symbol lookup — keeps the prefix glyph
  // honest for the 10 codes we actually offer without hauling in a
  // full Intl resolution dance.
  switch (code) {
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    case 'JPY':
      return '¥';
    case 'CHF':
      return 'Fr';
    case 'BRL':
      return 'R$';
    case 'CAD':
      return 'C$';
    case 'AUD':
      return 'A$';
    default:
      return '$';
  }
}

function formatFeeForPreview(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
