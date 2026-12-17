// Pre-auth onboarding pager content. Screens 1 and 2 (Problem, Solution)
// are stable — they sell what the app does at the highest level and aren't
// expected to change often. Screen 3 (the ways to play) is the volatile
// slot: as the product expands beyond a single tournament to multi-sport,
// the cards and copy will swap entirely. Keep this file the single source
// of truth so updating screen 3 is one edit.
//
// Schema is intentionally minimal so a future remote-config / Supabase-
// backed version can hydrate the same shape without touching the renderer.
// Icons are imported directly from hugeicons so changing visuals lives in
// the same file as changing copy — no string-to-icon map to keep in sync.

import {
  BubbleChatIcon,
  ChampionIcon,
  ChartBarLineIcon,
  CheckListIcon,
  ClipboardIcon,
  HandHelpingIcon,
  LeftToRightListNumberIcon,
  Medal01Icon,
  Note01Icon,
  Shield01Icon,
  Sword01Icon,
} from '@hugeicons/core-free-icons';
import type { IconSvgElement } from '@hugeicons/react-native';

import type { ColorToken } from '@/theme';

export type OnboardingCard = {
  icon: IconSvgElement;
  title: string;
  body: string;
};

// Titles support a lightweight emphasis marker — wrap the punchline phrase
// in *asterisks* and the renderer paints it in the slide's accent color at
// the same weight. Keeps the data file readable; no JSX in here.
export type OnboardingSlide = {
  key: string;
  heroIcon: IconSvgElement;
  accentColor: ColorToken;
  eyebrow?: string;
  title: string;
  body: string;
  cards?: OnboardingCard[];
};

export const SLIDES: OnboardingSlide[] = [
  {
    key: 'problem',
    heroIcon: Note01Icon,
    accentColor: 'red',
    eyebrow: 'The old way',
    title: 'Office pools shouldn’t be *a second job*.',
    body: 'Sound familiar?',
    cards: [
      {
        icon: Note01Icon,
        title: 'Stale spreadsheets',
        body: 'Last updated by Mark three weeks ago. Standings? Anyone’s guess.',
      },
      {
        icon: BubbleChatIcon,
        title: 'Lost in the group chat',
        body: 'Did Sarah pick Brazil? Nobody’s scrolling that far back.',
      },
      {
        icon: HandHelpingIcon,
        title: 'You, the unpaid commissioner',
        body: 'Tallying every score, chasing every pick, every Sunday morning.',
      },
    ],
  },
  {
    key: 'solution',
    heroIcon: ChampionIcon,
    accentColor: 'primary',
    eyebrow: 'A better way',
    title: 'One place for *picks, scores, and banter*.',
    body: 'Live leaderboards, built-in banter, and bragging rights you can frame.',
    cards: [
      {
        icon: ChartBarLineIcon,
        title: 'Live leaderboard',
        body: 'Standings update the moment a match ends — no manual scoring.',
      },
      {
        icon: BubbleChatIcon,
        title: 'Built-in banter',
        body: 'Banter lives in the pool, not in a separate group chat.',
      },
      {
        icon: Medal01Icon,
        title: 'Earn badges, climb the ranks',
        body: 'Hot streaks, perfect groups, comeback wins — earn them and flex them.',
      },
    ],
  },
  {
    // SWAP TARGET — the slot that changes as the product does. It pitched the
    // World Cup's three tournament styles until 2026-12-16 (design system v2,
    // step 1), long after the World Cup ended. It now names the four league
    // games, in the words of their summaries in `lib/leagueModeInfo.ts`
    // (turned to "you"). When a game is added or renamed, change it here too.
    key: 'modes',
    heroIcon: ClipboardIcon,
    accentColor: 'accent',
    eyebrow: 'Four ways to play',
    title: 'Pick *the game* that fits your crew.',
    body: 'Every game follows the real league season.',
    cards: [
      {
        icon: CheckListIcon,
        title: 'Pick’em',
        body: 'Call the result of every fixture, one matchweek at a time.',
      },
      {
        icon: Sword01Icon,
        title: 'Showdown',
        body: 'Play the matchweek, then go head-to-head with one other member.',
      },
      {
        icon: Shield01Icon,
        title: 'Last Man Standing',
        body: 'Back one club a matchweek to win. You can’t use the same club twice.',
      },
      {
        icon: LeftToRightListNumberIcon,
        title: 'Predict the Table',
        body: 'Order every club in the division once, and live with it all season.',
      },
    ],
  },
];
