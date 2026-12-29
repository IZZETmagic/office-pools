import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { openMatchweekId, readAllLeaguePredictions, type MatchweekRow } from '@/lib/league/read'
import { DESIGN_SELECT } from '@/lib/pools/designAccess'
import { landingState, TAKEDOWN_EMBED, type LandingFields } from '@/lib/pools/landing'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { PAGE } from '../history'
import { NotFound } from '../route'
import type { DesignEditor, MemberPage, MemberRow, PoolData, PoolDesign } from '../types'
import { entryLabel, readNotes, readUser } from './person'
import { countWaiting } from './reports'
import { one, POOL_COLUMNS, toPerson, toPool, type PoolRow } from './shared'
import { isLeaguePool, isLms, placeOf, pointsOf, readLmsPlaces, readScores } from './standing'

type Pool = PoolRow & {
  created_at: string; admin_user_id: string | null; max_participants: number | null; accepting_members: boolean | null; is_private: boolean | null
  league_season_id: string | null; league_depth: string | null; league_start_matchweek: number | null; league_table_lock_at: string | null; tier: string | null
  crews: { name: string } | { name: string }[] | null
  season: { season_label: string } | { season_label: string }[] | null
}

async function readPoolRow(admin: SupabaseClient, id: string): Promise<Pool> {
  const { data, error } = await admin
    .from('pools')
    .select(`${POOL_COLUMNS}, created_at, admin_user_id, max_participants, accepting_members, is_private, league_season_id, league_depth, league_start_matchweek, league_table_lock_at, tier, crews!crew_id(name), season:league_seasons(season_label)`)
    .eq('pool_id', id)
    .maybeSingle()
  if (error) throw new Error(`pool: ${error.message}`)
  if (!data) throw new NotFound()
  return data as unknown as Pool
}

type Member = {
  member_id: string; user_id: string; role: string; joined_at: string
  users: { user_id: string; full_name: string | null; username: string | null; email: string | null; avatar_colour: string | null } | null
  pool_entries: Array<{ entry_id: string; entry_name: string | null; entry_number: number | null; retired_at: string | null }> | null
}

const readMembers = (admin: SupabaseClient, poolId: string) =>
  fetchAllRows<Member>(
    async (from, to) => {
      const { data, error } = await admin.from('pool_members')
        .select('member_id, user_id, role, joined_at, users(user_id, full_name, username, email, avatar_colour), pool_entries(entry_id, entry_name, entry_number, retired_at)')
        .eq('pool_id', poolId).order('joined_at').order('member_id').range(from, to)
      return { data: data as unknown as Member[] | null, error }
    },
    'staff: members',
  )

/** What's open to pick, and how many each entry has made. Counts only, never the picks. */
async function readPicksMade(admin: SupabaseClient, pool: Pool, entryIds: string[]) {
  if (!isLeaguePool(pool) || !pool.league_season_id || pool.archived_at || pool.status === 'completed' || entryIds.length === 0) return null
  const made = new Map<string, number>()
  const count = (id: string) => made.set(id, (made.get(id) ?? 0) + 1)

  if (pool.league_mode === 'table') {
    if (pool.league_table_lock_at && Date.parse(pool.league_table_lock_at) <= Date.now()) return null
    const { count: clubs, error: clubsErr } = await admin.from('league_clubs').select('club_id', { count: 'exact', head: true }).eq('season_id', pool.league_season_id)
    if (clubsErr) throw new Error(`clubs: ${clubsErr.message}`)
    const rows = await fetchAllRows<{ entry_id: string }>(
      (from, to) => admin.from('league_table_predictions').select('entry_id').in('entry_id', entryIds).order('entry_id').order('club_id').range(from, to), 'staff: tables')
    for (const r of rows) count(r.entry_id)
    return { label: 'Table', closes: pool.league_table_lock_at, total: clubs ?? 0, made }
  }

  const { data, error } = await admin.from('league_matchweeks')
    .select('matchweek_id, matchweek_number, fixture_count, completed_fixture_count, lock_at, first_kickoff_at, ranks_snapshot_at')
    .eq('season_id', pool.league_season_id)
  if (error) throw new Error(`matchweeks: ${error.message}`)
  const weeks = data as MatchweekRow[]
  const open = weeks.find((w) => w.matchweek_id === openMatchweekId(weeks, Date.now(), pool.league_start_matchweek))
  if (!open) return null
  const base = { label: `Matchweek ${open.matchweek_number}`, closes: open.lock_at }

  if (isLms(pool)) {
    const { data: picks, error: pErr } = await admin.from('league_lms_picks').select('entry_id').eq('matchweek_number', open.matchweek_number).in('entry_id', entryIds)
    if (pErr) throw new Error(`picks: ${pErr.message}`)
    for (const p of picks as Array<{ entry_id: string }>) count(p.entry_id)
    return { ...base, total: 1, made }
  }
  const { data: fixtures, error: fErr } = await admin.from('league_fixtures').select('fixture_id').eq('matchweek_id', open.matchweek_id)
  if (fErr) throw new Error(`fixtures: ${fErr.message}`)
  const picks = await readAllLeaguePredictions(admin, entryIds, fixtures.map((f) => f.fixture_id as string))
  if (picks.error) throw new Error(picks.error)
  for (const p of [...picks.predictions, ...picks.outcomes]) count(p.entry_id)
  return { ...base, total: fixtures.length, made }
}

async function buildMembers(admin: SupabaseClient, pool: Pool) {
  const members = await readMembers(admin, pool.pool_id)
  const live = members.map((m) => ({ ...m, entries: (m.pool_entries ?? []).filter((e) => !e.retired_at).sort((a, b) => (a.entry_number ?? 1) - (b.entry_number ?? 1)) }))
  const entryIds = live.flatMap((m) => m.entries.map((e) => e.entry_id))
  const [scores, lms, picks] = await Promise.all([
    readScores(admin, entryIds.map((entryId) => ({ entryId, pool }))),
    readLmsPlaces(admin, pool),
    readPicksMade(admin, pool, entryIds),
  ])
  const rows: MemberRow[] = live.flatMap((m) => {
    const person = toPerson(m.users ?? { user_id: m.user_id, full_name: null, username: null, email: null, avatar_colour: null })
    const base = { person, runs: m.role === 'admin', owner: m.user_id === pool.admin_user_id }
    // Somebody with no entry is still a member
    if (m.entries.length === 0) return [{ ...base, key: m.member_id, entryId: null, entryName: null, picks: null, points: null, place: null }]
    return m.entries.map((e): MemberRow => {
      const place = placeOf(pool, scores.get(e.entry_id), entryIds.length, lms.places, e.entry_id)
      const playing = picks && !(place?.kind === 'lms' && place.state !== 'in')
      return {
        ...base,
        key: e.entry_id,
        entryId: e.entry_id,
        entryName: m.entries.length > 1 ? entryLabel(e) : null,
        picks: playing ? { made: picks.made.get(e.entry_id) ?? 0, total: picks.total } : null,
        points: pointsOf(pool, scores.get(e.entry_id)),
        place,
      }
    })
  })
  const order = new Map(lms.order.map((id, i) => [id, i]))
  const at = (r: MemberRow) => (r.entryId === null ? Infinity : r.place?.kind === 'place' ? r.place.rank : order.get(r.entryId) ?? 1e9)
  rows.sort((a, b) => {
    const [x, y] = [at(a), at(b)]
    return x === y ? a.person.name.localeCompare(b.person.name) : x - y
  })
  return { rows, picks, userIds: members.map((m) => m.user_id) }
}

export async function readPoolMembers(admin: SupabaseClient, id: string, page: number): Promise<MemberPage> {
  const { rows, picks } = await buildMembers(admin, await readPoolRow(admin, id))
  return { rows: rows.slice(page * PAGE, (page + 1) * PAGE), total: rows.length, page, week: picks?.label ?? null }
}

export async function readPool(admin: SupabaseClient, id: string): Promise<PoolData> {
  const pool = await readPoolRow(admin, id)
  const [{ rows, picks, userIds }, notes, runBy, settings, reports] = await Promise.all([
    buildMembers(admin, pool),
    readNotes(admin, { pool_id: id }),
    pool.admin_user_id ? readUser(admin, pool.admin_user_id).catch((e) => { if (e instanceof NotFound) return null; throw e }) : null,
    admin.from('pool_settings').select('group_exact_score, group_correct_difference, group_correct_result').eq('pool_id', id).maybeSingle(),
    countWaiting(admin, id),
  ])
  if (settings.error) throw new Error(`settings: ${settings.error.message}`)

  let seenThisWeek = 0
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString()
  for (let i = 0; i < userIds.length; i += 150) {
    const { count, error } = await admin.from('user_presence').select('user_id', { count: 'exact', head: true }).in('user_id', userIds.slice(i, i + 150)).gte('last_seen_at', since)
    if (error) throw new Error(`seen: ${error.message}`)
    seenThisWeek += count ?? 0
  }

  const s = settings.data as { group_exact_score: number; group_correct_difference: number; group_correct_result: number } | null
  const scored = pool.league_mode === null ? pool.prediction_mode !== 'bracket_picker' : pool.league_mode === 'pickem' || pool.league_mode === 'showdown'
  const playing = rows.filter((r) => r.picks)
  return {
    pool: toPool(pool),
    created: pool.created_at,
    runBy: runBy ? toPerson(runBy) : null,
    memberLimit: pool.max_participants || null,
    seenThisWeek,
    picks: picks ? { label: picks.label, done: playing.filter((r) => r.picks!.made >= r.picks!.total).length, of: playing.length, closes: picks.closes } : null,
    joining: pool.accepting_members !== false && !pool.archived_at && pool.status !== 'completed',
    isPrivate: pool.is_private !== false,
    tier: pool.tier,
    crew: one(pool.crews)?.name ?? null,
    season: one(pool.season)?.season_label ?? null,
    startsFrom: pool.league_mode === 'table' ? null : pool.league_start_matchweek,
    scoring: !s || !scored ? null
      : pool.league_depth === 'results' ? { label: 'Right result', value: String(s.group_exact_score) }
      : { label: 'Exact · margin · result', value: `${s.group_exact_score} · ${s.group_correct_difference} · ${s.group_correct_result}` },
    top: { rows: rows.slice(0, 5), total: rows.length, page: 0, week: picks?.label ?? null },
    reports,
    notes,
  }
}

export async function readPoolDesign(admin: SupabaseClient, id: string): Promise<PoolDesign> {
  const [pool, change] = await Promise.all([
    admin.from('pools')
      .select(`status, archived_at, brand_name, brand_emoji, brand_logo_url, brand_color, brand_accent, brand_landing_on, brand_slug, ${TAKEDOWN_EMBED}`)
      .eq('pool_id', id).maybeSingle(),
    admin.from('admin_audit_log').select('performed_at, performer:users!admin_audit_log_performed_by_fkey(full_name, username)')
      .eq('pool_id', id).in('action', ['update_design', 'update_branding']).order('performed_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (pool.error) throw new Error(`design: ${pool.error.message}`)
  if (change.error) throw new Error(`design changes: ${change.error.message}`)
  if (!pool.data) throw new NotFound()
  const p = pool.data as unknown as LandingFields & {
    brand_name: string | null; brand_emoji: string | null; brand_logo_url: string | null; brand_color: string | null; brand_accent: string | null; brand_slug: string | null
  }
  const state = landingState(p)
  const by = one(change.data?.performer as { full_name: string | null; username: string } | { full_name: string | null; username: string }[] | null)
  return {
    name: p.brand_name, emoji: p.brand_emoji, logo: p.brand_logo_url, color: p.brand_color, accent: p.brand_accent,
    page: state === 'removed' ? 'taken_down' : state === 'live' ? 'on' : 'off',
    address: p.brand_slug ? `/play/${p.brand_slug}` : null,
    changed: change.data ? { at: change.data.performed_at, by: by ? by.full_name?.trim() || by.username : null } : null,
  }
}

/** Everybody in a pool by name, for choosing one of them. */
export async function readMemberNames(admin: SupabaseClient, id: string): Promise<Array<{ id: string; name: string; username: string }>> {
  await readPoolRow(admin, id)
  return (await readMembers(admin, id))
    .flatMap((m) => (m.users ? [{ id: m.user_id, name: m.users.full_name?.trim() || m.users.username || 'No name', username: m.users.username ?? '' }] : []))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** What the design editor opens with. */
export async function readDesignEditor(admin: SupabaseClient, id: string): Promise<DesignEditor> {
  const { data, error } = await admin.from('pools')
    .select(`${DESIGN_SELECT}, description, prediction_mode, league_mode, tournaments(external_league_id), pool_members(count)`).eq('pool_id', id).maybeSingle()
  if (error) throw new Error(`design editor: ${error.message}`)
  if (!data) throw new NotFound()
  const p = data as unknown as Record<string, unknown> & { pool_name: string; description: string | null; prediction_mode: string; league_mode: string | null; archived_at: string | null; tournaments: { external_league_id: number | null } | { external_league_id: number | null }[] | null; pool_members: Array<{ count: number }> }
  return {
    design: p, name: p.pool_name, description: p.description, members: p.pool_members[0]?.count ?? 0, archived: !!p.archived_at,
    mode: { predictionMode: p.prediction_mode, leagueMode: p.league_mode }, league: one(p.tournaments)?.external_league_id ?? null,
  }
}
