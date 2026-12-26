// =============================================================
// LEAGUE TROPHIES: what each one is, and how a won one is written down
// =============================================================
// Pick'em and Showdown (Ryan approved the sets on 2026-12-25,
// drafts/2026-12-25_league_trophies_plan.md). Last Man Standing and Table join this list with theirs.
//
// ⚠ NOTHING HERE DECIDES WHO WON ANYTHING. Migration 225 judges each matchweek as it settles and keeps
// what it gave (`league_trophies`). This file only names it, says how it is won, and leaves out what a
// pool cannot win. The numbers below that repeat 225's (members, clubs, targets) are held to it by
// `__tests__/trophies.test.ts`.
//
// ⭐ THE APP HAS NO COPY. The server sends names, rules and dates ready to show, to the website and the
// app alike, so a reworded rule needs no OTA. The app carries only the pictures.
//
// ⚠ THESE ARE NOT THE WORLD CUP BADGES. Six share a name and a picture (On Fire, Ice Breaker, Dark Horse,
// Stadium Regular, Top Dog, Sharpshooter) with a different rule, so never look one up in the other's list.
//
// PURE: no React, no Supabase.
// =============================================================

export type TrophyMetal = 'bronze' | 'silver' | 'gold' | 'platinum'

/** What decides which trophies a pool can win. */
export type TrophyPool = {
  mode: 'pickem' | 'showdown'
  depth: 'results' | 'scores'
  /** People playing, and their entries. One person can hold several. */
  members: number
  entries: number
  /** Clubs in the league: 18 or 20. */
  clubs: number
  /** Matches from the pool's first matchweek to the season's last. */
  matches: number
  /** The league's provider id: 39 is the Premier League. */
  league: number | null
}

/** What a rule's sentence can depend on. Both are unknown when a trophy spans several pools. */
type Wording = { target: number | null; league: number | null }

type Trophy = {
  name: string
  metal: TrophyMetal
  rule: string | ((w: Wording) => string)
  /** A pool that fails this never shows the trophy. */
  needs?: (pool: TrophyPool) => boolean
  /** A season target, written for 380 matches and scaled to the matches a pool has. */
  target?: number
}

const members = (n: number) => (p: TrophyPool) => p.members >= n
const scores = (p: TrophyPool) => p.depth !== 'results'
const duels = (p: TrophyPool) => p.mode === 'showdown'

/** 225's five pairs, by league, as the fixture is known. */
const BIG_MATCH: Record<number, string> = {
  39: 'Liverpool v Manchester United',
  140: 'Barcelona v Real Madrid',
  135: 'Inter v AC Milan',
  78: 'Bayern München v Borussia Dortmund',
  61: 'Paris Saint Germain v Marseille',
}

const season = (what: string) => (w: Wording) => `${w.target} ${what} in a season`

/** In the order a pool shows the ones still to win. */
export const TROPHIES: Record<string, Trophy> = {
  matchweek_winner: { name: 'Matchweek Winner', metal: 'silver', rule: 'Most points in the pool that matchweek. Up to three can share it', needs: members(4) },
  on_fire: { name: 'On Fire', metal: 'silver', rule: '5 matches in a row right' },
  ice_breaker: { name: 'Ice Breaker', metal: 'bronze', rule: 'A right call after 5 or more misses in a row' },
  lone_voice: { name: 'Lone Voice', metal: 'silver', rule: 'The only one in the pool to call a match right', needs: members(4) },
  dark_horse: { name: 'Dark Horse', metal: 'silver', rule: 'Called a result fewer than a quarter of the pool picked', needs: members(12) },
  stadium_regular: { name: 'Stadium Regular', metal: 'bronze', rule: 'Picked every match in a calendar month' },
  big_match: {
    name: 'Big Match',
    metal: 'bronze',
    rule: (w) => `Called ${(w.league !== null && BIG_MATCH[w.league]) || 'the league’s biggest fixture'} right`,
    needs: (p) => p.league !== null && p.league in BIG_MATCH,
  },
  hat_trick: { name: 'Hat-trick', metal: 'silver', rule: '3 exact scores in one matchweek', needs: scores },
  payback: { name: 'Payback', metal: 'bronze', rule: 'Beat someone who won the last time you met', needs: duels },
  giant_slayer: { name: 'Giant Slayer', metal: 'silver', rule: 'Beat whoever was top of the pool', needs: (p) => duels(p) && p.members >= 4 },
  won_ugly: { name: 'Won Ugly', metal: 'silver', rule: 'Won a duel with your lowest score so far, or level with it', needs: duels },
  unbeaten: { name: 'Unbeaten', metal: 'silver', rule: '5 duels in a row without losing', needs: duels },
  knockout: { name: 'Knockout', metal: 'gold', rule: 'Won a duel by 4 or more right calls', needs: duels },
  comeback: { name: 'Comeback', metal: 'silver', rule: 'Climbed at least 3 places and a quarter of the pool in one matchweek', needs: members(8) },
  manager_of_the_month: { name: 'Manager of the Month', metal: 'gold', rule: 'Most points in the pool over a calendar month', needs: members(4) },
  inferno: { name: 'Inferno', metal: 'gold', rule: '10 matches in a row right' },
  one_away: { name: 'One Away', metal: 'silver', rule: 'Every match in the matchweek right but one' },
  perfect_week: { name: 'Perfect Week', metal: 'platinum', rule: 'Every match in the matchweek right' },
  century: { name: 'Century', metal: 'bronze', rule: '100 matches called right in a season', needs: (p) => p.matches >= 100 },
  double_century: { name: 'Double Century', metal: 'silver', rule: '200 matches called right in a season', needs: (p) => p.clubs === 20 && p.matches >= 200 },
  draw_specialist: { name: 'Draw Specialist', metal: 'gold', rule: season('draws called right'), target: 20 },
  sharpshooter: { name: 'Sharpshooter', metal: 'bronze', rule: season('exact scores'), target: 10, needs: scores },
  marksman: { name: 'Marksman', metal: 'silver', rule: season('exact scores'), target: 30, needs: scores },
  deadeye: { name: 'Deadeye', metal: 'gold', rule: season('exact scores'), target: 40, needs: scores },
  golden_boot: { name: 'Golden Boot', metal: 'gold', rule: 'Most exact scores in the pool when the season ends', needs: (p) => scores(p) && p.members >= 4 },
  long_reign: { name: 'Long Reign', metal: 'platinum', rule: 'Top Dog for 5 matchweeks in a row', needs: members(4) },
  invincible: { name: 'Invincible', metal: 'platinum', rule: '10 duels in a row without losing', needs: duels },
  clean_sweep: { name: 'Clean Sweep', metal: 'platinum', rule: 'Beaten everyone in the pool at least once', needs: (p) => duels(p) && p.entries >= 6 && p.entries <= 18 },
}

/** Held, not won: whoever is first after the latest settled matchweek. It has no row in 225's table. */
export const TOP_DOG: Trophy = {
  name: 'Top Dog',
  metal: 'gold',
  rule: 'First in the pool right now. It moves when you’re passed',
  needs: members(4),
}

/** Migration 225's `league_trophy_target`, from the pool's own number of matches. */
export const seasonTarget = (fullSeason: number, matches: number): number => Math.max(1, Math.round((fullSeason * matches) / 380))

const ruleOf = (t: Trophy, w: Wording): string => (typeof t.rule === 'string' ? t.rule : t.rule(w))

// -------------------------------------------------------------
// What was won
// -------------------------------------------------------------

/** A stored trophy, with the match it was won on when it was won on one. */
export type TrophyRow = {
  trophy: string
  /** A fixture id, a matchweek, a calendar month ('2026-11') or 'season'. */
  occasion: string
  matchweek: number
  match: string | null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The month of a trophy won over one, from its name alone: no clock, so no time zone. */
const monthOf = (occasion: string): string | null => {
  const m = /^\d{4}-(\d{2})$/.exec(occasion)
  return m ? (MONTHS[Number(m[1]) - 1] ?? null) : null
}

/** "MW 14", or "Nov". */
const whenOf = (r: TrophyRow): string => monthOf(r.occasion) ?? `MW ${r.matchweek}`

const newestFirst = (a: TrophyRow, b: TrophyRow) => b.matchweek - a.matchweek || b.occasion.localeCompare(a.occasion)

/** "MW 9, 13, 14" or "Oct, Nov": where these were won, oldest first, keeping only the newest `most`. */
export function whenLine(rows: TrophyRow[], most = Infinity): string {
  const seen = [...new Set([...rows].sort(newestFirst).map((r) => monthOf(r.occasion) ?? String(r.matchweek)))]
  const shown = seen.slice(0, most).reverse().join(', ')
  return rows.length > 0 && monthOf(rows[0].occasion) === null ? `MW ${shown}` : shown
}

/** Both screens' trophy: enough to draw its tile and open its sheet. */
export type TrophyInfo = { id: string; name: string; metal: TrophyMetal; rule: string; count: number }

// -------------------------------------------------------------
// The Form tab: one entry in one pool
// -------------------------------------------------------------

export type FormTrophy = TrophyInfo & {
  /** "MW 9, 13, 14". Null until it is won. */
  when: string | null
  /** Each time it was won, newest first. */
  wins: { when: string; detail: string | null }[]
}

export type FormTopDog = Omit<TrophyInfo, 'count'> & { holder: string; you: boolean; since: number }

export type FormTrophies = { topDog: FormTopDog | null; trophies: FormTrophy[] }

/** How many matchweeks fit under a tile. */
const TILE_WEEKS = 3

/** Trophies whose story is the duel they were won in. */
const ONE_DUEL = new Set(['payback', 'giant_slayer', 'won_ugly', 'knockout'])

/**
 * The Trophies card: what this entry has won, newest first, then what the pool can still give.
 * `beat` says who a matchweek's duel was against, for the trophies one duel wins.
 *
 * ⚠ A trophy already won is always shown, even if the pool has since become too small to win it in.
 */
export function formTrophies(pool: TrophyPool, rows: TrophyRow[], beat: (matchweek: number) => string | null = () => null): FormTrophy[] {
  const all = Object.entries(TROPHIES).flatMap(([id, t]): FormTrophy[] => {
    const won = rows.filter((r) => r.trophy === id).sort(newestFirst)
    if (won.length === 0 && t.needs && !t.needs(pool)) return []
    return [
      {
        id,
        name: t.name,
        metal: t.metal,
        rule: ruleOf(t, { target: t.target ? seasonTarget(t.target, pool.matches) : null, league: pool.league }),
        count: won.length,
        when: won.length > 0 ? whenLine(won, TILE_WEEKS) : null,
        wins: won.map((r) => ({ when: whenOf(r), detail: r.match ?? (ONE_DUEL.has(id) ? beat(r.matchweek) : null) })),
      },
    ]
  })
  const newest = new Map(rows.map((r) => [r.trophy, 0]))
  for (const r of rows) newest.set(r.trophy, Math.max(newest.get(r.trophy) ?? 0, r.matchweek))
  // `sort` is stable, so trophies level on their newest matchweek keep the list's order.
  return all.sort((a, b) => (newest.get(b.id) ?? -1) - (newest.get(a.id) ?? -1))
}

/**
 * Who holds Top Dog and since when, from whoever was first after each settled matchweek.
 * Null when nothing has settled, the pool is too small, or the holder has left.
 */
export function topDogOf(
  pool: TrophyPool,
  firsts: { entryId: string; name: string; matchweek: number; left: boolean }[],
  viewerEntryId: string,
): FormTopDog | null {
  if (!TOP_DOG.needs!(pool)) return null
  const [latest, ...before] = [...firsts].sort((a, b) => b.matchweek - a.matchweek)
  if (!latest || latest.left) return null
  let since = latest.matchweek
  for (const f of before) {
    if (f.entryId !== latest.entryId) break
    since = f.matchweek
  }
  return {
    id: 'top_dog',
    name: TOP_DOG.name,
    metal: TOP_DOG.metal,
    rule: TOP_DOG.rule as string,
    holder: latest.name,
    you: latest.entryId === viewerEntryId,
    since,
  }
}

// -------------------------------------------------------------
// The Trophy Room: everything one member has won, in every pool
// -------------------------------------------------------------

export type RoomTrophyRow = TrophyRow & {
  poolId: string
  poolName: string
  league: number | null
  /** The pool's matches, for a season target's sentence. Null when not needed. */
  matches: number | null
  entryName: string | null
  /** False once the member has left: the trophy stays, the way into the pool does not. */
  canOpen: boolean
}

export type RoomTrophy = TrophyInfo & {
  /** Leagues it was won in, the most first. */
  leagues: number[]
  pools: { poolId: string; poolName: string; league: number | null; count: number; when: string; entryNames: string[]; canOpen: boolean }[]
}

const mostFirst = (a: { count: number }, b: { count: number }) => b.count - a.count

function groupBy<T, K>(rows: T[], key: (r: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>()
  for (const r of rows) out.set(key(r), [...(out.get(key(r)) ?? []), r])
  return out
}

/** One entry per trophy, the most won first, each with the pools and matchweeks it came from. */
export function roomTrophies(rows: RoomTrophyRow[]): RoomTrophy[] {
  return [...groupBy(rows, (r) => r.trophy)]
    .flatMap(([id, won]): RoomTrophy[] => {
      const t = TROPHIES[id]
      if (!t) return []
      const leagues = [...groupBy(won, (r) => r.league)]
        .sort(([, a], [, b]) => b.length - a.length)
        .flatMap(([league]) => (league === null ? [] : [league]))
      // Pools can have different targets. The lowest is true of every one of them.
      const matches = won.flatMap((r) => (r.matches === null ? [] : [r.matches]))
      const target = t.target ? seasonTarget(t.target, matches.length > 0 ? Math.min(...matches) : 380) : null
      const pools = [...groupBy(won, (r) => r.poolId)]
        .map(([poolId, here]) => {
          const names = [...new Set(here.flatMap((r) => (r.entryName ? [r.entryName] : [])))].sort((a, b) => a.localeCompare(b))
          return {
            poolId,
            poolName: here[0].poolName,
            league: here[0].league,
            count: here.length,
            when: whenLine(here),
            // Named only when two or more of your entries won it, as the badges' sheet does.
            entryNames: names.length > 1 ? names : [],
            canOpen: here.some((r) => r.canOpen),
          }
        })
        .sort((a, b) => mostFirst(a, b) || a.poolName.localeCompare(b.poolName))
      return [
        {
          id,
          name: t.name,
          metal: t.metal,
          rule: ruleOf(t, { target, league: leagues.length === 1 ? leagues[0] : null }),
          count: won.length,
          leagues,
          pools,
        },
      ]
    })
    .sort((a, b) => mostFirst(a, b) || a.name.localeCompare(b.name))
}
