import type { ImageSourcePropType } from 'react-native';

// =============================================================
// League trophies, as the server sends them, and their pictures
// =============================================================
// The names, the rules and the weeks all arrive ready to show (lib/league/trophies.ts on the website),
// so a reworded rule needs no OTA. The app carries only the pictures: the website's own files, byte for
// byte, which lib/league/__tests__/trophies.test.ts checks.
//
// ⚠ THESE ARE NOT THE WORLD CUP BADGES (badgeCatalog.ts, badge-icons.ts). Six share a name with a
// different rule, so never look one up in the other's list.
// =============================================================

export type TrophyMetal = 'bronze' | 'silver' | 'gold' | 'platinum';

type TrophyInfo = { id: string; name: string; metal: TrophyMetal; rule: string; count: number };

export type FormTrophy = TrophyInfo & {
  /** "MW 9, 13, 14". Null until it is won. */
  when: string | null;
  wins: { when: string; detail: string | null }[];
};

export type FormTopDog = Omit<TrophyInfo, 'count'> & { holder: string; you: boolean; since: number };

export type FormTrophies = { topDog: FormTopDog | null; trophies: FormTrophy[] };

export type RoomTrophy = TrophyInfo & {
  /** Leagues it was won in, by the provider's league id. */
  leagues: number[];
  pools: {
    poolId: string;
    poolName: string;
    league: number | null;
    count: number;
    when: string;
    entryNames: string[];
    canOpen: boolean;
  }[];
};

const ART: Record<string, ImageSourcePropType> = {
  matchweek_winner: require('../assets/trophies/matchweek_winner.webp'),
  on_fire: require('../assets/trophies/on_fire.webp'),
  ice_breaker: require('../assets/trophies/ice_breaker.webp'),
  lone_voice: require('../assets/trophies/lone_voice.webp'),
  dark_horse: require('../assets/trophies/dark_horse.webp'),
  stadium_regular: require('../assets/trophies/stadium_regular.webp'),
  big_match: require('../assets/trophies/big_match.webp'),
  hat_trick: require('../assets/trophies/hat_trick.webp'),
  payback: require('../assets/trophies/payback.webp'),
  giant_slayer: require('../assets/trophies/giant_slayer.webp'),
  won_ugly: require('../assets/trophies/won_ugly.webp'),
  unbeaten: require('../assets/trophies/unbeaten.webp'),
  knockout: require('../assets/trophies/knockout.webp'),
  comeback: require('../assets/trophies/comeback.webp'),
  manager_of_the_month: require('../assets/trophies/manager_of_the_month.webp'),
  inferno: require('../assets/trophies/inferno.webp'),
  one_away: require('../assets/trophies/one_away.webp'),
  perfect_week: require('../assets/trophies/perfect_week.webp'),
  century: require('../assets/trophies/century.webp'),
  double_century: require('../assets/trophies/double_century.webp'),
  draw_specialist: require('../assets/trophies/draw_specialist.webp'),
  sharpshooter: require('../assets/trophies/sharpshooter.webp'),
  marksman: require('../assets/trophies/marksman.webp'),
  deadeye: require('../assets/trophies/deadeye.webp'),
  golden_boot: require('../assets/trophies/golden_boot.webp'),
  long_reign: require('../assets/trophies/long_reign.webp'),
  invincible: require('../assets/trophies/invincible.webp'),
  clean_sweep: require('../assets/trophies/clean_sweep.webp'),
  top_dog: require('../assets/trophies/top_dog.webp'),
};

/** A trophy newer than this app has no picture here, so it borrows the matchweek winner's cup. */
export const trophyArt = (id: string): ImageSourcePropType => ART[id] ?? ART.matchweek_winner;

/** The four metals. The silver is the podium's. Same as METAL_COLOR on the website. */
export const METAL_COLOR: Record<TrophyMetal, string> = {
  bronze: '#CD7F32',
  silver: '#A7B0C4',
  gold: '#F5C518',
  platinum: '#8FD3FF',
};
