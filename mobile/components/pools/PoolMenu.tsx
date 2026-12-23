// =============================================================
// A pool card's long-press menu, and the pin a pinned card carries
// =============================================================
// One menu for the Pools-tab card and the Home card (pool order step 5, Ryan 2026-12-20: option A):
// "Pin to top" / "Unpin" first, then Share Invite, View Leaderboard, Make Predictions. It moved here
// from PoolListItem so the two cards cannot offer different things.
//
// The pin sits in the card's top right corner and never leaves it (Ryan, 2026-12-21: "keep it in the
// top-right corner and not put it below the name… when there's no pin there… the name can go the full
// way… If it is pinned, then the name will wrap because that space will be taken up"). The website
// draws the same with CardName in components/pools/cardParts.tsx.
// =============================================================

import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Share, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { ActionSheet, type ActionSheetOption } from '@/components/ui/ActionSheet';
import type { DesignLook } from '@/lib/poolDesign';
import { isPoolFinished } from '@/lib/poolStatus';
import type { PoolSummary } from '@/lib/useHomeData';
import { useTheme } from '@/theme';

/** What a card is told about its pin by the screen that lists it (lib/usePoolPins.ts). */
export type CardPin = {
  pinned: boolean
  canPin: boolean
  onPinChange: (pin: boolean) => void
}

type MenuAction = 'pin' | 'share' | 'leaderboard' | 'predictions';

/**
 * Where "Make Predictions" lands: the tab this game is picked on.
 *
 * ⚠ SHOWDOWN HAS NO PREDICTIONS TAB IN THE APP — its picks are made on the Duel
 * tab's sheet (`lib/poolTabs.ts`, "SHOWDOWN LOSES `predictions`"). Every other
 * game picks on Predictions.
 */
function picksTabFor(pool: PoolSummary): 'duel' | 'predictions' {
  return pool.leagueMode === 'showdown' ? 'duel' : 'predictions';
}

/**
 * The menu a card opens on a long press. `open` goes on the card's `onLongPress`, and `sheet` is
 * rendered beside the card.
 *
 * ⚠ IT USED TO BE IPHONE-ONLY AND HALF FAKE. `ActionSheetIOS` showed nothing
 * on Android (`if (Platform.OS !== 'ios') return`), and on iPhone "View
 * Leaderboard" and "Make Predictions" answered "Coming soon", though both
 * screens existed (design review 2026-12-13, P-02). The kit's `ActionSheet`
 * looks the same on both platforms, and both actions now open the pool on
 * the right tab — the pool screen already reads `tab`.
 */
export function usePoolMenu(pool: PoolSummary, pin?: CardPin): { open: () => void; sheet: ReactNode } {
  const [menuOpen, setMenuOpen] = useState(false);
  const isFinished = isPoolFinished(pool);
  // Non-admin members of a private pool can't share its invite — only
  // the pool admin can. Public pools are shareable by anyone (the join
  // code already isn't a secret since the pool is discoverable).
  const canShareInvite = !pool.isPrivate || pool.role === 'admin';

  const options: ActionSheetOption<MenuAction>[] = [
    // First, when the screen offers it (lib/pinView.ts).
    ...(pin?.canPin
      ? [
          pin.pinned
            ? { label: 'Unpin', value: 'pin' as const, icon: 'pin.slash' }
            : { label: 'Pin to top', value: 'pin' as const, icon: 'pin' },
        ]
      : []),
    // Dropped when this member may not share the invite (rule above).
    ...(canShareInvite
      ? [{ label: 'Share Invite', value: 'share' as const, icon: 'square.and.arrow.up' }]
      : []),
    { label: 'View Leaderboard', value: 'leaderboard', icon: 'trophy.fill' },
    // Nothing to pick in a finished pool.
    ...(isFinished
      ? []
      : [{ label: 'Make Predictions', value: 'predictions' as const, icon: 'pencil.line' }]),
  ];

  async function shareInvite() {
    const url = `https://sportpool.io/join/${pool.poolCode}`;
    await Share.share({
      // Not "World Cup" — this card now renders Premier League, La Liga, Serie
      // A, Bundesliga and Ligue 1 pools too, and the invite is the first thing
      // a stranger reads.
      message: `Join my prediction pool on SportPool!\n\n${url}`,
      url,
    });
  }

  function onSelect(action: MenuAction) {
    setMenuOpen(false);
    // The pin moves the card at once; nothing is presented, so it needn't wait for the sheet.
    if (action === 'pin') {
      pin?.onPinChange(!pin.pinned);
      return;
    }
    // ⚠ AFTER THE SHEET HAS GONE. It closes over 200ms (ActionSheet.tsx); a
    // share sheet or a screen presented while it is still dismissing can be
    // refused on iOS ("already presenting").
    setTimeout(() => {
      if (action === 'share') {
        void shareInvite();
        return;
      }
      router.push({
        pathname: '/pool/[id]',
        params: { id: pool.poolId, tab: action === 'leaderboard' ? 'leaderboard' : picksTabFor(pool) },
      });
    }, 220);
  }

  return {
    open: () => setMenuOpen(true),
    sheet: (
      <ActionSheet<MenuAction>
        visible={menuOpen}
        title={pool.poolName}
        options={options}
        onClose={() => setMenuOpen(false)}
        onSelect={onSelect}
      />
    ),
  };
}

/** The small pin a pinned card carries. Quiet on a plain card, in the design's words on its colour. */
export function PinMark({ look = null }: { look?: DesignLook | null }) {
  const theme = useTheme();
  return (
    <View accessible accessibilityLabel="Pinned">
      <Icon name="pin.fill" solid size={14} tint={look ? look.quiet : theme.colors.slate} />
    </View>
  );
}

/**
 * A pinned card's name row: the name, then the unread count and the pin in the top right corner. The
 * corner is the pin's, so the name wraps (or is cut short) beside it. Unpinned cards draw the name
 * alone, the full width. `trailing` is the card's own unread count.
 */
export function PinnedName({
  name,
  numberOfLines,
  color,
  look = null,
  trailing = null,
}: {
  name: string;
  numberOfLines: number;
  color?: string;
  /** A full-colour card's design: the pin takes its words. */
  look?: DesignLook | null;
  trailing?: ReactNode;
}) {
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
      <Text variant="cardTitle" numberOfLines={numberOfLines} style={{ flex: 1, ...(color ? { color } : null) }}>
        {name}
      </Text>
      <View style={{ height: 20, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {trailing}
        <PinMark look={look} />
      </View>
    </View>
  );
}
