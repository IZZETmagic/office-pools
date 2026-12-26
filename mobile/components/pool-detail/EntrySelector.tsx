import { Text as RNText, View } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';

import { Pressable } from '@/components/ui';
import type { PoolEntry } from '@/lib/usePoolEntries';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

/** Which of your entries a Form tab is showing. Drawn only when you have more than one. */
export function EntrySelector({
  entries,
  activeId,
  onChange,
}: {
  entries: Pick<PoolEntry, 'entryId' | 'entryName' | 'entryNumber'>[];
  activeId: string | null;
  onChange: (id: string) => void;
}) {
  const theme = useTheme();
  const segmented = entries.length <= 4;

  const chips = entries.map((e) => {
    const active = e.entryId === activeId;
    const label = e.entryName || `Entry ${e.entryNumber}`;
    return (
      <Pressable
        key={e.entryId}
        onPress={() => onChange(e.entryId)}
        style={({ pressed }) => ({
          flex: segmented ? 1 : undefined,
          alignItems: 'center',
          paddingHorizontal: theme.spacing.md,
          paddingVertical: theme.spacing.xs + theme.spacing.xxs,
          borderRadius: theme.radii.pill,
          backgroundColor: active
            ? withOpacity(theme.colors.primary, 0.14)
            : withOpacity(theme.colors.ink, 0.05),
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <RNText
          numberOfLines={1}
          style={{
            fontFamily: fontFamilies.bold,
            fontSize: 12,
            color: active ? theme.colors.primary : theme.colors.slate,
          }}
        >
          {label}
        </RNText>
      </Pressable>
    );
  });

  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.lg,
        padding: theme.spacing.sm,
        ...theme.shadows.card,
      }}
    >
      {segmented ? (
        <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>{chips}</View>
      ) : (
        // GestureScrollView (from react-native-gesture-handler) is
        // required for horizontal scrollers nested inside the pool
        // detail screen's horizontal page pager. iOS routes touches to
        // the innermost scrollable automatically; Android's gesture
        // system needs gesture-handler's tree-aware ScrollView to
        // disambiguate between this inner horizontal swipe and the
        // outer pager's tab-swipe.
        <GestureScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: theme.spacing.xs }}
        >
          {chips}
        </GestureScrollView>
      )}
    </View>
  );
}
