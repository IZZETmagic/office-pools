import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { matchweekKey, roundLabel, sortRoundKeys } from '@/lib/competitionRounds'
import { inPlayMatchweekId, openMatchweekId, readAllLeaguePredictions, type MatchweekRow } from '@/lib/league/read'
import { readSeasonClubs, readTableBreakdown } from '@/lib/league/table'
import { readPoolCards, type CardMembership } from '@/lib/pools/cardRead'
import { readWorldCupFixtures } from '@/lib/fixtures/worldCupFixtures'
import { readEntryMatchPicks } from '@/lib/predictions/entryPicks'
import { readRoundStates } from '@/lib/rounds/roundStates'
import { computeReveal, type PredictionMode, type RevealResult, type RevealRoundState } from '@/lib/predictions/revealGate'
import { getScoringSource, readBonusScores, readMatchScores } from '@/lib/scoring/readSource'
import type { createAdminClient } from '@/lib/supabase/server'
import { bracketRows, lmsRows, weekRows } from '../picks'
import { NotFound } from '../route'
import type { EntryData, PickRow } from '../types'
import { CARD_ENTRY_COLUMNS, CARD_POOL_COLUMNS, entryLabel, readUser } from './person'
import { one, toPerson, toPool, type PoolRow } from './shared'
import { isLeaguePool, isLms, picksNow, placeOf, pointsOf, readLmsPlaces, readScores } from './standing'

type Admin = ReturnType<typeof createAdminClient>
type Pool = PoolRow & CardMembership['pools']
type Entry = {
  entry_id: string; member_id: string; entry_name: string | null; entry_number: number | null; retired_at: string | null
  has_submitted_predictions: boolean | null; current_rank: number | null; scored_total_points: number | null
}
type Picks = Pick<EntryData, 'weeks' | 'week' | 'shown' | 'rowsAre' | 'rows' | 'bonuses'>

const shows = (r: RevealResult, key: string) => r.revealed && (r.scope === 'all' || r.roundKeys.includes(key))
const goals = (home: number | null, away: number | null) => (home == null || away == null ? null : { home, away })

export async function readEntry(admin: SupabaseClient, entryId: string, asked: string | null): Promise<EntryData> {
  const { data, error } = await admin
    .from('pool_entries')
    .select(`${CARD_ENTRY_COLUMNS}, member_id, pool_members!inner(user_id, role, joined_at, pools!inner(${CARD_POOL_COLUMNS}))`)
    .eq('entry_id', entryId)
    .maybeSingle()
  if (error) throw new Error(`entry: ${error.message}`)
  if (!data) throw new NotFound()
  const entry = data as unknown as Entry & { pool_members: unknown }
  const member = one(entry.pool_members as { user_id: string; role: string; joined_at: string; pools: Pool | Pool[] })!
  const pool = one(member.pools)!

  const [user, siblings, cards, scores, lms, adjustments, picks] = await Promise.all([
    readUser(admin, member.user_id),
    admin.from('pool_entries').select('entry_id, entry_name, entry_number').eq('member_id', entry.member_id).is('retired_at', null).order('entry_number'),
    readPoolCards(admin, admin as Admin, [{ role: member.role, joined_at: member.joined_at, pools: pool, pool_entries: [entry] }], 'staff entry'),
    readScores(admin, [{ entryId, pool }]),
    readLmsPlaces(admin, pool),
    admin.from('point_adjustments').select('created_at, amount, reason, created_by').eq('entry_id', entryId).order('created_at', { ascending: false }).limit(50),
    isLms(pool) ? readLms(admin, pool, entryId)
      : pool.league_mode === 'table' ? readTable(admin, pool, entryId)
      : isLeaguePool(pool) ? readWeek(admin, pool, entryId, asked)
      : readCup(admin, pool, entryId, asked),
  ])
  if (siblings.error) throw new Error(`entries: ${siblings.error.message}`)
  if (adjustments.error) throw new Error(`adjustments: ${adjustments.error.message}`)

  const changes = adjustments.data as Array<{ created_at: string; amount: number; reason: string | null; created_by: string | null }>
  const makers = [...new Set(changes.map((a) => a.created_by).filter((x): x is string => !!x))]
  const names = new Map<string, string>()
  if (makers.length) {
    // A pool's admin, or a member of staff
    const [players, staff] = await Promise.all([
      admin.from('users').select('user_id, full_name, username').in('user_id', makers),
      admin.from('staff').select('account_id, name').in('account_id', makers),
    ])
    if (players.error || staff.error) throw new Error(`adjusted by: ${(players.error ?? staff.error)!.message}`)
    for (const w of players.data) names.set(w.user_id, w.full_name?.trim() || w.username)
    for (const w of staff.data) names.set(w.account_id, w.name)
  }

  const score = scores.get(entryId)
  const several = (siblings.data as Entry[]).length > 1
  return {
    person: toPerson(user),
    pool: toPool(pool),
    runs: member.role === 'admin',
    entryId,
    entryName: several || entry.retired_at ? entryLabel(entry) : null,
    others: several ? (siblings.data as Entry[]).filter((e) => e.entry_id !== entryId).map((e) => ({ entryId: e.entry_id, entryName: entryLabel(e) })) : [],
    retired: !!entry.retired_at,
    place: placeOf(pool, score, cards[0]?.totalEntries ?? 0, lms.places, entryId),
    points: {
      total: pointsOf(pool, score) ?? 0,
      matches: score?.match_points ?? 0,
      bonus: score?.bonus_points ?? 0,
      adjusted: score?.point_adjustment ?? 0,
      duels: pool.league_mode === 'showdown' ? score?.duel_points ?? 0 : null,
    },
    picks: entry.retired_at || !cards[0] ? null : picksNow(pool, cards[0]),
    adjustments: changes.map((a) => ({ at: a.created_at, amount: a.amount, reason: a.reason ?? '', by: a.created_by ? names.get(a.created_by) ?? null : null })),
    ...picks,
  }
}

async function readWeeks(admin: SupabaseClient, seasonId: string): Promise<MatchweekRow[]> {
  const { data, error } = await admin
    .from('league_matchweeks')
    .select('matchweek_id, matchweek_number, fixture_count, completed_fixture_count, lock_at, first_kickoff_at, ranks_snapshot_at')
    .eq('season_id', seasonId)
    .order('matchweek_number')
  if (error) throw new Error(`matchweeks: ${error.message}`)
  return data as MatchweekRow[]
}

/** The same question the player pages ask before showing anybody's picks (`readMatchweekPicks`). */
function weekReveal(pool: Pool, weeks: MatchweekRow[], now: Date): RevealResult {
  const states: RevealRoundState[] = weeks.map((w) => ({ round_key: matchweekKey(w.matchweek_number), state: null, deadline: w.lock_at }))
  return computeReveal({ prediction_mode: 'league_pickem', prediction_deadline: pool.prediction_deadline }, states, now)
}

/** Pick'em and Showdown: one matchweek at a time. */
async function readWeek(admin: SupabaseClient, pool: Pool, entryId: string, asked: string | null): Promise<Picks> {
  const seasonId = pool.league_season_id!
  const now = new Date()
  const all = await readWeeks(admin, seasonId)
  const from = pool.league_start_matchweek ?? 1
  const open = all.find((w) => w.matchweek_id === openMatchweekId(all, now.getTime(), pool.league_start_matchweek))
  const playing = all.find((w) => w.matchweek_id === inPlayMatchweekId(all, now.getTime()))
  const reveal = weekReveal(pool, all, now)
  const locked = (w: MatchweekRow) => shows(reveal, matchweekKey(w.matchweek_number))
  const offered = all.filter((w) => w.matchweek_number >= from && (locked(w) || w === open)).sort((a, b) => b.matchweek_number - a.matchweek_number)
  const nothing: Picks = { weeks: [], week: null, shown: false, rowsAre: 'matches', rows: [], bonuses: [] }
  const week = offered.find((w) => matchweekKey(w.matchweek_number) === asked)
    ?? offered.find((w) => w === playing) ?? offered.find(locked) ?? offered[0]
  if (!week) return nothing

  const [fixtures, clubs] = await Promise.all([
    admin.from('league_fixtures').select('fixture_id, home_club_id, away_club_id, home_goals, away_goals, status, kickoff_at, fixture_number')
      .eq('matchweek_id', week.matchweek_id).order('kickoff_at').order('fixture_number'),
    readSeasonClubs(admin, seasonId),
  ])
  if (fixtures.error) throw new Error(`fixtures: ${fixtures.error.message}`)
  if (clubs.error) throw new Error(`clubs: ${clubs.error}`)
  const club = new Map(clubs.clubs.map((c) => [c.club_id, c.abbreviation?.trim() || c.short_name || c.club_name]))
  type Fixture = { fixture_id: string; home_club_id: string; away_club_id: string; home_goals: number | null; away_goals: number | null; status: string }
  const list = fixtures.data as Fixture[]
  const ids = list.map((f) => f.fixture_id)

  const [picks, points] = await Promise.all([
    readAllLeaguePredictions(admin, [entryId], ids),
    ids.length ? admin.from('league_match_scores').select('fixture_id, score_type, total_points').eq('entry_id', entryId).in('fixture_id', ids) : Promise.resolve({ data: [], error: null }),
  ])
  if (picks.error) throw new Error(picks.error)
  if (points.error) throw new Error(`match scores: ${points.error.message}`)

  return {
    weeks: offered.map((w) => ({ key: matchweekKey(w.matchweek_number), label: `Matchweek ${w.matchweek_number}` })),
    week: matchweekKey(week.matchweek_number),
    shown: locked(week),
    rowsAre: 'matches',
    rows: weekRows({
      shown: locked(week),
      fixtures: list.map((f) => ({ id: f.fixture_id, home: club.get(f.home_club_id) ?? '?', away: club.get(f.away_club_id) ?? '?', homeGoals: f.home_goals, awayGoals: f.away_goals, status: f.status })),
      scores: new Map(picks.predictions.map((p) => [p.match_id, { home: p.predicted_home_score, away: p.predicted_away_score }])),
      outcomes: new Map(picks.outcomes.map((p) => [p.match_id, p.outcome])),
      points: new Map((points.data as Array<{ fixture_id: string; score_type: string; total_points: number }>).map((s) => [s.fixture_id, { type: s.score_type, points: s.total_points }])),
    }),
    bonuses: [],
  }
}

async function readLms(admin: SupabaseClient, pool: Pool, entryId: string): Promise<Picks> {
  const now = new Date()
  const [weeks, rounds] = await Promise.all([
    readWeeks(admin, pool.league_season_id!),
    admin.from('league_lms_rounds').select('round_id, round_number, last_matchweek').eq('pool_id', pool.pool_id),
  ])
  if (rounds.error) throw new Error(`rounds: ${rounds.error.message}`)
  const list = rounds.data as Array<{ round_id: string; round_number: number; last_matchweek: number | null }>
  const base: Picks = { weeks: [], week: null, shown: true, rowsAre: 'rounds', rows: [], bonuses: [] }
  if (list.length === 0) return base
  const [picks, survivor] = await Promise.all([
    admin.from('league_lms_picks').select('round_id, matchweek_number, result, league_clubs(name)').eq('entry_id', entryId).in('round_id', list.map((r) => r.round_id)),
    admin.from('league_lms_survivors').select('round_id, eliminated_matchweek').eq('entry_id', entryId).in('round_id', list.map((r) => r.round_id)),
  ])
  if (picks.error) throw new Error(`picks: ${picks.error.message}`)
  if (survivor.error) throw new Error(`survivors: ${survivor.error.message}`)
  const current = list.find((r) => r.last_matchweek === null)
  const alive = !!current && (survivor.data as Array<{ round_id: string; eliminated_matchweek: number | null }>)
    .some((s) => s.round_id === current.round_id && s.eliminated_matchweek === null)
  const reveal = weekReveal(pool, weeks, now)
  const open = weeks.find((w) => w.matchweek_id === openMatchweekId(weeks, now.getTime(), pool.league_start_matchweek))
  const number = new Map(list.map((r) => [r.round_id, r.round_number]))
  return {
    ...base,
    rows: lmsRows({
      picks: (picks.data as unknown as Array<{ round_id: string; matchweek_number: number; result: string | null; league_clubs: { name: string } | { name: string }[] | null }>)
        .map((p) => ({ matchweek: p.matchweek_number, round: number.get(p.round_id) ?? 0, club: one(p.league_clubs)?.name ?? 'Unknown club', result: p.result })),
      shownWeek: (mw) => shows(reveal, matchweekKey(mw)),
      openWeek: open?.matchweek_number ?? null,
      alive,
    }),
  }
}

async function readTable(admin: SupabaseClient, pool: Pool, entryId: string): Promise<Picks> {
  // No deadline set means it hasn't passed
  const shown = !!pool.league_table_lock_at && Date.parse(pool.league_table_lock_at) <= Date.now()
  const base: Picks = { weeks: [], week: null, shown, rowsAre: 'table', rows: [], bonuses: [] }
  if (!shown) return base
  const { rows, error } = await readTableBreakdown(admin, entryId)
  if (error) throw new Error(`table: ${error}`)
  return {
    ...base,
    rows: [...rows].sort((a, b) => a.predicted_position - b.predicted_position).map((r): PickRow => ({
      key: r.club_id,
      match: r.club_name,
      pick: String(r.predicted_position),
      score: r.actual_position == null ? '' : String(r.actual_position),
      result: r.delta == null ? null : r.delta === 0 ? { label: 'Spot on', tone: 'exact' } : { label: `${Math.abs(r.delta)} off`, tone: 'none' },
      points: r.points,
    })),
  }
}

/** World Cup pools: a stage at a time, or the bracket. */
async function readCup(admin: SupabaseClient, pool: Pool, entryId: string, asked: string | null): Promise<Picks> {
  const mode = pool.prediction_mode as PredictionMode
  const [states, games, teams, source] = await Promise.all([
    readRoundStates(admin, pool.pool_id),
    readWorldCupFixtures(admin, [pool.tournament_id], 'staff entry'),
    admin.from('teams').select('team_id, country_name, country_code').eq('tournament_id', pool.tournament_id),
    getScoringSource(admin as Admin, pool.pool_id, pool.prediction_mode),
  ])
  if (teams.error) throw new Error(`teams: ${teams.error.message}`)
  // That reader logs an error and carries on. A competition always has matches, so none means it failed.
  if (games.length === 0) throw new Error('matches: none read')
  const team = new Map((teams.data as Array<{ team_id: string; country_name: string; country_code: string | null }>).map((t) => [t.team_id, t]))
  const reveal = computeReveal({ prediction_mode: mode, prediction_deadline: pool.prediction_deadline }, states, new Date())
  const bonuses = reveal.revealed ? sumBonuses(await readBonusScores(admin as Admin, [entryId], source)) : []

  if (mode === 'bracket_picker') {
    const shown = shows(reveal, '')
    if (!shown) return { weeks: [], week: null, shown, rowsAre: 'knockout', rows: [], bonuses: [] }
    const { data, error } = await admin.from('bracket_picker_knockout_picks').select('match_id, match_number, winner_team_id').eq('entry_id', entryId)
    if (error) throw new Error(`bracket: ${error.message}`)
    const winner = new Map(games.filter((g) => g.is_completed).map((g) => [g.match_id, g.winner_team_id]))
    const name = (id: string | null | undefined) => (id ? team.get(id)?.country_name ?? null : null)
    return {
      weeks: [], week: null, shown, rowsAre: 'knockout', bonuses,
      rows: bracketRows({
        shown,
        picks: (data as Array<{ match_id: string; match_number: number; winner_team_id: string | null }>)
          .map((p) => ({ matchId: p.match_id, number: p.match_number, picked: name(p.winner_team_id) ?? 'No pick', winner: name(winner.get(p.match_id)) })),
      }),
    }
  }

  const stages = sortRoundKeys([...new Set(games.map((g) => g.stage))])
  const stage = asked && stages.includes(asked) ? asked : [...stages].reverse().find((s) => shows(reveal, s)) ?? stages[0] ?? null
  const inStage = games.filter((g) => g.stage === stage)
  const ids = inStage.map((g) => g.match_id)
  const shown = !!stage && shows(reveal, stage)
  const [picks, scores] = await Promise.all([
    readEntryMatchPicks(admin, entryId, ids),
    shown ? readMatchScores(admin as Admin, [entryId], source, { matchIds: ids }) : Promise.resolve([]),
  ])
  const code = (id: string | null, placeholder: string | null) => (id ? team.get(id)?.country_code?.trim() || team.get(id)?.country_name : null) ?? placeholder ?? '?'
  return {
    weeks: stages.map((s) => ({ key: s, label: roundLabel(s) })),
    week: stage,
    shown,
    rowsAre: 'matches',
    bonuses,
    rows: weekRows({
      shown,
      fixtures: inStage.map((g) => ({ id: g.match_id, home: code(g.home_team_id, g.home_team_placeholder), away: code(g.away_team_id, g.away_team_placeholder), homeGoals: g.home_score_ft, awayGoals: g.away_score_ft, status: g.status })),
      scores: new Map(picks
        .flatMap((p) => { const g = goals(p.predicted_home_score, p.predicted_away_score); return g ? [[p.match_id, g] as const] : [] })),
      outcomes: new Map(),
      points: new Map(scores.map((s) => [s.match_id, { type: s.score_type, points: s.total_points }])),
    }),
  }
}

const BONUS: Record<string, string> = {
  group_standings: 'Group tables', qualification: 'Teams through', bracket: 'Knockout winners', tournament: 'Podium',
  bp_group: 'Group tables', bp_third_place: 'Third places', bp_knockout: 'Knockout winners', bp_bonus: 'Champion and penalties',
}

function sumBonuses(rows: Array<{ bonus_category: string; points_earned: number }>): EntryData['bonuses'] {
  const by = new Map<string, { count: number; points: number }>()
  for (const r of rows) {
    const label = BONUS[r.bonus_category] ?? 'Other'
    const was = by.get(label) ?? { count: 0, points: 0 }
    by.set(label, { count: was.count + 1, points: was.points + r.points_earned })
  }
  return [...by].map(([label, v]) => ({ label, ...v })).sort((a, b) => b.points - a.points)
}

