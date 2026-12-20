// =============================================================
// A pool's landing page, as data (Customize Design step 7)
// =============================================================
// The server builds one `LandingView` (lib/pools/landingData.ts) and the page draws it
// (app/play/[slug]/landing). The page is a shared frame — nav, hero, next match, the season so far,
// how it works, prizes, the join card — around ONE section per game, each leading with that game's
// own story (Pick'em: the call of the week + standings; Showdown: the fight card; Last Man
// Standing: who's still standing, no rank; Table: the pool beside the real table; World Cup: the
// standings and the road through the rounds).
//
// Mockups: the landing canvas, pages "First examples" and "By pool type" (Ryan, 2026-12-20).
// Everything here is pure, so the words and colour rules are tested without a database.
// =============================================================

import { contrastRatio } from '@/lib/design/colourOnSurface'

export type LandingKind = 'world_cup' | 'pickem' | 'showdown' | 'last_man_standing' | 'table'

export type LandingLink = { label: string; href: string }

export type LandingSide = { name: string; crest: string | null }

/** The "Next up" card: a match, its countdown, and how far the round has got. */
export type LandingNext = {
  stage: string
  played: string
  /** The phone's shorter forms ("MW 16", "9 of 10 played"). */
  stageShort: string
  playedShort: string
  home: LandingSide
  away: LandingSide
  kickoff: string
  live: boolean
  score: [number, number] | null
}

export type LandingProgress =
  | {
      kind: 'stages'
      title: string
      caption: string
      stages: { key: string; label: string; status: 'done' | 'current' | 'upcoming' }[]
    }
  | {
      kind: 'season'
      caption: string
      /** The matchweek being played or next up (1-based). */
      current: number
      total: number
      /** The pool's first matchweek: weeks before it show as "before this pool began". */
      startedAt: number
    }

/** One row of a standings table. `move` is places gained (+) or lost (−) since last time. */
export type LandingRow = {
  name: string
  points: string
  move: number
  /** Pick'em: the last five calls, oldest first. */
  form?: ('right' | 'miss')[]
  /** Showdown: wins-ties-losses. */
  record?: string
}

export type LandingSection =
  | { kind: 'world_cup'; board: LandingBoard; champion: LandingSide | null }
  | { kind: 'pickem'; calls: LandingCalls | null; board: LandingBoard }
  | { kind: 'showdown'; fightCard: LandingFightCard | null; results: LandingResults | null; ladder: LandingBoard }
  | { kind: 'last_man_standing'; round: LandingLmsRound | null; honours: LandingHonours | null }
  | { kind: 'table'; board: LandingBoard; real: LandingRealTable | null }

export type LandingBoard = {
  title: string
  lead: string | null
  rows: LandingRow[]
  /** e.g. "Showing top 10 of 42 players". */
  foot: string
  final: boolean
}

export type LandingCalls = {
  lead: string
  top: { match: string; got: string; who: string }
  more: { match: string; got: string; who: string }[]
  /** "Matchweek 16 so far: Tommy O leads with 4 of 8 right." */
  leader: string | null
}

export type LandingFightCard = { title: string; caption: string; duels: { a: LandingDuelSide; b: LandingDuelSide }[] }
export type LandingDuelSide = { name: string; record: string }
export type LandingResults = {
  lead: string
  rows: { winner: string; winnerPoints: number; loser: string; loserPoints: number; tie: boolean }[]
}

export type LandingLmsRound = {
  title: string
  standing: { name: string; detail: string; settled: boolean }[]
  out: { name: string; detail: string }[]
  chips: string[]
}
export type LandingHonours = { lead: string; groups: { label: string; names: string[] }[] }

export type LandingRealTable = { title: string; rows: { rank: number; club: string; played: number; gd: number; points: number }[] }

export type LandingShell = {
  slug: string
  /** The banner name when set, else the pool's name: the page's own title. */
  title: string
  logoUrl: string | null
  emoji: string | null
  /** The pool's competition (external league id), for the league-logo fallback tile. */
  league: number | null
  main: string
  /** Buttons on the hero (the main colour's gradient). */
  accent: string
  onAccent: string
  /** Buttons on a light surface (nav, join card): the accent, or the main colour if the accent is too pale. */
  button: string
  onButton: string
  badge: string
  live: boolean
  heading: [string, string]
  sub: string
  /** The pool's description, shown when its admin ticks it. */
  note: string | null
  meta: string[]
  primary: LandingLink
  secondary: LandingLink | null
  nav: LandingLink[]
  navCta: LandingLink
  next: LandingNext | null
  progress: LandingProgress | null
  how: { title: string; text: string }[]
  /** Only the places that have a prize. Null hides the section. */
  prizes: { place: string; prize: string }[] | null
  join: { title: string; sub: string; mode: string; pill: string; button: LandingLink }
}

export type LandingView = { shell: LandingShell; section: LandingSection }

/**
 * The TV board's rows: rank, name, points, movement, and the game's own columns (`columns` names
 * them): World Cup Exact / Correct / Bonus; Pick'em Correct (and Exact at Scores depth); Showdown
 * W-T-L / Duel points; Table none. Last Man Standing has no TV board: it has no ranking to show.
 */
export type TvPlayer = { rank: number; name: string; points: number; move: number; stats: (string | number)[] }
export type TvBoard = { players: TvPlayer[]; columns: string[]; mode: string; isMock: boolean }

// ── Colours ────────────────────────────────────────────────────────────────────────────────

const INK = '#1B2340'
const WHITE = '#FFFFFF'

/**
 * Words on a coloured button: white when it reads (4.5 : 1), else the main colour, else ink. The live
 * page had white on The Road To Glory's gold at about 2 : 1.
 */
export function wordsOn(background: string, main: string): string {
  for (const c of [WHITE, main, INK]) if (contrastRatio(c, background) >= 4.5) return c
  return INK
}

/**
 * A button on a light surface: the accent, unless it nearly vanishes against white (an unset accent
 * falls back to white marks), in which case the main colour.
 */
export function lightSurfaceButton(accent: string, main: string): string {
  return contrastRatio(accent, WHITE) >= 1.6 ? accent : main
}

// ── Words ──────────────────────────────────────────────────────────────────────────────────

export function plural(n: number, word: string): string {
  return `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`
}

export const MODE_LABEL: Record<LandingKind, string> = {
  world_cup: 'Full Tournament',
  pickem: 'Pick’em',
  showdown: 'Showdown',
  last_man_standing: 'Last Man Standing',
  table: 'Table',
}

/** Only the places with a prize, in order; null when there are none (the section is left out). */
export function prizeList(prizes: (string | null | undefined)[]): { place: string; prize: string }[] | null {
  const places = ['1st place', '2nd place', '3rd place']
  const list = prizes
    .map((p, i) => ({ place: places[i], prize: (p ?? '').trim() }))
    .filter((p) => p.place && p.prize.length > 0)
  return list.length ? list : null
}

/** "Free to play", or the entry fee in its currency. */
export function entryLabel(fee: number | null | undefined, currency: string | null | undefined): string {
  if (!fee || fee <= 0) return 'Free to play'
  return `${new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }).format(fee)} entry`
}

/**
 * The hero's words and steps for each game. `competition` is the league's own name ("Premier
 * League"), so a La Liga pool never says Premier League.
 */
export function gameCopy(
  kind: Exclude<LandingKind, 'world_cup'>,
  ctx: { competition: string; depth: 'results' | 'scores' | null; tableLocked: boolean },
): { line2: string; sub: string; how: { title: string; text: string }[] } {
  const join = { title: 'Join the pool', text: 'Make a free account and join with the link or the pool code. Takes a minute.' }
  switch (kind) {
    case 'pickem':
      return ctx.depth === 'results'
        ? {
            line2: 'Call every result',
            sub: `Pick the result of every ${ctx.competition} match: home win, draw or away win. Points for every one you get right.`,
            how: [
              join,
              { title: 'Call every result', text: 'Home win, draw or away win, for every match, before it kicks off.' },
              { title: 'Climb the standings', text: 'Points for every result you get right. Join any time and start with the next match.' },
            ],
          }
        : {
            line2: `Predict every ${ctx.competition} match`,
            sub: 'Call the score of every match before kick-off. Points for the right result, more for the exact score. Join any time and start with the next match.',
            how: [
              join,
              { title: 'Predict every match', text: 'Call the score of every match before it kicks off.' },
              { title: 'Climb the standings', text: 'Points for the right result, more for the right goal difference, most for the exact score.' },
            ],
          }
    case 'showdown':
      return {
        line2: 'Head-to-head, every matchweek',
        sub: 'Everyone predicts the matchweek. Then you’re drawn against one player: outscore them and win 500 points, tie for 250.',
        how: [
          { title: 'Predict the matchweek', text: 'Call the score of every match before it kicks off. Your picks earn points on their own.' },
          { title: 'Meet your opponent', text: 'You’re drawn against one player each matchweek.' },
          { title: 'Win the duel', text: 'Outscore them for 500 points, tie for 250. Duel points add to your picks points on the ladder.' },
        ],
      }
    case 'last_man_standing':
      return {
        line2: 'Pick a winner. Survive the week.',
        sub: 'Pick one club each matchweek. If they win, you’re through. A draw or a defeat and you’re out. The last one standing wins the round.',
        how: [
          { title: 'Pick one club', text: 'Each matchweek, pick a club you think will win.' },
          { title: 'Survive', text: 'A win and you’re through to the next matchweek. A draw or a defeat and you’re out of the round.' },
          { title: 'Be the last one standing', text: 'The last player left wins the round. Then a new round starts and everyone’s back in.' },
        ],
      }
    case 'table':
      return ctx.tableLocked
        ? {
            line2: 'Call the final table',
            sub: `Everyone predicted where every club will finish. Points come from how close each prediction is to the real table. They’re provisional until the season ends.`,
            how: [
              { title: 'Predict the table', text: 'Before the deadline, put every club in the order you think they’ll finish.' },
              { title: 'Get closer, score more', text: 'Each club scores by how close you placed it, with bonuses for the champions, the top four and the bottom three.' },
              { title: 'Win at the end', text: 'Points move with the real table all season. The final table decides it.' },
            ],
          }
        : {
            line2: 'Call the final table',
            sub: `Put every ${ctx.competition} club in the order you think they’ll finish. Points come from how close you get to the real table.`,
            how: [
              join,
              { title: 'Predict the table', text: 'Before the deadline, put every club in the order you think they’ll finish.' },
              { title: 'Win at the end', text: 'Points move with the real table all season. The final table decides it.' },
            ],
          }
  }
}

// ── The share preview (Customize Design step 8) ────────────────────────────────────────────

/**
 * What a shared landing link shows in a chat: the title and description under the picture, and the
 * picture's own words (mockup: Customize Design canvas → Share preview). The words follow the game,
 * and say "Join" while joining makes sense. No member is named: the preview travels further than
 * the page.
 */
export type LandingShare = {
  title: string
  description: string
  kicker: string
  heading: [string, string]
  meta: string
}

export function shareCopy(p: {
  title: string
  kind: LandingKind
  /** "Premier League", for the words. */
  competition: string
  /** "Premier League 2026/27", for the kicker. */
  seasonName: string
  depth: 'results' | 'scores' | null
  tableLocked: boolean
  members: number
  entry: string
}): LandingShare {
  const line2 =
    p.kind === 'world_cup'
      ? 'World Cup Pool'
      : gameCopy(p.kind, { competition: p.competition, depth: p.depth, tableLocked: p.tableLocked }).line2
  const heading: [string, string] = p.kind === 'world_cup' ? [`${p.title}’s`, line2] : [p.title, line2]
  const joinable = !(p.kind === 'table' && p.tableLocked)
  const meta = !joinable
    ? `${plural(p.members, 'player')} · Predictions closed`
    : p.members === 0
      ? `Be the first to join · ${p.entry}`
      : `Join ${plural(p.members, 'player')} · ${p.entry}`
  return {
    title: p.kind === 'world_cup' ? `${p.title}’s World Cup Pool` : p.title,
    description: `${line2} · ${joinable ? p.entry : 'Predictions closed'} · on SportPool`,
    kicker: `${p.seasonName} · ${MODE_LABEL[p.kind]}`,
    heading,
    meta,
  }
}
