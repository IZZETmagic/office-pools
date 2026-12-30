import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { mergeLog, PAGE } from '../history'
import type { HomeData, LogPage, LogRow } from '../types'
import { one, readPeople, readPools, readStaffNames } from './shared'

export const LOG_FILTERS = ['all', 'staff', 'admins', 'people', 'pools'] as const
export type LogFilter = (typeof LOG_FILTERS)[number]

type Name = { user_id: string; full_name: string | null; username: string | null }
const nameOf = (u: Name | null) => (u ? u.full_name?.trim() || u.username || 'No name' : null)
type Link<T> = T | T[] | null

type StaffLogRow = {
  id: number; at: string; kind: string; summary: string; why: string | null; entry_id: string | null
  staff: Link<{ name: string }>; person: Link<Name>; pool: Link<{ pool_id: string; pool_name: string }>
}
type OldLogRow = {
  id: string; performed_at: string; action: string; summary: string | null
  /** Written by one of the two player accounts that ran the old admin (233). Never true for anything new. */
  by_staff: boolean
  performer: Link<Name>; person: Link<Name>; pool: Link<{ pool_id: string; pool_name: string }>
}

export type LogScope = { filter?: LogFilter; userId?: string; poolId?: string; before?: string | null; limit?: number }

/** The portal's own log. */
async function staffLog(admin: SupabaseClient, s: LogScope): Promise<LogRow[]> {
  if (s.filter === 'admins') return []
  let q = admin
    .from('staff_log')
    .select('id, at, kind, summary, why, entry_id, staff(name), person:users(user_id, full_name, username), pool:pools(pool_id, pool_name)')
  if (s.userId) q = q.eq('user_id', s.userId)
  if (s.poolId) q = q.eq('pool_id', s.poolId)
  if (s.filter === 'people') q = q.not('user_id', 'is', null)
  if (s.filter === 'pools') q = q.not('pool_id', 'is', null)
  if (s.before) q = q.lt('at', s.before)
  const { data, error } = await q.order('at', { ascending: false }).order('id', { ascending: false }).limit((s.limit ?? PAGE) + 1)
  if (error) throw new Error(`staff log: ${error.message}`)
  return (data as unknown as StaffLogRow[]).map((r) => {
    const person = one(r.person)
    const pool = one(r.pool)
    return {
      key: `s${r.id}`, at: r.at, who: 'staff', by: one(r.staff)?.name ?? null, text: r.summary, why: r.why,
      person: person ? { id: person.user_id, name: nameOf(person)! } : null,
      pool: pool ? { id: pool.pool_id, name: pool.pool_name } : null,
      entryId: r.entry_id,
    }
  })
}

/** The old admin's log, which pool admins' own changes still go to. */
async function oldLog(admin: SupabaseClient, s: LogScope): Promise<LogRow[]> {
  let q = admin
    .from('admin_audit_log')
    .select(`id, performed_at, action, summary, by_staff,
      performer:users!admin_audit_log_performed_by_fkey(user_id, full_name, username),
      person:users!admin_audit_log_target_user_id_fkey(user_id, full_name, username), pool:pools(pool_id, pool_name)`)
  if (s.userId) q = q.or(`target_user_id.eq.${s.userId},performed_by.eq.${s.userId}`)
  if (s.poolId) q = q.eq('pool_id', s.poolId)
  if (s.filter === 'staff' || s.filter === 'admins') q = q.eq('by_staff', s.filter === 'staff')
  if (s.filter === 'people') q = q.not('target_user_id', 'is', null)
  if (s.filter === 'pools') q = q.not('pool_id', 'is', null)
  if (s.before) q = q.lt('performed_at', s.before)
  const { data, error } = await q.order('performed_at', { ascending: false }).order('id').limit((s.limit ?? PAGE) + 1)
  if (error) throw new Error(`old log: ${error.message}`)
  return (data as unknown as OldLogRow[]).map((r) => {
    const by = one(r.performer)
    const person = one(r.person)
    const pool = one(r.pool)
    return {
      key: `a${r.id}`, at: r.performed_at, who: r.by_staff ? 'staff' : 'admin', by: nameOf(by),
      text: r.summary || r.action.replace(/_/g, ' '), why: null,
      person: person ? { id: person.user_id, name: nameOf(person)! } : null,
      pool: pool ? { id: pool.pool_id, name: pool.pool_name } : null,
      entryId: null,
    }
  })
}

/** People joining, leaving and being removed. */
async function comings(admin: SupabaseClient, s: { userId?: string; poolId?: string; before?: string | null; limit?: number }): Promise<LogRow[]> {
  const limit = (s.limit ?? PAGE) + 1
  const column = s.userId ? 'user_id' : 'pool_id'
  const id = (s.userId ?? s.poolId)!
  let left = admin.from('pool_membership_events').select('event_id, created_at, event_type, user_id, pool_id, pool_name, actor_user_id').eq(column, id)
  let joined = admin.from('pool_members').select('member_id, joined_at, user_id, pool_id').eq(column, id)
  if (s.before) {
    left = left.lt('created_at', s.before)
    joined = joined.lt('joined_at', s.before)
  }
  const [l, j] = await Promise.all([
    left.order('created_at', { ascending: false }).limit(limit),
    joined.order('joined_at', { ascending: false }).limit(limit),
  ])
  if (l.error) throw new Error(`membership events: ${l.error.message}`)
  if (j.error) throw new Error(`members: ${j.error.message}`)
  type Left = { event_id: string; created_at: string; event_type: 'left' | 'removed'; user_id: string | null; pool_id: string | null; pool_name: string | null; actor_user_id: string | null }
  type Joined = { member_id: string; joined_at: string; user_id: string; pool_id: string }
  const leavers = l.data as Left[]
  const joiners = j.data as Joined[]
  const ids = <T,>(xs: Array<T | null>) => xs.filter((x): x is T => x !== null)
  // These tables keep plain ids, not links, so the names are looked up
  const [people, pools, staff] = await Promise.all([
    readPeople(admin, ids([...leavers.flatMap((e) => [e.user_id, e.actor_user_id]), ...joiners.map((e) => e.user_id)])),
    readPools(admin, ids([...leavers.map((e) => e.pool_id), ...joiners.map((e) => e.pool_id)])),
    readStaffNames(admin, ids(leavers.filter((e) => e.event_type === 'removed').map((e) => e.actor_user_id))),
  ])
  const link = (userId: string | null, poolId: string | null) => {
    const p = userId ? people.get(userId) : undefined
    const o = poolId ? pools.get(poolId) : undefined
    return { person: p ? { id: p.id, name: p.name } : null, pool: o ? { id: o.id, name: o.name } : null }
  }
  return [
    ...leavers.map((e): LogRow => {
      const removed = e.event_type === 'removed'
      const by = removed ? e.actor_user_id : e.user_id
      const staffName = removed && by ? staff.get(by) : undefined
      const at = link(e.user_id, e.pool_id)
      return {
        key: `m${e.event_id}`, at: e.created_at, who: staffName ? 'staff' : removed ? 'admin' : 'member', by: staffName ?? (by ? people.get(by)?.name ?? null : null),
        text: removed ? 'Removed a member' : 'Left the pool', why: at.pool ? null : e.pool_name, ...at, entryId: null,
      }
    }),
    ...joiners.map((e): LogRow => ({
      key: `j${e.member_id}`, at: e.joined_at, who: 'member', by: people.get(e.user_id)?.name ?? null, text: 'Joined the pool', why: null,
      ...link(e.user_id, e.pool_id), entryId: null,
    })),
  ]
}

export async function readActivity(admin: SupabaseClient, filter: LogFilter, before: string | null): Promise<LogPage> {
  const lists = await Promise.all([staffLog(admin, { filter, before }), oldLog(admin, { filter, before })])
  return mergeLog(lists)
}

export async function readHistory(admin: SupabaseClient, scope: { userId: string } | { poolId: string }, before: string | null): Promise<LogPage> {
  const lists = await Promise.all([staffLog(admin, { ...scope, before }), oldLog(admin, { ...scope, before }), comings(admin, { ...scope, before })])
  return mergeLog(lists)
}

/** Home: what this member of staff opened last, and what's happened lately. */
export async function readHome(admin: SupabaseClient, staffId: string): Promise<HomeData> {
  const [opened, mine, old] = await Promise.all([
    admin.from('staff_log').select('user_id, pool_id, entry_id').eq('staff_id', staffId).eq('kind', 'opened')
      .order('at', { ascending: false }).limit(40),
    staffLog(admin, { limit: 12 }),
    oldLog(admin, { limit: 6 }),
  ])
  if (opened.error) throw new Error(`opened: ${opened.error.message}`)
  const seen = new Map<string, { kind: 'person' | 'pool'; id: string }>()
  for (const o of opened.data as Array<{ user_id: string | null; pool_id: string | null; entry_id: string | null }>) {
    const it = o.user_id ? ({ kind: 'person', id: o.user_id } as const) : o.pool_id ? ({ kind: 'pool', id: o.pool_id } as const) : null
    if (it && seen.size < 6) seen.set(it.id, it)
  }
  const list = [...seen.values()]
  const [people, pools] = await Promise.all([
    readPeople(admin, list.filter((x) => x.kind === 'person').map((x) => x.id)),
    readPools(admin, list.filter((x) => x.kind === 'pool').map((x) => x.id)),
  ])
  const recent: HomeData['recent'] = []
  for (const x of list) {
    if (x.kind === 'person') {
      const person = people.get(x.id)
      if (person) recent.push({ person })
    } else {
      const pool = pools.get(x.id)
      if (pool) recent.push({ pool })
    }
  }
  return { recent, lately: mergeLog([mine, old], 6).rows }
}
