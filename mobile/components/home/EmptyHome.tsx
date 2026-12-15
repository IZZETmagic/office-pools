import { View } from 'react-native';

import { Button, Icon, Text } from '@/components/ui';
import { useTheme, withOpacity } from '@/theme';

/**
 * Home, when the member has no open pool.
 *
 * ⚠⚠ THIS IS ONE OF THE MOST-SEEN SCREENS IN THE APP, not an edge case. Home
 * counts only OPEN pools (`useHomeData`), and every World Cup pool has
 * finished, so this is the Home of every member whose pools were World Cup
 * only — as well as of genuinely new members. Until 2026-12-14 both buttons
 * answered "Coming soon … ships in the next session" (text from the app's
 * first commit) and the line still said "the World Cup", although both flows
 * had long existed (design review 2026-12-13, S-01).
 *
 * ⚠ THE BUTTONS DO WHAT THE HEADER'S "+" DOES, and are handed in rather than
 * routed here: Create goes to the same `/create-pool` screen, Join opens the
 * same `JoinPoolSheet` the Home screen already mounts. One path per action.
 *
 * ⚠ TWO WORDINGS. Someone whose pools have all finished is not new — telling
 * them they have nothing would be false. They are told their pools finished
 * and where those pools still are.
 */
export function EmptyHome({
  hasFinishedPools,
  onCreatePress,
  onJoinPress,
}: {
  /** The member is in pools, but none is open — e.g. World Cup only. */
  hasFinishedPools: boolean;
  onCreatePress: () => void;
  onJoinPress: () => void;
}) {
  const theme = useTheme();

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.xl,
        paddingVertical: theme.spacing.xxxl,
      }}
    >
      <View
        style={{
          width: 128,
          height: 128,
          borderRadius: theme.radii.pill,
          backgroundColor: withOpacity(theme.colors.accent, 0.12),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: theme.radii.pill,
            backgroundColor: withOpacity(theme.colors.accent, 0.18),
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="trophy.fill" color="accent" size={48} />
        </View>
      </View>

      <View style={{ gap: theme.spacing.sm, alignItems: 'center', paddingHorizontal: theme.spacing.lg }}>
        <Text variant="sectionHeader" align="center">
          {hasFinishedPools ? 'Your pools have finished' : 'Better with friends'}
        </Text>
        <Text variant="body" color="slate" align="center">
          {hasFinishedPools
            ? "Start the next one, or join a friend's with a code. Your finished pools are still in the Pools tab."
            : 'Create a pool or join one with a code to start predicting together.'}
        </Text>
      </View>

      <View style={{ gap: theme.spacing.md, alignSelf: 'stretch', paddingHorizontal: theme.spacing.lg }}>
        <Button title="Create a Pool" size="lg" fullWidth onPress={onCreatePress} />
        <Button title="Join with Code" variant="secondary" size="lg" fullWidth onPress={onJoinPress} />
      </View>

      <Text variant="detail" color="slate" align="center">
        Pools are more fun with 4+ people
      </Text>
    </View>
  );
}
