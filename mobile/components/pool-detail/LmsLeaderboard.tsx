import { Platform, Text as RNText, View } from 'react-native';

import { ClubMark, Icon, Text } from '@/components/ui';
import { LeaderboardAvatar } from './LeaderboardAvatar';
import { currentUserRowColours } from './currentUserRow';
import { CLUB_MARK_STYLE } from '@/lib/design/clubMark';
import type { LeagueLeaderboardEntry, LeagueLeaderboardMeta } from '@/lib/api';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

// =============================================================
// LAST MAN STANDING — who is left, and who has taken a round
// =============================================================
// This mode has no points. `total_points` is 0 for every entry in it and always
// will be, so a leaderboard with a score column would be a column of zeros: the
// exact shape of wrongness the Table-mode pass existed to remove. What people
// actually come here to read is whether they are still in.
//
// ## Two truths at once, and the season leads
//
// Ryan, 2026-09-03. A round is a few matchweeks; a season is a run of rounds.
// The season score is `rounds_won` and the round's question is binary. So the
// list is ordered rounds won first — done server-side in `compareLms` — and each
// row states its own round position. A two-time winner sitting top in a week
// they are out is correct, and the `OUT · MW6` chip is what stops it reading as
// a claim to still be alive.
//
// ⚠ In round one every `rounds_won` is 0, so the order collapses to pure
// survival: standing above out, and the out ordered by who lasted longer. That
// is the common case, and it is meant to look like the simple thing.
//
// ## No rank numbers
//
// Survival is binary — three survivors are equally alive, and numbering them
// #1/#2/#3 would invent a hierarchy the football has not produced and tell
// somebody they are last of the survivors when they are not. The eliminated do
// not get numbers either: the matchweek they went out in is the number that
// means something, and it is already on the row.
//
// ## The trophy is the whole memory of a round
//
// `league_lms_settle` opens the next round in the same transaction that closes
// one (087:266), so the instant a round is won everybody is back in and the
// survival column resets. Nothing else on this screen records that the round
// happened. That is why `rounds_won` is on the row and not tucked into a
// season summary somewhere.
//
// ## Nothing here decides anything
//
// Survival, elimination and round winners are all `league_lms_settle`'s. The
// ordering is the route's. This renders the record.
// =============================================================

type Props = {
  entries: LeagueLeaderboardEntry[];
  league: LeagueLeaderboardMeta;
  currentUserId: string | null;
};

/**
 * ⚠ THE TROPHIES STAND IN ONE COLUMN, LAST IN THE ROW (Ryan, 2026-12-23: "can we have the trophies
 * always aligned", then "go with C"). The trophy has a fixed slot at the row's right edge, icon on
 * the left, so every trophy starts at the same place and every pick ends just before it.
 *
 * ⚠ NOT A FIXED PICK SLOT. That was the first build (trophy, then a slot as wide as "NEXT ROUND"):
 * it lined up too, but every row paid for the widest chip and "IZZETmagic" was cut again, right
 * after the club name had gone to make room for it. The pick keeps its own width here.
 *
 * The slot fits "×9" (30pt) or, once anyone has ten, "×12" (36pt); measured at 13pt icon + 11pt bold.
 * Held only when someone on the board has won a round — in round one it would be empty room.
 * The website's `LmsLeaderboard` does the same.
 */
function trophySlotWidth(entries: LeagueLeaderboardEntry[]): number {
  const most = Math.max(0, ...entries.map((e) => e.lms?.rounds_won ?? 0));
  return most < 1 ? 0 : most < 10 ? 30 : 36;
}

export function LmsLeaderboard({ entries, league, currentUserId }: Props) {
  const theme = useTheme();
  const round = league.lms;
  const trophySlot = trophySlotWidth(entries);

  if (entries.length === 0) {
    return (
      <View style={{ paddingVertical: theme.spacing.hero, paddingHorizontal: theme.spacing.xl, gap: theme.spacing.md }}>
        <Text variant="sectionHeader" align="center">
          No Entries Yet
        </Text>
        <Text variant="body" color="slate" align="center">
          The leaderboard fills up once people join and start picking.
        </Text>
      </View>
    );
  }

  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        gap: theme.spacing.md,
      }}
    >
      <RoundStrip round={round} />

      {entries.map((entry) => (
        <SurvivorRow
          key={entry.entry_id}
          entry={entry}
          isCurrentUser={entry.user_id === currentUserId}
          trophySlot={trophySlot}
        />
      ))}
    </View>
  );
}

/**
 * The round, and how many are left in it.
 *
 * ⚠ "of N" is the number IN THE ROUND, not the pool's membership. Someone who
 * joined after the round opened is not in it — counting them would make the
 * pool look like it had lost more people than it has.
 */
function RoundStrip({ round }: { round: LeagueLeaderboardMeta['lms'] }) {
  const theme = useTheme();

  if (!round) {
    return (
      <View style={{ alignItems: 'center', paddingVertical: theme.spacing.xs }}>
        <Text variant="caption" color="slate" style={{ textTransform: 'none', letterSpacing: 0 }}>
          No round has opened yet
        </Text>
      </View>
    );
  }

  const isOver = round.last_matchweek !== null;

  return (
    <View
      style={{
        alignItems: 'center',
        gap: 2,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radii.md,
        backgroundColor: withOpacity(theme.colors.primary, 0.07),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name={isOver ? 'checkmark.seal.fill' : 'flame.fill'} color={isOver ? 'green' : 'primary'} size={12} />
        <Text variant="caption" color="ink" style={{ textTransform: 'none', letterSpacing: 0 }}>
          {isOver
            ? `Round ${round.round_number} is over`
            : `Round ${round.round_number} · ${round.standing} still standing of ${round.in_round}`}
        </Text>
      </View>
      <PickWeekNote round={round} />
    </View>
  );
}

/**
 * Which matchweek the crests on the rows belong to.
 *
 * ⚠ Without this the badges are ambiguous, and dangerously so. From Friday to
 * Monday the week being PLAYED and the week you can still PICK for are
 * different weeks — a crest with no caption reads as "the club playing for them
 * right now" whichever one it actually is. The row shows one club; this says
 * which question it answers.
 */
function PickWeekNote({ round }: { round: NonNullable<LeagueLeaderboardMeta['lms']> }) {
  if (round.pick_matchweek === null || round.last_matchweek !== null) return null;

  return (
    <Text variant="detail" color="slate" align="center" style={{ textTransform: 'none' }}>
      {round.pick_in_play
        ? `Backing these clubs in MW${round.pick_matchweek}, in play now`
        : `Backing these clubs in MW${round.pick_matchweek} — hidden until it locks`}
    </Text>
  );
}

function SurvivorRow({
  entry,
  isCurrentUser,
  trophySlot,
}: {
  entry: LeagueLeaderboardEntry;
  isCurrentUser: boolean;
  trophySlot: number;
}) {
  const theme = useTheme();
  const name = entry.entry_name?.trim() ? entry.entry_name : entry.full_name;
  const lms = entry.lms;
  const isStanding = !!lms?.in_round && lms.eliminated_matchweek === null;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        padding: theme.spacing.md + 2,
        borderRadius: theme.radii.lg,
        // The "this is you" fill and border — one rule for every board, in
        // currentUserRow.ts. Never type these colours here (a guard test checks).
        ...currentUserRowColours(theme, isCurrentUser, Platform.OS),
        // Eliminated rows recede rather than disappear. They are still part of
        // the pool and still worth reading — the round happened to them too.
        opacity: isStanding ? 1 : 0.72,
        ...theme.shadows.card,
      }}
    >
      <StateDot lms={lms} />

      {/* ⭐ Between the position marker and the name — the order Ryan asked for. In LMS the
          marker is the state dot, not a number: the stored rank here is entry_id ORDER, so this
          mode must never show one.

          ⚠ `rank={1}` because there is no rank to pass. FACE_LIMIT is a guard for the tail of a
          long board, and an LMS pool is capped far below it — passing a positional index here
          would invent an ordering the mode deliberately refuses to state. */}
      <LeaderboardAvatar
        userId={entry.user_id ?? null}
        name={name}
        avatarBuild={entry.avatar_build ?? null}
        avatarColour={entry.avatar_colour ?? null}
        size={40}
        rank={1}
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
                  color: theme.colors.primaryText,
                  letterSpacing: 0.5,
                }}
              >
                YOU
              </RNText>
            </View>
          ) : null}
        </View>
        <Text variant="detail" color="slate" numberOfLines={1}>
          @{entry.username}
        </Text>
      </View>

      <StateChip lms={lms} isCurrentUser={isCurrentUser} />
      {trophySlot > 0 ? (
        <View style={{ width: trophySlot }}>
          <RoundsWon count={lms?.rounds_won ?? 0} />
        </View>
      ) : null}
    </View>
  );
}

/** A colour before any words — the row's state readable at a glance down the list. */
function StateDot({ lms }: { lms: LeagueLeaderboardEntry['lms'] }) {
  const theme = useTheme();
  const color = !lms?.in_round
    ? theme.colors.slate
    : lms.eliminated_matchweek === null
      ? theme.colors.greenText
      : theme.colors.redText;

  return (
    <View
      style={{
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: color,
      }}
    />
  );
}

/**
 * Rounds taken this season.
 *
 * ⚠ Rendered only when there is at least one. A "0×" beside every name in round
 * one would be a column of zeros with extra steps, and it is the thing this
 * screen exists to avoid.
 */
function RoundsWon({ count }: { count: number }) {
  const theme = useTheme();
  if (count < 1) return null;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Icon name="trophy.fill" color="accent" size={13} />
      {count > 1 ? (
        <RNText
          style={{
            fontFamily: fontFamilies.bold,
            fontSize: 11,
            color: theme.colors.goldText,
          }}
        >
          ×{count}
        </RNText>
      ) : null}
    </View>
  );
}

/**
 * What the row says about this round.
 *
 * ⚠ THREE STATES, NOT TWO. "Joined late" is NOT an elimination. Somebody who
 * came in after the round opened enters the next one — everybody already in it
 * has spent clubs, and a newcomer with a full twenty would have an advantage
 * nobody else had. Painting them the same red as the eliminated would accuse
 * them of losing a round they were never allowed to play.
 *
 * ⚠ THE ELIMINATED KEEP THEIR MATCHWEEK. Ryan, 3 Sep: knowing WHEN somebody
 * went out is the useful half — a name with no week is just a loser, a name with
 * MW2 is a story. It stays where "STILL IN" used to be for survivors.
 *
 * A survivor shows the club they are backing instead, which is the same
 * information told forwards: still in, and here is what is carrying you.
 */
function StateChip({ lms, isCurrentUser }: { lms: LeagueLeaderboardEntry['lms']; isCurrentUser: boolean }) {
  const theme = useTheme();
  if (!lms) return null;

  if (!lms.in_round) return <Chip label="NEXT ROUND" color={theme.colors.slate} />;
  if (lms.eliminated_matchweek !== null) {
    return <Chip label={`OUT · MW${lms.eliminated_matchweek}`} color={theme.colors.redText} />;
  }

  // Still in — the club is the chip.
  if (lms.pick) return <ClubChip club={lms.pick} />;

  // ⚠ Sealed is not "no pick". Their matchweek has not locked, so their club is
  // hidden from everybody but them (086 — otherwise the pool copies the best
  // player). The padlock says which of the two this is; a blank would let it be
  // read as a member who has not bothered.
  if (lms.pick_sealed) {
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: theme.radii.pill,
          backgroundColor: withOpacity(theme.colors.slate, 0.12),
        }}
      >
        <Icon name="lock.fill" color="slate" size={9} />
        <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 9, color: theme.colors.slate, letterSpacing: 0.5 }}>
          HIDDEN
        </RNText>
      </View>
    );
  }

  // Nothing picked, and nothing hiding it. On your own row that is a real nudge;
  // on somebody else's it is a fact the whole pool can already see.
  return <Chip label="NO PICK" color={isCurrentUser ? theme.colors.redText : theme.colors.slate} />;
}

/** The pick as the contract carries it — see `LeagueLeaderboardEntry.lms`. */
type LmsPick = { club_name: string; short_name?: string | null; crest_url: string | null };

/**
 * The club carrying them this matchweek — its crest alone (Ryan, 2026-12-23:
 * "Yes, remove them"), the same as the website's leaderboard.
 *
 * ⚠⚠ THE NAME FOLLOWS THE MARK. A crest names its club by itself, so the name
 * went (again) once the crests came back (`CLUB_MARK_STYLE`, Decision 18); it
 * frees the room a member's own name was losing ("IZZETma…"). It returns
 * whenever the mark cannot say the club: a colour bar, or no crest at all. The
 * screen reader always hears the club's name.
 *
 * History — 2026-09-20, when the mark was a colour bar:
 *
 * ⚠⚠ THE NAME IS BACK, AND THE REASON IT LEFT NO LONGER HOLDS (Ryan,
 * 2026-09-20). On 3 Sep this was a crest alone: "a badge carries its own club
 * faster than a name does to anyone who follows football", and the green pill
 * beside it was saying "still in" a second time when the dot already did. The
 * first half of that stopped being true on 2026-09-19, when the badges came out
 * — a colour bar does NOT carry its own club, and a reader who does not know
 * that Everton play in #003399 was left with a blue rectangle. The pill is
 * still gone, and the dot still says "still in".
 *
 * ⚠ SHORTENED, NOT FULL. `short_name` is `shortClubName`'s output — "Man City",
 * "Nott'm Forest" — computed on the server like every other club label on the
 * contract. `club_name` is the fallback for an older API, and it is the only
 * reason a name here can overflow.
 *
 * ⚠ `crest_url` is NULLABLE in the feed, so the bar is what drops out, never
 * the name. A club with no colour must not become a blank cell: blank reads as
 * a member who has not picked, which is the one thing this chip cannot be
 * confused with.
 */
function ClubChip({ club }: { club: LmsPick }) {
  const theme = useTheme();
  const label = club.short_name?.trim() || club.club_name;

  if (club.crest_url && CLUB_MARK_STYLE === 'crest') {
    return (
      <View accessible accessibilityLabel={club.club_name}>
        <ClubMark url={club.crest_url} size={28} />
      </View>
    );
  }

  return (
    // ⚠ 28, UNDER THE 36 CEILING: the name and handle on
    // the left stack to 36 (cardTitle 20 + gap 3 + detail 13), and a mark
    // taller than that starts driving the row instead of sitting in it.
    //
    // ⚠ THE LABEL IS THE ACCESSIBLE NAME, so the pair is one node rather than a
    // decorative bar and a stray word.
    <View
      accessible
      accessibilityLabel={club.club_name}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
    >
      <RNText
        numberOfLines={1}
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: 13,
          color: theme.colors.ink,
          // ⚠ A CEILING, NOT A WIDTH. The row's name and handle have first call
          // on the space; this shrinks to whatever is left and truncates rather
          // than pushing them. 92 fits "Nott'm Forest", the longest form
          // `shortClubName` produces, at 13pt bold.
          maxWidth: 92,
        }}
      >
        {label}
      </RNText>
      {club.crest_url ? <ClubMark url={club.crest_url} size={28} /> : null}
    </View>
  );
}

function Chip({ label, color }: { label: string; color: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: theme.radii.pill,
        backgroundColor: withOpacity(color, 0.14),
      }}
    >
      <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 9, color, letterSpacing: 0.5 }}>
        {label}
      </RNText>
    </View>
  );
}
