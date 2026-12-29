import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { PersonLite, PoolLite } from '../types'

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)

export type UserRow = {
  user_id: string
  auth_user_id: string | null
  username: string | null
  full_name: string | null
  email: string | null
  avatar_colour: string | null
  created_at: string
}
export const USER_COLUMNS = 'user_id, auth_user_id, username, full_name, email, avatar_colour, created_at'

export function toPerson(u: Omit<UserRow, 'auth_user_id' | 'created_at'>, pools: string[] = []): PersonLite {
  return {
    id: u.user_id,
    name: u.full_name?.trim() || u.username || 'No name',
    username: u.username ?? '',
    email: u.email ?? '',
    avatar: { user_id: u.user_id, full_name: u.full_name, username: u.username, avatar_colour: u.avatar_colour },
    pools,
  }
}

export type PoolRow = {
  pool_id: string
  pool_name: string
  pool_code: string
  status: string
  archived_at: string | null
  prediction_mode: string
  league_mode: string | null
  tournaments: { name: string | null } | { name: string | null }[] | null
  league_seasons: { competition_name: string | null } | { competition_name: string | null }[] | null
  pool_members: { count: number }[] | null
}
export const POOL_COLUMNS =
  'pool_id, pool_name, pool_code, status, archived_at, prediction_mode, league_mode, tournaments(name), league_seasons(competition_name), pool_members(count)'

export function toPool(p: PoolRow): PoolLite {
  return {
    id: p.pool_id,
    name: p.pool_name,
    code: p.pool_code,
    competition: one(p.league_seasons)?.competition_name ?? one(p.tournaments)?.name ?? '',
    mode: { predictionMode: p.prediction_mode, leagueMode: p.league_mode },
    members: p.pool_members?.[0]?.count ?? 0,
    state: p.archived_at ? 'archived' : p.status === 'completed' ? 'finished' : p.status === 'upcoming' ? 'upcoming' : 'open',
  }
}

/** People by id, each with the names of the pools they're in. */
export async function readPeople(admin: SupabaseClient, ids: string[]): Promise<Map<string, PersonLite>> {
  const wanted = [...new Set(ids)]
  if (wanted.length === 0) return new Map()
  const [users, joined] = await Promise.all([
    admin.from('users').select(USER_COLUMNS).in('user_id', wanted),
    fetchAllRows<{ user_id: string; pools: { pool_name: string } | { pool_name: string }[] | null }>(
      (from, to) => admin.from('pool_members').select('user_id, pools(pool_name)').in('user_id', wanted)
        .order('joined_at', { ascending: false }).order('member_id').range(from, to),
      'staff: pools people are in',
    ),
  ])
  if (users.error) throw new Error(`people: ${users.error.message}`)
  const pools = new Map<string, string[]>()
  for (const j of joined) {
    const name = one(j.pools)?.pool_name
    if (name) pools.set(j.user_id, [...(pools.get(j.user_id) ?? []), name])
  }
  return new Map((users.data as UserRow[]).map((u) => [u.user_id, toPerson(u, pools.get(u.user_id))]))
}

export async function readPools(admin: SupabaseClient, ids: string[]): Promise<Map<string, PoolLite>> {
  const wanted = [...new Set(ids)]
  if (wanted.length === 0) return new Map()
  const { data, error } = await admin.from('pools').select(POOL_COLUMNS).in('pool_id', wanted)
  if (error) throw new Error(`pools: ${error.message}`)
  return new Map((data as unknown as PoolRow[]).map((p) => [p.pool_id, toPool(p)]))
}

export { one }

/** Which of these ids are staff, and their names. Staff aren't in `users`. */
export async function readStaffNames(admin: SupabaseClient, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await admin.from('staff').select('account_id, name').in('account_id', [...new Set(ids)])
  if (error) throw new Error(`staff names: ${error.message}`)
  return new Map((data as Array<{ account_id: string; name: string }>).map((s) => [s.account_id, s.name]))
}
