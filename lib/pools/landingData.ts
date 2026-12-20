import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { resolveDesign } from '@/lib/pools/design'
import {
  MODE_LABEL,
  entryLabel,
  gameCopy,
  lightSurfaceButton,
  plural,
  prizeList,
  wordsOn,
  type LandingKind,
  type LandingNext,
  type LandingRow,
  type LandingSection,
  type LandingShell,
  type LandingView,
  type TvBoard,
  shareCopy,
  type LandingShare,
} from '@/lib/pools/landingView'
import { readLeagueLeaderboard, type LeagueLeaderboard, type LeagueLeaderboardRow } from '@/lib/league/leaderboard'
import { getLeagueSeasonCached } from '@/lib/league/season'
import { inPlayMatchweekId, openMatchweekId, readAllLeaguePredictions, readLeagueStandings, type MatchweekRow } from '@/lib/league/read'
import { buildDuelRecords } from '@/lib/league/duelRecord'
import type { DuelRow } from '@/lib/league/duels'
import { getLeaderboardForPool } from '@/app/play/[slug]/getLeaderboard'
import { getTournamentSummary } from '@/app/play/[slug]/getTournamentSummary'
import { hiddenNames, publicName } from '@/lib/pools/publicPage'

// =============================================================
// Build a pool's landing page from stored rows (Customize Design step 7)
// =============================================================
// Service role throughout: the page is public and its pool's members are not the reader. What it
// shows is therefore decided HERE, not by RLS:
//   · names are the name a member plays under in the pool (`entry_name`), never an email;
//   · Last Man Standing never shows a rank, and a sealed pick stays sealed (viewer = nobody);
//   · Showdown's fight card shows only draws already opened (`drawn_at` stamped, 164);
//   · Table never shows anyone's predicted table;
//   · Pick'em's call of the week uses only completed matches (their picks are long past lock).
// =============================================================

/** The pool columns the page reads (`*` plus two embeds). */
export const LANDING_POOL_SELECT = '*, pool_members(count), tournaments(name, external_league_id), league_seasons(competition_name), landing_takedowns(taken_down_at)'

type Pool = Record<string, unknown> & {
  pool_id: string
  pool_name: string
  description: string | null
  brand_slug: string
  brand_name: string | null
  brand_logo_url: string | null
  brand_emoji: string | null
  brand_color: string | null
  brand_accent: string | null
  brand_show_description: boolean | null
  brand_prize_1st: string | null
  brand_prize_2nd: string | null
  brand_prize_3rd: string | null
  entry_fee: number | null
  entry_fee_currency: string | null
  status: string
  prediction_mode: string | null
  tournament_id: string
  league_mode: string | null
  league_depth: string | null
  league_season_id: string | null
  league_start_matchweek: number | null
  league_table_lock_at: string | null
  pool_members?: { count: number }[]
  tournaments?: { name: string; external_league_id: number | null } | { name: string; external_league_id: number | null }[] | null
  league_seasons?: { competition_name: string } | { competition_name: string }[] | null
}

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null))

/**
 * The name a member plays under in this pool, or their initials if they hide their name on public
 * pages (218). `hidden` is read once per page (hiddenNames).
 */
function nameOf(row: Pick<LeagueLeaderboardRow, 'entry_name' | 'username' | 'user_id'>, hidden: Set<string>): string {
  return publicName(row.entry_name?.trim() || row.username || 'Player', hidden.has(row.user_id))
}

function kindOf(pool: Pool): LandingKind {
  switch (pool.league_mode) {
    case 'pickem':
    case 'showdown':
    case 'last_man_standing':
    case 'table':
      return pool.league_mode
    default:
      return 'world_cup'
  }
}

export async function readLandingView(admin: SupabaseClient, pool: Pool, now = Date.now()): Promise<LandingView> {
  const kind = kindOf(pool)
  return kind === 'world_cup' ? worldCupView(admin, pool) : leagueView(admin, pool, kind, now)
}

// ── The frame's colours and fixed parts ───────────────────────────────────────────────────

function colours(pool: Pool, league: number | null) {
  const design = resolveDesign(pool, league)
  const main = design?.color ?? '#1B2340'
  const accent = design?.accent ?? '#FFFFFF'
  const button = lightSurfaceButton(accent, main)
  return { main, accent, onAccent: wordsOn(accent, main), button, onButton: wordsOn(button, main), name: design?.name || '' }
}

function baseShell(pool: Pool, league: number | null) {
  const c = colours(pool, league)
  const members = pool.pool_members?.[0]?.count ?? 0
  return {
    slug: pool.brand_slug,
    title: c.name || pool.pool_name,
    logoUrl: pool.brand_logo_url,
    emoji: pool.brand_emoji,
    league,
    main: c.main,
    accent: c.accent,
    onAccent: c.onAccent,
    button: c.button,
    onButton: c.onButton,
    note: pool.brand_show_description && pool.description?.trim() ? pool.description.trim() : null,
    prizes: prizeList([pool.brand_prize_1st, pool.brand_prize_2nd, pool.brand_prize_3rd]),
    members,
    playersLabel: plural(members, 'player'),
    entry: entryLabel(pool.entry_fee, pool.entry_fee_currency),
    joinHref: `/play/${pool.brand_slug}/join`,
  }
}

function boardFoot(shown: number, total: number): string {
  return shown < total ? `Showing top ${shown} of ${plural(total, 'player')}` : `All ${plural(total, 'player')}`
}

// ── World Cup ──────────────────────────────────────────────────────────────────────────────

async function worldCupView(admin: SupabaseClient, pool: Pool): Promise<LandingView> {
  const tournament = one(pool.tournaments)
  const base = baseShell(pool, tournament?.external_league_id ?? null)
  const [{ players, isMock }, summary] = await Promise.all([getLeaderboardForPool(pool.pool_id), getTournamentSummary(pool.tournament_id)])
  const hidden = await hiddenNames(admin, players.map((p) => p.userId ?? ''))
  const pre = summary.phase === 'pre'
  const rows: LandingRow[] = isMock
    ? []
    : players.slice(0, 10).map((p) => ({
        name: publicName(p.name, !!p.userId && hidden.has(p.userId)),
        points: p.points.toLocaleString('en-US'),
        move: p.move,
        form: p.form.map((f) => (f === 'miss' ? 'miss' : 'right')),
      }))
  const comp = tournament?.name ?? 'FIFA World Cup 2026'
  const nm = summary.nextMatch
  const shell: LandingShell = {
    ...base,
    badge: pre ? comp : `${comp} · Live`,
    live: !pre,
    heading: [`${base.title}’s`, 'World Cup Pool'],
    sub: pre
      ? 'Predict match scores round by round, compete against friends, and climb the standings. Free to join.'
      : `The tournament is under way: ${summary.completed} of ${summary.total} matches played.`,
    meta: [base.playersLabel, base.entry],
    primary: pre ? { label: 'Join the pool', href: base.joinHref } : { label: 'See the standings ↓', href: '#standings' },
    secondary: pre ? { label: 'How it works ↓', href: '#how-it-works' } : { label: 'Open TV board →', href: `/tv/${base.slug}` },
    nav: [
      { label: 'Standings', href: '#standings' },
      ...(base.prizes ? [{ label: 'Prizes', href: '#prizes' }] : []),
      ...(pre ? [{ label: 'How it works', href: '#how-it-works' }] : []),
    ],
    navCta: pre ? { label: 'Join pool', href: base.joinHref } : { label: 'Standings', href: '#standings' },
    next: nm
      ? {
          stage: nm.stageLabel,
          played: `${summary.completed} of ${summary.total} played`,
          stageShort: nm.stageLabel,
          playedShort: `${summary.completed} of ${summary.total} played`,
          home: { name: nm.homeTeam ?? 'TBD', crest: nm.homeFlag },
          away: { name: nm.awayTeam ?? 'TBD', crest: nm.awayFlag },
          kickoff: nm.kickoff,
          live: nm.isLiveNow,
          score: nm.isLiveNow ? [nm.homeScore, nm.awayScore] : null,
        }
      : null,
    progress: summary.stages.length
      ? { kind: 'stages', title: 'The road through the rounds', caption: `${summary.completed} of ${summary.total} matches played`, stages: summary.stages }
      : null,
    how: pre
      ? [
          { title: 'Join the pool', text: 'Make a free account and join with the link or the pool code. Takes a minute.' },
          { title: 'Predict the matches', text: 'Predict scores round by round as the tournament goes on.' },
          { title: 'Climb the standings', text: 'Points for every correct prediction, more for the exact score.' },
        ]
      : [],
    join: pre
      ? { title: 'Ready to join?', sub: 'Free to join', mode: MODE_LABEL.world_cup, pill: 'Open', button: { label: 'Join the pool', href: base.joinHref } }
      : { title: 'Follow the race', sub: 'The standings move with every result', mode: MODE_LABEL.world_cup, pill: 'Live', button: { label: 'See the standings', href: '#standings' } },
  }
  return {
    shell,
    section: {
      kind: 'world_cup',
      champion: null,
      board: { title: 'Standings', lead: rows.length ? 'Updated after every match' : null, rows, foot: boardFoot(rows.length, players.length), final: false },
    },
  }
}

// ── Leagues ────────────────────────────────────────────────────────────────────────────────

type Fixture = {
  match_id: string
  round_number: number
  match_date: string | null
  is_completed: boolean
  status: string | null
  live_minute: number | null
  home_score_ft: number | null
  away_score_ft: number | null
  home_team: { country_name: string; flag_url: string | null; short_name?: string | null } | null
  away_team: { country_name: string; flag_url: string | null; short_name?: string | null } | null
}

type RawFixture = {
  fixture_id: string
  matchweek_id: string
  home_club_id: string
  away_club_id: string
  kickoff_at: string | null
  status: string | null
  home_goals: number | null
  away_goals: number | null
  is_completed: boolean
  live_minute: number | null
}
type RawClub = { club_id: string; name: string; crest_url: string | null }

/** The cached season's raw rows (lib/league/seasonRead.ts) as matches with club names and crests. */
function toFixtures(season: { clubs: unknown[]; fixtures: unknown[] } | null, matchweeks: MatchweekRow[]): Fixture[] {
  if (!season) return []
  const mwById = new Map(matchweeks.map((m) => [m.matchweek_id, m.matchweek_number]))
  const clubs = new Map((season.clubs as RawClub[]).map((c) => [c.club_id, { country_name: c.name, flag_url: c.crest_url }]))
  return (season.fixtures as RawFixture[])
    .filter((f) => f.kickoff_at && mwById.has(f.matchweek_id))
    .map((f) => ({
      match_id: f.fixture_id,
      round_number: mwById.get(f.matchweek_id)!,
      match_date: f.kickoff_at,
      is_completed: f.is_completed,
      status: f.status,
      live_minute: f.live_minute,
      home_score_ft: f.home_goals,
      away_score_ft: f.away_goals,
      home_team: clubs.get(f.home_club_id) ?? null,
      away_team: clubs.get(f.away_club_id) ?? null,
    }))
}

const isLive = (f: Fixture) => !f.is_completed && f.live_minute != null

function resultOf(f: Fixture): 'home' | 'draw' | 'away' | null {
  if (f.home_score_ft == null || f.away_score_ft == null) return null
  return f.home_score_ft > f.away_score_ft ? 'home' : f.home_score_ft < f.away_score_ft ? 'away' : 'draw'
}

function matchLine(f: Fixture): string {
  return `${f.home_team?.country_name ?? 'Home'} ${f.home_score_ft ?? 0} – ${f.away_score_ft ?? 0} ${f.away_team?.country_name ?? 'Away'}`
}

async function leagueView(admin: SupabaseClient, pool: Pool, kind: Exclude<LandingKind, 'world_cup'>, now: number): Promise<LandingView> {
  const tournament = one(pool.tournaments)
  const league = tournament?.external_league_id ?? null
  const base = baseShell(pool, league)
  const competition = one(pool.league_seasons)?.competition_name ?? tournament?.name ?? 'the league'
  const seasonName = tournament?.name ?? competition
  const seasonId = pool.league_season_id

  const [season, lb] = await Promise.all([
    seasonId ? getLeagueSeasonCached(seasonId) : Promise.resolve(null),
    seasonId
      ? readLeagueLeaderboard(admin, pool.pool_id, { league_season_id: seasonId, league_mode: pool.league_mode, league_depth: pool.league_depth })
      : Promise.resolve({ leaderboard: null, error: null }),
  ])
  const leaderboard = lb.leaderboard
  const hidden = await hiddenNames(admin, (leaderboard?.rows ?? []).map((r) => r.user_id))
  const matchweeks = (season?.matchweeks ?? []) as MatchweekRow[]
  const fixtures = toFixtures(season, matchweeks)
  const startMw = pool.league_start_matchweek ?? 1

  // The matchweek being played, else the one open for picks, else (season over) the last.
  const byNumber = [...matchweeks].sort((a, b) => a.matchweek_number - b.matchweek_number)
  const currentId = inPlayMatchweekId(matchweeks, now) ?? openMatchweekId(matchweeks, now, startMw)
  const current = matchweeks.find((m) => m.matchweek_id === currentId) ?? byNumber[byNumber.length - 1] ?? null
  const mwNumber = current?.matchweek_number ?? 1
  const totalFixtures = matchweeks.reduce((n, m) => n + m.fixture_count, 0)
  const playedFixtures = matchweeks.reduce((n, m) => n + m.completed_fixture_count, 0)
  const seasonLive = playedFixtures > 0 && playedFixtures < totalFixtures

  // Next up: a match in play, else the next kickoff.
  const upcoming = fixtures
    .filter((f) => !f.is_completed && (isLive(f) || new Date(f.match_date!).getTime() > now))
    .sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || new Date(a.match_date!).getTime() - new Date(b.match_date!).getTime())[0]
  const nextMw = upcoming ? matchweeks.find((m) => m.matchweek_number === upcoming.round_number) : null
  const next: LandingNext | null = upcoming
    ? {
        stage: `Matchweek ${upcoming.round_number}`,
        played: nextMw ? `${nextMw.completed_fixture_count} of ${nextMw.fixture_count} played this matchweek` : '',
        stageShort: `MW ${upcoming.round_number}`,
        playedShort: nextMw ? `${nextMw.completed_fixture_count} of ${nextMw.fixture_count} played` : '',
        home: { name: upcoming.home_team?.country_name ?? 'Home', crest: upcoming.home_team?.flag_url ?? null },
        away: { name: upcoming.away_team?.country_name ?? 'Away', crest: upcoming.away_team?.flag_url ?? null },
        kickoff: upcoming.match_date!,
        live: isLive(upcoming),
        score: isLive(upcoming) ? [upcoming.home_score_ft ?? 0, upcoming.away_score_ft ?? 0] : null,
      }
    : null

  const tableLocked = kind === 'table' && !!pool.league_table_lock_at && new Date(pool.league_table_lock_at).getTime() <= now
  const copy = gameCopy(kind, { competition, depth: pool.league_depth === 'results' ? 'results' : 'scores', tableLocked })

  const section = await leagueSection(admin, pool, kind, { leaderboard, fixtures, current, mwNumber, matchweeks, competition, seasonId, now, hidden })

  // The main button follows each game's joining rule (decision 4).
  const joinable = !(kind === 'table' && tableLocked)
  const lmsMeta = leaderboard?.lms ?? null
  const roundOpen = (() => {
    if (kind !== 'last_man_standing' || !lmsMeta) return true
    const first = matchweeks.find((m) => m.matchweek_number === lmsMeta.first_matchweek)
    return !first?.lock_at || new Date(first.lock_at).getTime() > now
  })()
  const joinSub =
    kind === 'pickem'
      ? 'Start with the next match'
      : kind === 'showdown'
        ? `Your first duel is in Matchweek ${Math.max(mwNumber + (current && current.completed_fixture_count > 0 ? 1 : 0), startMw)}`
        : kind === 'last_man_standing'
          ? lmsMeta
            ? roundOpen
              ? `Join now and play Round ${lmsMeta.round_number}`
              : `Join now and play from Round ${lmsMeta.round_number + 1}`
            : 'Join before the first round'
          : joinable
            ? 'Predictions close before the season’s first match'
            : 'The final table decides it'

  const badgeTail =
    kind === 'last_man_standing' && lmsMeta
      ? `Round ${lmsMeta.round_number}`
      : kind === 'table'
        ? tableLocked
          ? 'Predictions closed'
          : 'Predictions open'
        : `Matchweek ${mwNumber}`

  const standingsLabel = kind === 'showdown' ? 'Ladder' : kind === 'last_man_standing' ? 'Still standing' : 'Standings'
  const shell: LandingShell = {
    ...base,
    badge: `${seasonName} · ${badgeTail}`,
    live: seasonLive,
    heading: [base.title, copy.line2],
    sub: copy.sub,
    meta: [
      base.playersLabel,
      base.entry,
      ...(startMw > 1 && kind !== 'table' ? [`Began Matchweek ${startMw}`] : []),
    ],
    primary: joinable ? { label: 'Join the pool', href: base.joinHref } : { label: 'See the standings ↓', href: '#standings' },
    secondary: joinable
      ? { label: kind === 'showdown' ? 'See the ladder ↓' : kind === 'last_man_standing' ? 'See who’s still standing ↓' : 'See the standings ↓', href: '#standings' }
      : { label: 'How it works ↓', href: '#how-it-works' },
    nav: [
      ...(kind === 'showdown' ? [{ label: 'Fight card', href: '#fight-card' }] : []),
      ...(kind === 'pickem' && section.kind === 'pickem' && section.calls ? [{ label: 'Call of the week', href: '#calls' }] : []),
      { label: standingsLabel, href: '#standings' },
      ...(base.prizes ? [{ label: 'Prizes', href: '#prizes' }] : []),
      { label: 'How it works', href: '#how-it-works' },
    ],
    navCta: joinable ? { label: 'Join pool', href: base.joinHref } : { label: 'Standings', href: '#standings' },
    next,
    progress: matchweeks.length
      ? {
          kind: 'season',
          caption: `Matchweek ${mwNumber} of ${matchweeks.length} · ${playedFixtures} of ${totalFixtures} matches played`,
          current: mwNumber,
          total: matchweeks.length,
          startedAt: kind === 'table' ? 1 : startMw,
        }
      : null,
    how: copy.how,
    join: {
      title: joinable ? 'Ready to join?' : 'Predictions are closed',
      sub: joinSub,
      mode: MODE_LABEL[kind],
      pill: kind === 'table' ? (leaderboard?.is_final ? 'Final' : 'Provisional') : kind === 'last_man_standing' && lmsMeta ? `Round ${lmsMeta.round_number}` : seasonLive ? 'Live' : 'Open',
      button: joinable ? { label: 'Join the pool', href: base.joinHref } : { label: 'See the standings', href: '#standings' },
    },
  }
  return { shell, section }
}

type Ctx = {
  leaderboard: LeagueLeaderboard | null
  fixtures: Fixture[]
  current: MatchweekRow | null
  mwNumber: number
  matchweeks: MatchweekRow[]
  competition: string
  seasonId: string | null
  now: number
  /** Members who hide their name on public pages (218). */
  hidden: Set<string>
}

function rankedRows(lb: LeagueLeaderboard | null, hidden: Set<string>, points: (r: LeagueLeaderboardRow) => number, extra?: (r: LeagueLeaderboardRow) => Partial<LandingRow>) {
  const rows = [...(lb?.rows ?? [])].sort((a, b) => (a.current_rank ?? 1e9) - (b.current_rank ?? 1e9) || points(b) - points(a))
  return rows.map((r) => ({
    name: nameOf(r, hidden),
    points: points(r).toLocaleString('en-US'),
    move: r.previous_rank != null && r.current_rank != null ? r.previous_rank - r.current_rank : 0,
    ...(extra?.(r) ?? {}),
  }))
}

async function leagueSection(admin: SupabaseClient, pool: Pool, kind: Exclude<LandingKind, 'world_cup'>, ctx: Ctx): Promise<LandingSection> {
  const lb = ctx.leaderboard
  const total = lb?.rows.length ?? 0

  if (kind === 'pickem') {
    const all = rankedRows(lb, ctx.hidden, (r) => r.total_points, (r) => ({
      form: (r.pickem?.last_five ?? []).map((f) => (f === 'exact' || f === 'winner_gd' || f === 'winner' ? 'right' : 'miss')),
    }))
    const rows = all.slice(0, 10)
    return {
      kind: 'pickem',
      calls: await callsOfTheWeek(admin, lb, ctx),
      board: { title: 'Standings', lead: rows.length ? 'Updated after every match' : null, rows, foot: boardFoot(rows.length, total), final: false },
    }
  }

  if (kind === 'showdown') {
    const { data } = await admin
      .from('league_duels')
      .select('duel_id, matchweek_number, entry_a, entry_b, accuracy_a, accuracy_b, points_a, points_b, settled_at, drawn_at')
      .eq('pool_id', pool.pool_id)
      .not('drawn_at', 'is', null)
      .order('matchweek_number', { ascending: true })
    const duels = (data ?? []) as (DuelRow & { drawn_at: string })[]
    const records = buildDuelRecords(duels)
    const nameByEntry = new Map((lb?.rows ?? []).map((r) => [r.entry_id, nameOf(r, ctx.hidden)]))
    const rec = (e: string) => {
      const r = records.get(e)
      return r ? `${r.won}-${r.tied}-${r.lost}` : '0-0-0'
    }
    // The fight card: the latest matchweek whose draw is open and not yet settled.
    const open = duels.filter((d) => !d.settled_at && d.entry_b)
    const fightMw = open.length ? Math.max(...open.map((d) => d.matchweek_number)) : null
    const fight = fightMw == null ? [] : open.filter((d) => d.matchweek_number === fightMw)
    // Last week's results: the latest settled matchweek.
    const settled = duels.filter((d) => d.settled_at && d.entry_b)
    const lastMw = settled.length ? Math.max(...settled.map((d) => d.matchweek_number)) : null
    const last = lastMw == null ? [] : settled.filter((d) => d.matchweek_number === lastMw)
    const ladder = rankedRows(lb, ctx.hidden, (r) => r.total_points + r.duel_points, (r) => ({ record: rec(r.entry_id) })).slice(0, 12)
    return {
      kind: 'showdown',
      fightCard: fight.length
        ? {
            caption: `Matchweek ${fightMw} · Fight card`,
            title: `${fight.length === 1 ? 'One duel' : `${fight.length} duels`} this week`,
            duels: fight.map((d) => ({
              a: { name: nameByEntry.get(d.entry_a) ?? 'Player', record: rec(d.entry_a) },
              b: { name: nameByEntry.get(d.entry_b!) ?? 'Player', record: rec(d.entry_b!) },
            })),
          }
        : null,
      results: last.length
        ? {
            lead: `Matchweek ${lastMw} · winner first, with their picks points for the week`,
            rows: last.map((d) => {
              const aWon = (d.points_a ?? 0) >= (d.points_b ?? 0)
              const [w, l, wp, lp] = aWon ? [d.entry_a, d.entry_b!, d.accuracy_a, d.accuracy_b] : [d.entry_b!, d.entry_a, d.accuracy_b, d.accuracy_a]
              return {
                winner: nameByEntry.get(w) ?? 'Player',
                loser: nameByEntry.get(l) ?? 'Player',
                winnerPoints: wp ?? 0,
                loserPoints: lp ?? 0,
                tie: (d.points_a ?? 0) === (d.points_b ?? 0),
              }
            }),
          }
        : null,
      ladder: { title: 'The ladder', lead: 'Picks points plus duel points', rows: ladder, foot: boardFoot(ladder.length, total), final: false },
    }
  }

  if (kind === 'last_man_standing') {
    const meta = lb?.lms ?? null
    const rows = lb?.rows ?? []
    const inRound = rows.filter((r) => r.lms?.in_round)
    const standing = inRound.filter((r) => r.lms!.eliminated_matchweek == null)
    const out = inRound.filter((r) => r.lms!.eliminated_matchweek != null).sort((a, b) => b.lms!.eliminated_matchweek! - a.lms!.eliminated_matchweek!)
    const byName = (a: LeagueLeaderboardRow, b: LeagueLeaderboardRow) => nameOf(a, ctx.hidden).localeCompare(nameOf(b, ctx.hidden))
    const won = new Map<number, string[]>()
    for (const r of rows) {
      const n = r.lms?.rounds_won ?? 0
      if (n > 0) won.set(n, [...(won.get(n) ?? []), nameOf(r, ctx.hidden)].sort((a, b) => a.localeCompare(b)))
    }
    const finished = meta ? (meta.last_matchweek == null ? meta.round_number - 1 : meta.round_number) : 0
    return {
      kind: 'last_man_standing',
      round: meta
        ? {
            title: `Round ${meta.round_number} · still standing`,
            standing: [...standing].sort(byName).map((r) => ({
              name: nameOf(r, ctx.hidden),
              // A pick is shown only once it's been revealed (sealed stays sealed: viewer = nobody).
              detail: r.lms?.pick && !r.lms.pick_sealed ? r.lms.pick.club_name : 'Still standing',
              settled: true,
            })),
            out: out.map((r) => ({ name: nameOf(r, ctx.hidden), detail: `Matchweek ${r.lms!.eliminated_matchweek}` })),
            chips: [`${standing.length} still standing`, `${out.length} out`],
          }
        : null,
      honours: won.size
        ? {
            lead: `${plural(finished, 'round')} finished so far`,
            groups: [...won.entries()].sort((a, b) => b[0] - a[0]).map(([n, names]) => ({ label: `${plural(n, 'round')} won`, names })),
          }
        : null,
    }
  }

  // Table
  const all = rankedRows(lb, ctx.hidden, (r) => r.total_points)
  const rows = all.slice(0, 10)
  let real: Extract<LandingSection, { kind: 'table' }>['real'] = null
  if (ctx.seasonId) {
    const s = await readLeagueStandings(admin, ctx.seasonId)
    if (s.rows.length) {
      real = {
        title: `The ${ctx.competition} table today`,
        rows: [...s.rows].sort((a, b) => a.rank - b.rank).map((r) => ({ rank: r.rank, club: r.club_name, played: r.played, gd: r.goals_diff, points: r.points })),
      }
    }
  }
  return {
    kind: 'table',
    real,
    board: {
      title: 'Standings',
      lead: `How close everyone’s table is to the real one, after Matchweek ${ctx.mwNumber}`,
      rows,
      foot: lb?.is_final ? 'Final' : 'Provisional: scored against today’s table',
      final: !!lb?.is_final,
    },
  }
}

/**
 * Pick'em's "call of the week": the completed matches of the current matchweek (or, before any of
 * it is played, the last one) that the fewest members got right. Only completed matches, so every
 * pick shown is long past its lock.
 */
async function callsOfTheWeek(admin: SupabaseClient, lb: LeagueLeaderboard | null, ctx: Ctx) {
  const rows = lb?.rows ?? []
  if (rows.length < 2) return null
  const done = (mw: number) => ctx.fixtures.filter((f) => f.round_number === mw && f.is_completed && resultOf(f))
  let mw = ctx.mwNumber
  let fixtures = done(mw)
  if (!fixtures.length && mw > 1) fixtures = done((mw = mw - 1))
  if (!fixtures.length) return null

  const { predictions, outcomes } = await readAllLeaguePredictions(admin, rows.map((r) => r.entry_id), fixtures.map((f) => f.match_id))
  const call = new Map<string, Map<string, 'home' | 'draw' | 'away'>>()
  const put = (fixture: string, entry: string, o: 'home' | 'draw' | 'away') => {
    if (!call.has(fixture)) call.set(fixture, new Map())
    call.get(fixture)!.set(entry, o)
  }
  for (const o of outcomes) put(o.match_id, o.entry_id, o.outcome)
  for (const p of predictions) {
    put(p.match_id, p.entry_id, p.predicted_home_score > p.predicted_away_score ? 'home' : p.predicted_home_score < p.predicted_away_score ? 'away' : 'draw')
  }
  const nameByEntry = new Map(rows.map((r) => [r.entry_id, nameOf(r, ctx.hidden)]))
  const rightByEntry = new Map<string, number>()
  const scored = fixtures
    .map((f) => {
      const picks = call.get(f.match_id) ?? new Map()
      const result = resultOf(f)!
      const right = [...picks.entries()].filter(([, o]) => o === result).map(([e]) => e)
      for (const e of right) rightByEntry.set(e, (rightByEntry.get(e) ?? 0) + 1)
      return { f, right, pickers: picks.size, result }
    })
    .filter((s) => s.pickers >= 2)
    .sort((a, b) => a.right.length / a.pickers - b.right.length / b.pickers)
  if (!scored.length) return null

  const who = (s: (typeof scored)[number]) => {
    const names = s.right.map((e) => nameByEntry.get(e) ?? 'Player').sort((a, b) => a.localeCompare(b))
    if (!names.length) return 'Nobody saw it coming.'
    const word = s.result === 'draw' ? 'the draw' : s.result === 'home' ? 'the home win' : 'the away win'
    if (names.length === 1) return `Only ${names[0]} called ${word}.`
    return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
  }
  const got = (s: (typeof scored)[number]) => `${s.right.length} of ${s.pickers} got it`
  const [top, ...rest] = scored
  const leader = [...rightByEntry.entries()].sort((a, b) => b[1] - a[1])[0]
  return {
    lead: `The results almost nobody saw coming, from Matchweek ${mw}`,
    top: { match: matchLine(top.f), got: got(top), who: who(top) },
    more: rest.slice(0, 2).map((s) => ({ match: matchLine(s.f), got: got(s), who: who(s) })),
    leader: leader ? `Matchweek ${mw} so far: ${nameByEntry.get(leader[0])} leads with ${leader[1]} of ${fixtures.length} right.` : null,
  }
}

// ── The TV board ───────────────────────────────────────────────────────────────────────────

/**
 * The TV board's rows for any pool, or null for Last Man Standing (no ranking to put on a screen:
 * its TV address goes to the landing page instead). Same rules as the page: names as played, no
 * sealed data.
 */
export async function readTvBoard(admin: SupabaseClient, pool: Pool): Promise<TvBoard | null> {
  const kind = kindOf(pool)
  if (kind === 'last_man_standing') return null
  if (kind === 'world_cup') {
    const { players, isMock } = await getLeaderboardForPool(pool.pool_id)
    const hidden = await hiddenNames(admin, players.map((p) => p.userId ?? ''))
    return {
      players: players.map((p) => ({
        rank: p.rank,
        name: publicName(p.name, !!p.userId && hidden.has(p.userId)),
        points: p.points,
        move: p.move,
        stats: [p.exact, p.correct, p.bonus],
      })),
      columns: ['Exact', 'Correct', 'Bonus'],
      mode: MODE_LABEL.world_cup,
      isMock,
    }
  }
  if (!pool.league_season_id) return { players: [], columns: [], mode: MODE_LABEL[kind], isMock: false }
  const { leaderboard } = await readLeagueLeaderboard(admin, pool.pool_id, {
    league_season_id: pool.league_season_id,
    league_mode: pool.league_mode,
    league_depth: pool.league_depth,
  })
  const rows = leaderboard?.rows ?? []
  const hidden = await hiddenNames(admin, rows.map((r) => r.user_id))
  const scores = pool.league_depth !== 'results'
  let records: Map<string, { won: number; tied: number; lost: number; duelPoints: number }> = new Map()
  if (kind === 'showdown') {
    const { data } = await admin
      .from('league_duels')
      .select('duel_id, matchweek_number, entry_a, entry_b, accuracy_a, accuracy_b, points_a, points_b, settled_at')
      .eq('pool_id', pool.pool_id)
      .not('drawn_at', 'is', null)
    records = buildDuelRecords((data ?? []) as DuelRow[])
  }
  const points = (r: LeagueLeaderboardRow) => (kind === 'showdown' ? r.total_points + r.duel_points : r.total_points)
  const sorted = [...rows].sort((a, b) => (a.current_rank ?? 1e9) - (b.current_rank ?? 1e9) || points(b) - points(a))
  return {
    players: sorted.map((r, i) => {
      const rec = records.get(r.entry_id)
      const stats: (string | number)[] =
        kind === 'pickem'
          ? scores
            ? [r.pickem?.exact_count ?? 0, r.pickem?.correct_count ?? 0]
            : [r.pickem?.correct_count ?? 0]
          : kind === 'showdown'
            ? [rec ? `${rec.won}-${rec.tied}-${rec.lost}` : '0-0-0', (r.duel_points ?? 0).toLocaleString('en-US')]
            : []
      return {
        rank: r.current_rank ?? i + 1,
        name: nameOf(r, hidden),
        points: points(r),
        move: r.previous_rank != null && r.current_rank != null ? r.previous_rank - r.current_rank : 0,
        stats,
      }
    }),
    columns: kind === 'pickem' ? (scores ? ['Exact', 'Correct'] : ['Correct']) : kind === 'showdown' ? ['W-T-L', 'Duel pts'] : [],
    mode: MODE_LABEL[kind],
    isMock: false,
  }
}

/** The pool's design colours for the TV board (same resolution as the page). */
export function tvColours(pool: Pool): { main: string; accent: string } {
  const c = colours(pool, one(pool.tournaments)?.external_league_id ?? null)
  return { main: c.main, accent: c.accent }
}

// ── The share preview (step 8) ─────────────────────────────────────────────────────────────

/** The picture's look: the design's colours (with the league fallbacks), its logo or emoji, its league. */
export type ShareLook = { main: string; accent: string; logoUrl: string | null; emoji: string | null; league: number | null; title: string }

/**
 * The share preview for a live landing page, from the pool row alone — no leaderboard, no member
 * names (the preview travels further than the page). The caller checks the page is live first.
 */
export function readLandingShare(pool: Pool, now = Date.now()): { share: LandingShare; look: ShareLook } {
  const tournament = one(pool.tournaments)
  const league = tournament?.external_league_id ?? null
  const c = colours(pool, league)
  const kind = kindOf(pool)
  const title = c.name || pool.pool_name
  const share = shareCopy({
    title,
    kind,
    competition: one(pool.league_seasons)?.competition_name ?? tournament?.name ?? 'the league',
    seasonName: tournament?.name ?? 'SportPool',
    depth: pool.league_depth === 'results' ? 'results' : 'scores',
    tableLocked: kind === 'table' && !!pool.league_table_lock_at && new Date(pool.league_table_lock_at).getTime() <= now,
    members: pool.pool_members?.[0]?.count ?? 0,
    entry: entryLabel(pool.entry_fee, pool.entry_fee_currency),
  })
  return { share, look: { main: c.main, accent: c.accent, logoUrl: pool.brand_logo_url, emoji: pool.brand_emoji, league, title } }
}
