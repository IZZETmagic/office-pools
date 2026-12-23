import { Text as RNText, View } from 'react-native';

import { MemberAvatar } from '@/components/avatar/MemberAvatar';
import { CompetitionRail } from '@/components/CompetitionRail';
import { BrandMark, DesignBackground } from '@/components/pools/FullColour';
import { PinnedName, usePoolMenu, type CardPin } from '@/components/pools/PoolMenu';
import { ClubMark, Icon, ProgressRing, Text, Pressable } from '@/components/ui';
import { avatarBackgroundFor, avatarIndexFor, groundInkFor } from '@/lib/avatarGradient';
import { getCompetitionColor, leagueColorFor } from '@/lib/design/competition';
import { lmsHomeLine, type LmsHomeLine } from '@/lib/poolCardBlocks';
import { cardDesign, DESIGN_EDGE, designNeedsEdge, designText, type CardDesign, type DesignLook } from '@/lib/poolDesign';
import type { PoolCardMember, PoolSummary } from '@/lib/useHomeData';
import { fontFamilies, useTheme } from '@/theme';

type PoolCardProps = {
  pool: PoolSummary;
  onPress?: () => void;
  /** The pin, from Home (lib/usePoolPins.ts). None: no pin, and the long-press menu has no pin row. */
  pin?: CardPin;
};

// ⚠ THE MODE GRADIENT IS GONE, and it was not merely plainer than what
// replaced it. This card's left bar used to be coloured by `prediction_mode`
// off a three-entry table — the World Cup's modes — so a league pool fell
// through to `full_tournament` and EVERY Premier League card rendered in the
// World Cup's blue. The bar now carries the competition (CompetitionRail),
// which is the same move the web made on 2026-08-29.
//
// The card therefore no longer shows the mode at all: web freed the stripe by
// putting the mode on a pill, and this card has no pill. Accepted knowingly —
// Ryan, 2026-09-02 — on the grounds that the signal was already wrong for
// league pools and the mode is named on the pool detail. Revisit when the rest
// of the card is wired in.

// A pool with its own design (Customize Design) gets card "A · Full colour" (Ryan, 2026-12-20):
// the same content on its main colour, the logo on a white tile beside the name, the accent on the
// picks ring. The website's HomePoolCard draws the same. See components/pools/FullColour.tsx.

export function PoolCard({ pool, onPress, pin }: PoolCardProps) {
  const theme = useTheme();
  // Pool order step 5 (Ryan, 2026-12-20): the Home card gets the Pools-tab card's long-press menu,
  // with "Pin to top" first. 350ms, as the Pools tab and Banter.
  const menu = usePoolMenu(pool, pin);
  const pinned = !!pin?.pinned;
  const longPress = { onLongPress: menu.open, delayLongPress: 350 };
  const design = cardDesign(pool, leagueColorFor(pool.externalLeagueId));
  if (design) {
    return (
      <>
        <FullColourPoolCard pool={pool} design={design} onPress={onPress} pinned={pinned} longPress={longPress} />
        {menu.sheet}
      </>
    );
  }
  // The progress ring's colour: the competition's, so the ring and the rail agree.
  const accent = getCompetitionColor(pool.externalLeagueId);
  // Last Man Standing (option A, Ryan 2026-12-23): In / Out with the club's crest where the rank goes,
  // rounds won where the points go. Null in every other game.
  const lms = lmsHomeLine(pool);

  const unread =
    pool.unreadBanterCount > 0 ? (
      <UnreadPill count={pool.unreadBanterCount} />
    ) : null;

  return (
    <>
    <Pressable
      onPress={onPress}
      {...longPress}
      style={({ pressed }) => ({
        // ⚠ 244 IS 220 PLUS THE RAIL, not a round number picked by eye. The
        // competition rail is 30px where the mode bar it replaced was 5, so the
        // content lost 25px of width; one `spacing.xl` gives 24 of them back and
        // the card's interior is the size it was tuned at. Ryan's call after
        // seeing 220 with the rail on a phone, 2026-09-02.
        //
        // The peek is what constrains the other end: the home scroller pads 24
        // each side with a 12 gap, so the next card shows `screen - width - 36`
        // — 113px on a 393pt phone, still most of a card, so the row still
        // reads as scrollable. Much past ~280 and that stops being true.
        width: 244,
        height: 180,
        borderRadius: theme.radii.lg,
        backgroundColor: theme.colors.surface,
        overflow: 'hidden',
        flexDirection: 'row',
        opacity: pressed ? 0.85 : 1,
        ...theme.shadows.card,
      })}
    >
      <CompetitionRail externalLeagueId={pool.externalLeagueId} size="compact" />

      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, padding: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
            {pinned ? (
              <PinnedName name={pool.poolName} numberOfLines={2} trailing={unread} />
            ) : (
              <>
                <Text variant="cardTitle" numberOfLines={2} style={{ flex: 1 }}>
                  {pool.poolName}
                </Text>
                {unread ? <View style={{ marginTop: 2 }}>{unread}</View> : null}
              </>
            )}
          </View>

          {lms ? (
            <LmsBigLine line={lms} look={null} pool={pool} accent={accent} />
          ) : (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            {pool.hasScoringStarted && pool.currentRank !== null ? (
              <>
                <RNText
                  style={{
                    fontFamily: fontFamilies.num,
                    fontSize: 32,
                    color: theme.colors.ink,
                    lineHeight: 36,
                  }}
                >
                  #{pool.currentRank}
                </RNText>
                <Text variant="body" color="slate">
                  of {pool.totalEntries.toLocaleString()}
                </Text>
              </>
            ) : (
              <RNText
                style={{
                  fontFamily: fontFamilies.num,
                  fontSize: 32,
                  color: theme.colors.slate,
                  lineHeight: 36,
                }}
              >
                —
              </RNText>
            )}
          </View>
          )}

          <View style={{ flex: 1 }} />

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <MemberAvatars members={pool.members} totalMembers={pool.memberCount} />
            {lms ? (
              <LmsWins wins={lms.wins} color={theme.colors.slate} />
            ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ProgressRing
                completed={pool.predictionsCompleted}
                total={pool.predictionsTotal}
                singleDecision={pool.isSingleDecision}
                accent={accent}
              />
              <Text variant="caption" color="slate">
                {pool.totalPoints.toLocaleString()} pts
              </Text>
            </View>
            )}
          </View>
        </View>
      </View>
    </Pressable>
    {menu.sheet}
    </>
  );
}

/** Card "A · Full colour": the same 244 × 180 card, its content in white on the pool's colour. */
function FullColourPoolCard({
  pool,
  design,
  onPress,
  pinned,
  longPress,
}: {
  pool: PoolSummary;
  design: CardDesign;
  onPress?: () => void;
  pinned: boolean;
  longPress: { onLongPress: () => void; delayLongPress: number };
}) {
  const theme = useTheme();
  const ranked = pool.hasScoringStarted && pool.currentRank !== null;
  const lms = lmsHomeLine(pool);
  return (
    <Pressable
      onPress={onPress}
      {...longPress}
      style={({ pressed }) => ({
        width: 244,
        height: 180,
        borderRadius: theme.radii.lg,
        // A light card close to the page (a white design on the light theme) gets a hairline.
        ...(designNeedsEdge(design.look, theme.colors.snow) ? { borderWidth: 1, borderColor: DESIGN_EDGE } : null),
        overflow: 'hidden',
        padding: 12,
        gap: 8,
        opacity: pressed ? 0.85 : 1,
        ...theme.shadows.card,
      })}
    >
      <DesignBackground design={design} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <BrandMark design={design} size={22} pad={2} fallback={pool.poolName} league={pool.externalLeagueId} />
        {pinned ? (
          <PinnedName
            name={pool.poolName}
            numberOfLines={2}
            color={design.look.text}
            look={design.look}
            trailing={pool.unreadBanterCount > 0 ? <UnreadPill count={pool.unreadBanterCount} /> : null}
          />
        ) : (
          <>
            <Text variant="cardTitle" numberOfLines={2} style={{ flex: 1, color: design.look.text }}>
              {pool.poolName}
            </Text>
            {pool.unreadBanterCount > 0 ? <UnreadPill count={pool.unreadBanterCount} /> : null}
          </>
        )}
      </View>

      {lms ? (
        <LmsBigLine line={lms} look={design.look} pool={pool} accent={design.look.mark} />
      ) : (
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <RNText
          style={{
            fontFamily: fontFamilies.num,
            fontSize: 32,
            lineHeight: 36,
            color: ranked ? design.look.text : design.look.muted,
          }}
        >
          {ranked ? `#${pool.currentRank}` : '—'}
        </RNText>
        {ranked ? (
          <Text variant="body" style={{ color: design.look.soft }}>
            of {pool.totalEntries.toLocaleString()}
          </Text>
        ) : null}
      </View>
      )}

      <View style={{ flex: 1 }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* Each face's ring is the colour where the faces sit, low on the gradient. */}
        <MemberAvatars
          members={pool.members}
          totalMembers={pool.memberCount}
          ringColor={design.look.faceRing}
          moreColor={design.look.soft}
        />
        {lms ? (
          <LmsWins wins={lms.wins} color={designText(design.look, 0.8)} />
        ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <ProgressRing
            completed={pool.predictionsCompleted}
            total={pool.predictionsTotal}
            singleDecision={pool.isSingleDecision}
            accent={design.look.mark}
            onDesign
            track={design.look.ringTrack}
            labelColor={design.look.text}
          />
          <Text variant="caption" style={{ color: designText(design.look, 0.8) }}>
            {pool.totalPoints.toLocaleString()} pts
          </Text>
        </View>
        )}
      </View>
    </Pressable>
  );
}

/**
 * Last Man Standing's big line (option A, Ryan 2026-12-23): "In" with "3 of 3 left", and the club you are
 * backing at the end of the line — on a colour, its crest on a white disc so it reads on any. Before
 * you pick, an amber empty ring there; when you are out, nothing. The website's HomeCardRank draws the same.
 */
function LmsBigLine({ line, look, pool, accent }: { line: LmsHomeLine; look: DesignLook | null; pool: PoolSummary; accent: string }) {
  const theme = useTheme();
  const out = line.word === 'Out';
  const end = line.end;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <RNText
        style={{
          fontFamily: fontFamilies.num,
          fontSize: 32,
          lineHeight: 36,
          color: look ? (out ? look.muted : look.text) : out ? theme.colors.slate : theme.colors.ink,
        }}
      >
        {line.word}
      </RNText>
      <Text variant="body" style={{ flexShrink: 1, alignSelf: 'flex-end', marginBottom: 4, color: look ? look.soft : theme.colors.slate }} numberOfLines={1}>
        {line.beside}
      </Text>
      <View style={{ flex: 1 }} />
      {end?.kind === 'club' ? (
        end.crest ? (
          <View
            accessible
            accessibilityLabel={end.name}
            style={{
              width: look ? 40 : 34,
              height: look ? 40 : 34,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: look ? 'rgba(255,255,255,0.92)' : 'transparent',
            }}
          >
            <ClubMark url={end.crest} size={look ? 28 : 32} role="alone" name={end.name} />
          </View>
        ) : (
          <Text variant="caption" numberOfLines={1} style={{ flexShrink: 1, color: look ? look.text : theme.colors.ink }}>
            {end.name}
          </Text>
        )
      ) : end?.kind === 'pick' ? (
        <View
          accessible
          accessibilityLabel="Pick a club"
          style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: look ? (look.due ?? '#FBBF24') : theme.colors.amber }}
        />
      ) : end?.kind === 'ring' ? (
        // An API older than the crest: the picks ring, where it was.
        <ProgressRing
          completed={pool.predictionsCompleted}
          total={pool.predictionsTotal}
          singleDecision={pool.isSingleDecision}
          accent={accent}
          onDesign={!!look}
          track={look?.ringTrack}
          labelColor={look?.text}
        />
      ) : null}
    </View>
  );
}

/** Rounds won with the leaderboard's trophy, where other games show "N pts". */
function LmsWins({ wins, color }: { wins: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name="trophy.fill" size={12} tint={color} />
      <Text variant="caption" style={{ color }}>
        {wins}
      </Text>
    </View>
  );
}

const STACK_SIZE = 24;
/** The gap-making ring drawn between overlapping heads, in the card's own surface colour. */
const RING_WIDTH = 1.5;

/**
 * The overlapping run of members at the foot of the card.
 *
 * ⭐⭐ THE COLOUR NOW COMES FROM THE MEMBER, NOT THE SLOT. This used to read
 * `AVATAR_GRADIENTS[i % 3]`, which coloured by POSITION — so a member's circle
 * changed colour whenever somebody joined or left ahead of them in join order,
 * and the same person wore different colours on two different cards. Both the
 * avatar's ground and the initials fallback now derive from `avatarIndexFor`,
 * which hashes the member's id, so a member has ONE colour everywhere.
 *
 * ⚠ That also makes this agree with the profile card and the web, which have
 * always derived the ground from the id.
 */
function MemberAvatars({
  members,
  totalMembers,
  ringColor,
  moreColor,
}: {
  members: PoolCardMember[];
  totalMembers: number;
  /** The gap ring between heads — the card's surface, or a design's colour on a full-colour card. */
  ringColor?: string;
  moreColor?: string;
}) {
  const theme = useTheme();
  // ⚠ DEFENSIVE, and the real fix is the CACHE_VERSION bump that discards any
  // payload written before `members` existed. This is the second line: a cold
  // start hydrates from disk inside a `useState` initialiser, so anything
  // undefined here is a white screen on launch rather than a missing row.
  const visible = (members ?? []).slice(0, 3);
  const overflow = Math.max(0, totalMembers - visible.length);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {visible.map((m, i) => {
        const index = avatarIndexFor(m.userId, m.avatarColour);
        const ground = avatarBackgroundFor(index);

        /**
         * ⚠ A LITERAL INK, NOT `theme.colors.ink`. The initials sit on the
         * member's ground, which is the SAME value in light and dark — so a
         * theme-aware colour is guaranteed to fail in one of them. Same reason
         * the profile card pins its ink. White failed on all 22 grounds when
         * this was measured; `groundInkFor` picks the one that passes.
         */
        const ink = groundInkFor(index);

        /**
         * The separating ring between overlapping heads.
         *
         * ⚠⚠ `borderRadius` IS LOAD-BEARING, NOT COSMETIC. Without it the border
         * is a SQUARE drawn around a round avatar, and because the stack overlaps
         * by 6px the neighbour's straight edge cuts a hard vertical line across
         * the face beside it. The old initials stack never showed this because the
         * border lived on the round gradient itself; moving it out to a wrapper is
         * what exposed it.
         *
         * ⚠ The radius is the avatar's own radius PLUS the border width: a border
         * on a wrap-content View sits OUTSIDE the 24px child, so the outer box is
         * 27px and half of that is 13.5.
         */
        const ring = {
          borderWidth: RING_WIDTH,
          borderColor: ringColor ?? theme.colors.surface,
          borderRadius: STACK_SIZE / 2 + RING_WIDTH,
          marginLeft: i === 0 ? 0 : -6,
        } as const;

        return (
          <View key={m.userId} style={ring}>
            <MemberAvatar
              userId={m.userId}
              avatarBuild={m.avatarBuild}
              avatarColour={m.avatarColour}
              size={STACK_SIZE}
              fallback={
                <View
                  style={{
                    width: STACK_SIZE,
                    height: STACK_SIZE,
                    borderRadius: STACK_SIZE / 2,
                    backgroundColor: ground,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 9, color: ink }}>
                    {m.initials}
                  </RNText>
                </View>
              }
            />
          </View>
        );
      })}
      {overflow > 0 ? (
        <RNText
          style={{
            fontFamily: fontFamilies.bold,
            fontSize: 10,
            color: moreColor ?? theme.colors.slate,
            marginLeft: 4,
          }}
        >
          +{overflow}
        </RNText>
      ) : null}
    </View>
  );
}

/** The unread Banter count beside the name. */
function UnreadPill({ count }: { count: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        minWidth: 20,
        height: 18,
        paddingHorizontal: 5,
        borderRadius: 9,
        backgroundColor: theme.colors.dangerFill,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 10, color: theme.colors.onDanger }}>
        {count > 99 ? '99+' : count}
      </RNText>
    </View>
  );
}
