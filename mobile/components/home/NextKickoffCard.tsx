import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Text as RNText, View } from 'react-native';

import { MatchStatusBadge } from '@/components/MatchStatusBadge';
import { getMatchStatusBadge } from '@/lib/matchStatus';
import { formatStageLabel } from '@/lib/stage';
import type { ResultsMatch } from '@/lib/useTournamentMatches';
import { ClubMark, Pressable } from '@/components/ui';
import { fontFamilies, useTheme, withOpacity } from '@/theme';
import { awayDisplayName, homeDisplayName } from '@/components/match/matchDisplay';

type NextKickoffCardProps = {
  match: ResultsMatch;
  matchesToday: number;
  onPress?: () => void;
};

export function NextKickoffCard({ match, matchesToday, onPress }: NextKickoffCardProps) {

  const theme = useTheme();

  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const kickoff = new Date(match.matchDate).getTime();
  const diffMs = Math.max(0, kickoff - now);
  const under24h = diffMs < 24 * 60 * 60 * 1000;

  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diffMs / (1000 * 60)) % 60);
  const seconds = Math.floor((diffMs / 1000) % 60);

  const friendlyDate = new Date(match.matchDate).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const badge = getMatchStatusBadge(match);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
    >
      <LinearGradient
        colors={['#0F0F1A', '#1A1830']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: theme.radii.lg,
          padding: theme.spacing.lg,
          gap: theme.spacing.md,
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 140,
            height: 140,
            borderRadius: 70,
            backgroundColor: withOpacity(theme.colors.primary, 0.06),
            shadowColor: theme.colors.primary,
            shadowOpacity: 0.5,
            shadowRadius: 45,
            shadowOffset: { width: 0, height: 0 },
            top: -20,
            right: -60,
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 100,
            height: 100,
            borderRadius: 50,
            backgroundColor: withOpacity(theme.colors.accent, 0.05),
            shadowColor: theme.colors.accent,
            shadowOpacity: 0.4,
            shadowRadius: 40,
            shadowOffset: { width: 0, height: 0 },
            bottom: -30,
            left: -50,
          }}
        />

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <RNText
            style={{
              fontFamily: 'Nunito_900Black',
              fontSize: 11,
              color: 'rgba(255,255,255,0.5)',
              letterSpacing: 1.5,
              textTransform: 'uppercase',
            }}
          >
            Next Kickoff
          </RNText>
          {match.stage ? (
            <RNText
              style={{
                fontFamily: 'Nunito_700Bold',
                fontSize: 11,
                color: 'rgba(255,255,255,0.4)',
                letterSpacing: 0.5,
                textTransform: 'uppercase',
              }}
            >
              {formatStageLabel(match.stage, match.roundNumber)}
            </RNText>
          ) : null}
        </View>

        {/*
          ⚠⚠ ONE ROW: CLUB · CLOCK · CLUB, each club its crest over its name —
          the match header's layout, which this card taps through to (Ryan,
          2026-09-21: the two should draw a fixture the same way). Crests came
          back to both in 2026-12 (design review step 5); before that the club
          was a name over a colour rule, and before September a 36pt crest over
          a code.
        */}
        {/*
          ⚠⚠ THE BADGE AND THE DATE ARE OUTSIDE THE ROW, and that is what makes
          the row line up (Ryan, 2026-09-21: "the bars countdown team names
          should all be horizontally aligned"). They used to be stacked WITH the
          countdown inside the middle cell, so `alignItems: 'center'` centred the
          two sides against badge-plus-clock-plus-date — the whole stack — and
          the bars and names settled below the clock's own centre. With only the
          clock left in the row, the three cells share one centre line by
          construction rather than by arithmetic.

          ⚠ SAME FIX THE MATCH HEADER NEEDED, for the same reason: a caption
          under a figure quietly moves the figure when something centres on
          their shared box. (The bars Ryan named are crests again now; the rule
          is unchanged.)
        */}
        {badge && !badge.hidesCountdown ? (
          <View style={{ alignItems: 'center' }}>
            <MatchStatusBadge match={match} />
          </View>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <TeamSide
            url={match.homeTeam?.flagUrl}
            name={cardName(match.homeTeam, homeDisplayName(match))}
          />

          {/* ⚠ ONE CELL, ONE THING. The badge branch replaces the clock rather
              than sitting above it — a delayed fixture has no countdown to
              show, so the badge IS the figure in that state. */}
          {/*
            ⚠⚠ THE DATE IS BACK UNDER THE CLOCK, and that is not a reversal of
            this morning's fix — it is the same rule applied to a layout that
            changed underneath it. When the sides were a 30pt bar-and-name row,
            a middle stack of badge-clock-date was twice their height and
            centring dragged them below the clock. Now every column is a stack
            centred on one line — crest over name, clock over date. The badge
            stays hoisted because it has no counterpart on either side.
          */}
          {badge?.hidesCountdown ? (
            <MatchStatusBadge match={match} />
          ) : (
            <View style={{ alignItems: 'center', gap: 4 }}>
            <Countdown
              parts={
                under24h
                  ? [
                      { value: hours, label: 'H' },
                      { value: minutes, label: 'M' },
                      { value: seconds, label: 'S' },
                    ]
                  : [
                      { value: days, label: 'D' },
                      { value: hours, label: 'H' },
                    ]
              }
            />
            <RNText
              style={{
                fontFamily: 'Nunito_500Medium',
                fontSize: 10,
                color: 'rgba(255,255,255,0.4)',
              }}
            >
              {friendlyDate}
            </RNText>
            </View>
          )}

          <TeamSide
            url={match.awayTeam?.flagUrl}
            name={cardName(match.awayTeam, awayDisplayName(match))}
          />
        </View>



        {under24h && matchesToday > 1 ? (
          <RNText
            style={{
              fontFamily: 'Nunito_600SemiBold',
              fontSize: 11,
              color: withOpacity(theme.colors.accent, 0.8),
              textAlign: 'center',
            }}
          >
            {matchesToday - 1} more match{matchesToday - 1 === 1 ? '' : 'es'} today
          </RNText>
        ) : null}

        {match.venue ? (
          <RNText
            style={{
              fontFamily: 'Nunito_500Medium',
              fontSize: 11,
              color: 'rgba(255,255,255,0.35)',
              textAlign: 'center',
            }}
          >
            {match.venue}
          </RNText>
        ) : null}
      </LinearGradient>
    </Pressable>
  );
}

function Countdown({ parts }: { parts: Array<{ value: number; label: string }> }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
      {parts.map((part, i) => (
        <View key={part.label} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <RNText
            style={{
              fontFamily: fontFamilies.num,
              fontSize: 22,
              color: '#FFFFFF',
              lineHeight: 26,
            }}
          >
            {String(part.value).padStart(2, '0')}
          </RNText>
          <RNText
            style={{
              fontFamily: 'Nunito_700Bold',
              fontSize: 10,
              color: 'rgba(255,255,255,0.4)',
              marginLeft: 1,
              marginBottom: 4,
            }}
          >
            {part.label}
          </RNText>
          {i < parts.length - 1 ? (
            <RNText
              style={{
                fontFamily: fontFamilies.num,
                fontSize: 20,
                color: 'rgba(255,255,255,0.3)',
                marginHorizontal: 2,
              }}
            >
              :
            </RNText>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/**
 * The name this card can actually fit.
 *
 * ⚠⚠ A WORD CANNOT WRAP, AND THAT IS THE WHOLE PROBLEM. Each side gets about
 * 88pt once the clock has taken the middle, and at 16pt "Mönchengladbach" is
 * 118 — one unbreakable word, half again too wide. It already overflowed at 14.
 * Measured: `Wolverhampton` is 103, `Saint-Germain` 94.
 *
 * ⚠ SO THE FULL NAME YIELDS TO THE SHORT ONE, rather than to an ellipsis.
 * `shortClubName` has a real answer for exactly these — Gladbach, Wolves, PSG,
 * Leverkusen — and "Gladbach" reads better than "Mönchengl…" by any measure.
 * Ten characters is the longest word that fits at 16pt with air to spare.
 *
 * ⚠ AND THIS IS WHY THE CARD DIVERGES FROM THE MATCH HEADER, which takes the
 * full name unconditionally. Its side columns are 113pt at 19pt type; this one
 * has 88 at 16. Same layout, different budget — the rule belongs to the card
 * that has to live inside the smaller one.
 */
const LONGEST_WORD_THAT_FITS = 10;

function cardName(team: ResultsMatch['homeTeam'], full: string): string {
  const longest = Math.max(...full.split(/\s+/).map((w) => w.length));
  if (longest <= LONGEST_WORD_THAT_FITS) return full;
  return team?.shortName?.trim() || full;
}

/**
 * One club beside the clock: its crest, with its full name beneath.
 *
 * ⚠⚠ THE MATCH DETAIL HEADER'S LAYOUT, BROUGHT HERE (Ryan, 2026-09-21). This
 * card taps through to that screen, and until then the two drew the same
 * fixture two different ways. Same structure, same helpers, so they cannot
 * drift: crest over name in both since 2026-12.
 *
 * ⚠ 36pt, the crest this card had before September, against the header's 64:
 * the card sets names at 16 where the header sets them at 19, and it is a card
 * on Home, not the top of a screen.
 *
 * ⚠ FULL NAME, NOT SHORTENED. `homeDisplayName` is the header's own rule and it
 * resolves `countryName` — "Borussia Dortmund", not "Dortmund". It only works
 * because the name is allowed two lines; on one it would have to be the short
 * form.
 */
function TeamSide({ url, name }: { url: string | null | undefined; name: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 8 }}>
      {/* ⚠ The empty slot is this card's own faint square: `ClubMark`'s pale
          circle is drawn for light cards and would glare on the dark gradient.
          Silent to screen readers — the name is right under it. */}
      {url ? (
        <ClubMark url={url} size={36} flagWidth={36} flagHeight={24} />
      ) : (
        <View style={{ width: 36, height: 36, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)' }} />
      )}
      <RNText
        // ⚠ TWO LINES IS THE DESIGN — and also the ceiling. `cardName` above
        // keeps the words short enough that this should never bite; it is here
        // so that a club nobody anticipated ellipsises instead of running
        // across the countdown.
        numberOfLines={2}
        style={{
          fontFamily: 'Nunito_900Black',
          fontSize: 16,
          lineHeight: 19,
          color: '#FFFFFF',
          textAlign: 'center',
        }}
      >
        {name}
      </RNText>
    </View>
  );
}
