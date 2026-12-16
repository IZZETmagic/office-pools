import { LinearGradient } from 'expo-linear-gradient';
import { Text as RNText, View } from 'react-native';

import { getLiveClock } from '@/lib/matchStatus';
import { formatStageLabel } from '@/lib/stage';
import type { ResultsMatch } from '@/lib/useTournamentMatches';
import { ClubMark, Pressable } from '@/components/ui';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

type LiveMatchCardProps = {
  match: ResultsMatch;
  onPress?: () => void;
};

export function LiveMatchCard({ match, onPress }: LiveMatchCardProps) {
  const theme = useTheme();
  const clock = getLiveClock(match);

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
            width: 120,
            height: 120,
            borderRadius: 60,
            backgroundColor: withOpacity('#EF4444', 0.08),
            shadowColor: '#EF4444',
            shadowOpacity: 0.6,
            shadowRadius: 40,
            shadowOffset: { width: 0, height: 0 },
            top: -30,
            left: -100,
          }}
        />

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: theme.colors.dangerFill,
              }}
            />
            <RNText
              style={{
                fontFamily: 'Nunito_900Black',
                fontSize: 11,
                color: theme.colors.onDanger,
                letterSpacing: 1,
              }}
            >
              LIVE
            </RNText>
            {clock ? (
              <RNText
                style={{
                  fontFamily: fontFamilies.num,
                  fontSize: 11,
                  color: 'rgba(255,255,255,0.6)',
                  letterSpacing: 0.5,
                }}
              >
                · {clock}
              </RNText>
            ) : null}
          </View>
          {match.stage ? (
            <RNText
              style={{
                fontFamily: 'Nunito_700Bold',
                fontSize: 11,
                color: 'rgba(255,255,255,0.5)',
                letterSpacing: 0.5,
                textTransform: 'uppercase',
              }}
            >
              {formatStageLabel(match.stage, match.roundNumber)}
            </RNText>
          ) : null}
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <TeamColumn
            flag={match.homeTeam?.flagUrl ?? null}
            code={match.homeTeam?.countryCode ?? match.homeTeamPlaceholder ?? '?'}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <ScoreNumber value={match.homeScoreFt} />
            <RNText
              style={{
                fontFamily: fontFamilies.num,
                fontSize: 24,
                color: 'rgba(255,255,255,0.4)',
              }}
            >
              –
            </RNText>
            <ScoreNumber value={match.awayScoreFt} />
          </View>
          <TeamColumn
            flag={match.awayTeam?.flagUrl ?? null}
            code={match.awayTeam?.countryCode ?? match.awayTeamPlaceholder ?? '?'}
          />
        </View>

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

// ⚠ `flag` also carries a club CREST, which is not 3:2 (150×150 usually, 78×150
// for Liverpool). `ClubMark` gives a crest a square box and fits it whole; the
// old 36×26 box cropped to fill sliced the top and bottom off it. A real flag
// keeps 3:2 at the same width.
//
// ⚠ THIS CARD KEPT ITS CRESTS THROUGH THE SEPTEMBER BAR CHANGE — it was the one
// screen missed — so it moves to `ClubMark` at the size it always had.
function TeamColumn({ flag, code }: { flag: string | null; code: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 4, width: 56 }}>
      {/* ⚠ The empty slot stays this card's own faint square: `ClubMark`'s pale
          circle is drawn for light cards and would glare on the dark band. */}
      {flag ? (
        <ClubMark url={flag} size={36} flagWidth={36} flagHeight={24} />
      ) : (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 2,
            backgroundColor: 'rgba(255,255,255,0.1)',
          }}
        />
      )}
      <RNText
        style={{
          fontFamily: 'Nunito_700Bold',
          fontSize: 11,
          color: 'rgba(255,255,255,0.7)',
          letterSpacing: 0.5,
        }}
      >
        {code}
      </RNText>
    </View>
  );
}

function ScoreNumber({ value }: { value: number | null }) {
  return (
    <RNText
      style={{
        fontFamily: fontFamilies.num,
        fontSize: 32,
        color: '#FFFFFF',
        lineHeight: 36,
        minWidth: 24,
        textAlign: 'center',
      }}
    >
      {value ?? 0}
    </RNText>
  );
}
