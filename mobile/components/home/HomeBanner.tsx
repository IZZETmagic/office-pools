import { router, useFocusEffect, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Icon, Pressable, Text } from '@/components/ui';
import { bannerScreen, bannerTimeLeft, type HomeBannerData } from '@/lib/homeBanner';
import { tints, useTheme, withOpacity } from '@/theme';

type HomeBannerProps = {
  banner: HomeBannerData;
  /** Tells SportPool it was seen, or closed for good. */
  onMark: (id: string, closed: boolean) => void;
};

/** SportPool's message at the top of Home. Give it `key={banner.id}`. */
export function HomeBanner({ banner, onMark }: HomeBannerProps) {
  const theme = useTheme();
  const { id, title, body, link, tone, until, seen } = banner;
  const [over, setOver] = useState(false);

  // A Home left open: it goes at its time. (Timers can't wait longer than about 24 days.)
  useEffect(() => {
    const left = bannerTimeLeft(until, Date.now());
    if (left > 2 ** 31 - 1) return;
    const timer = setTimeout(() => setOver(true), left);
    return () => clearTimeout(timer);
  }, [until]);

  // Seen only while Home is the tab in front.
  useFocusEffect(
    useCallback(() => {
      if (!seen) onMark(id, false);
    }, [id, seen, onMark]),
  );

  if (over) return null;

  const problem = tone === 'problem';
  function open(path: string) {
    const screen = bannerScreen(path);
    if (screen) router.navigate(screen as Href);
    else
      WebBrowser.openBrowserAsync(`https://sportpool.io${path}`).catch((err) =>
        console.warn('[HomeBanner] could not open', err),
      );
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        gap: theme.spacing.md,
        padding: theme.spacing.lg,
        borderRadius: theme.radii.lg,
        backgroundColor: problem ? theme.colors.amberLight : withOpacity(theme.colors.primary, tints.soft),
      }}
    >
      <Icon
        name={problem ? 'exclamationmark.triangle.fill' : 'info.circle.fill'}
        color={problem ? 'amber' : 'primary'}
        size={22}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="cardTitle">{title}</Text>
        <Text variant="body" color="slate">
          {body}
        </Text>
        {link ? (
          <Pressable
            onPress={() => open(link.path)}
            hitSlop={10}
            accessibilityRole="link"
            style={({ pressed }) => ({
              alignSelf: 'flex-start',
              paddingTop: theme.spacing.sm,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text variant="cardTitle" color={problem ? 'amberText' : 'primaryText'}>
              {link.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {/* The invite card's ×, so the two close the same way. */}
      <Pressable
        onPress={() => onMark(id, true)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={({ pressed }) => ({
          width: 26,
          height: 26,
          borderRadius: 13,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.mist,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Icon name="xmark" tint={theme.colors.slate} size={11} weight="bold" />
      </Pressable>
    </View>
  );
}
