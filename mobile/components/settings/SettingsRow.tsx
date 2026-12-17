// One tappable row: icon tile, title, optional subtitle, chevron. Replaces
// three near-identical hand-rolled Pressables that used to live in the profile
// tab (Change Password, the legal links, and the danger-zone buttons).
//
// `tone="danger"` recolours the tile + title red for Sign Out / Delete Account
// rather than those growing their own component again.

import { Text as RNText, View } from 'react-native';

import { Icon, Pressable } from '@/components/ui';
import { fontFamilies, useTheme } from '@/theme';

export function SettingsRow({
  icon,
  title,
  subtitle,
  tone = 'default',
  accessory = 'chevron',
  selected = false,
  onPress,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  tone?: 'default' | 'danger';
  /**
   * `'check'` makes the row one option in a set (Settings → Appearance): it
   * shows a tick when `selected` and is announced as a radio choice. The
   * tick's slot is kept when unticked, so the three rows' text lines up.
   */
  accessory?: 'chevron' | 'external' | 'none' | 'check';
  selected?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const danger = tone === 'danger';
  const tint = danger ? theme.colors.redText : theme.colors.primary;
  const tileBg = danger ? theme.colors.redLight : theme.colors.primaryLight;
  const titleColor = danger ? theme.colors.redText : theme.colors.ink;

  return (
    <Pressable
      onPress={onPress}
      {...(accessory === 'check'
        ? {
            accessibilityRole: 'radio' as const,
            accessibilityState: { checked: selected },
            accessibilityLabel: subtitle ? `${title}, ${subtitle}` : title,
          }
        : {})}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm + 4,
        paddingHorizontal: theme.spacing.md - 2,
        paddingVertical: theme.spacing.sm + 2,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          backgroundColor: tileBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon as never} tint={tint} size={14} weight="semibold" />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <RNText style={{ fontFamily: fontFamilies.semibold, fontSize: 14, color: titleColor }}>
          {title}
        </RNText>
        {subtitle ? (
          <RNText
            style={{ fontFamily: fontFamilies.medium, fontSize: 11, color: theme.colors.slate }}
          >
            {subtitle}
          </RNText>
        ) : null}
      </View>
      {accessory === 'chevron' ? (
        <Icon name="chevron.right" tint={theme.colors.slate} size={12} weight="semibold" />
      ) : accessory === 'external' ? (
        <Icon name="arrow.up.right" tint={theme.colors.slate} size={11} weight="semibold" />
      ) : accessory === 'check' ? (
        <View style={{ width: 16, alignItems: 'center' }}>
          {selected ? (
            <Icon name="checkmark" tint={theme.colors.primary} size={14} weight="bold" />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}
