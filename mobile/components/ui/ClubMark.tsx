import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { ClubBar } from '@/components/ui/ClubBar';
import { clubIdFromCrestUrl } from '@/lib/design/clubColors';
import { CLUB_MARK_STYLE } from '@/lib/design/clubMark';
import { useTheme } from '@/theme';

// =============================================================
// A club's mark — every one in the app goes through here
// =============================================================
// Draws a club's crest (or, with the switch in `lib/design/clubMark.ts`, its
// colour bar), or a nation's flag. A guard test
// (`lib/__tests__/clubMark.guard.test.ts`) fails if a crest is drawn anywhere
// else, because that is how three screens were missed in September: each had
// its own copy of the mark, and a copy is a thing you can forget to change.
//
// ⚠⚠ ONE FIELD CARRIES TWO KINDS OF THING. `/api/users/:id/fixtures` maps a
// club's `crest_url` into `flag_url`, so a World Cup flag and a Premier League
// crest arrive in the same property. THE URL IS THE TEST: the provider's crest
// ends in a numeric club id (`…/teams/42.png`, see `clubIdFromCrestUrl`); a
// flag is `…/gb.png`. Flags were never removed — they are public domain — and
// draw exactly as they did before.
//
// ⚠⚠ ALWAYS `contain` FOR A CREST, NEVER `cover`. Before September,
// `match/[matchId]` drew a crest into a 22×15 flag box with `cover` and cropped
// a third off the top and bottom of every badge. Nothing errored; the badge
// just arrived beheaded. A crest gets a SQUARE box and is fitted whole.
//
// ⚠ TWO ROLES, for screen readers:
//   · `beside-name` (the default): the name is already written next to the
//     mark, so the mark is silent — otherwise VoiceOver reads the club twice;
//   · `alone`: the mark IS the label (a pick shown only as a crest), so it is
//     announced as the club's full `name`.
// =============================================================

export type ClubMarkRole = 'beside-name' | 'alone';

export function ClubMark({
  url,
  size,
  role = 'beside-name',
  name,
  colour,
  missing = 'slot',
  flagWidth = 22,
  flagHeight = 15,
  barHeight,
  shrink = false,
}: {
  /** The crest URL (or, on World Cup surfaces, the flag URL). */
  url: string | null | undefined;
  /** The crest's square box, in points. */
  size: number;
  role?: ClubMarkRole;
  /** The club's FULL name. Required in practice when `role` is `alone`. */
  name?: string | null;
  /**
   * Bar mode only: the fixture's verdict for this side (`fixturePalette`), so
   * an away club that clashes wears its change colour. Crest mode ignores it.
   */
  colour?: string | null;
  /**
   * With no URL at all: `slot` keeps the space with a pale circle, so a column
   * stays straight; `none` draws nothing and lets the name move left (the
   * scouting dossier, where an empty slot read as something that failed).
   */
  missing?: 'slot' | 'none';
  /** A flag keeps its own 3:2 box. */
  flagWidth?: number;
  flagHeight?: number;
  /** Bar mode only: the bar's height. Defaults to `size`. */
  barHeight?: number;
  /**
   * Let the crest's box narrow (to 60% at most) when its row runs out of
   * width, instead of pushing the label beside it into an ellipsis. `contain`
   * keeps the crest whole at the smaller size. For rows budgeted against a
   * 360pt phone where a three-letter code must never truncate (the Showdown
   * team sheet). Crest mode only.
   */
  shrink?: boolean;
}) {
  const theme = useTheme();
  // ⚠ A crest that fails to load (a dead provider URL, no network) keeps its
  // slot as the same pale circle as a missing one, rather than a blank square
  // that shunts the row — the website does the same.
  //
  // ⚠ KEYED ON THE URL, not a plain flag: in a recycled list row the same
  // component is handed another club, and a stale `true` would blank it.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const a11y =
    role === 'alone' && name
      ? ({ accessible: true, accessibilityRole: 'image', accessibilityLabel: name } as const)
      : ({
          accessible: false,
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants',
        } as const);

  if (!url) {
    if (missing === 'none') return null;
    return (
      <View
        {...a11y}
        style={{ width: size, height: size, borderRadius: 999, backgroundColor: theme.colors.mist }}
      />
    );
  }

  const isClub = clubIdFromCrestUrl(url) !== null;

  if (!isClub) {
    // ⚠ `cover` IS RIGHT HERE and only here: a flag really is 3:2, so it fills
    // its box exactly. It was wrong for a crest; see the note above.
    return (
      <Image
        {...a11y}
        source={{ uri: url }}
        style={{ width: flagWidth, height: flagHeight, borderRadius: 2 }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
    );
  }

  if (CLUB_MARK_STYLE === 'bar') {
    return (
      <View {...a11y}>
        <ClubBar url={url} colour={colour} height={barHeight ?? size} />
      </View>
    );
  }

  if (failedUrl === url) {
    return (
      <View
        {...a11y}
        style={{ width: size, height: size, borderRadius: 999, backgroundColor: theme.colors.mist }}
      />
    );
  }

  return (
    <Image
      {...a11y}
      source={{ uri: url }}
      style={
        shrink
          ? { width: size, height: size, flexShrink: 1, minWidth: Math.round(size * 0.6) }
          : { width: size, height: size }
      }
      contentFit="contain"
      cachePolicy="memory-disk"
      transition={0}
      onError={() => setFailedUrl(url)}
    />
  );
}
