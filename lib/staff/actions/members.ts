import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { joinPool } from '@/lib/pools/join'
import { removePlayer } from '@/lib/pools/removePlayer'
import { NotFound, Stop } from '../route'
import { act, sendQueued, type By, type Done } from './run'

export type PoolNow = { pool_id: string; pool_name: string; pool_code: string; status: string; archived_at: string | null; accepting_members: boolean | null; admin_user_id: string | null }

export async function poolNow(admin: SupabaseClient, poolId: string): Promise<PoolNow> {
  const { data, error } = await admin.from('pools')
    .select('pool_id, pool_name, pool_code, status, archived_at, accepting_members, admin_user_id').eq('pool_id', poolId).maybeSingle()
  if (error) throw new Error(`pool: ${error.message}`)
  if (!data) throw new NotFound()
  return data as PoolNow
}

export type Membership = { member_id: string; role: string }
export async function membership(admin: SupabaseClient, poolId: string, userId: string): Promise<Membership | null> {
  const { data, error } = await admin.from('pool_members').select('member_id, role').eq('pool_id', poolId).eq('user_id', userId).maybeSingle()
  if (error) throw new Error(`member: ${error.message}`)
  return data as Membership | null
}

/** The same join as everybody else's: a returning member gets their entries back, and it queues the welcome. */
export async function addMember({ admin, staff, why }: By, poolId: string, userId: string): Promise<Done> {
  const pool = await poolNow(admin, poolId)
  if (pool.archived_at) throw new Stop('This pool is archived.')
  if (pool.status === 'completed') throw new Stop('This pool has finished.')
  if (pool.accepting_members === false) throw new Stop('Joining is closed for this pool. Open it first.')
  if (await membership(admin, poolId, userId)) throw new Stop('They’re already in this pool.', 409)
  return act(admin, { staff, kind: 'add_member', summary: 'Added somebody to a pool', why, userId, poolId }, async () => {
    const joined = await joinPool(admin, { poolId }, userId)
    if (!joined.ok) {
      if (joined.status === 500) throw new Error(`join: ${joined.error}`)
      throw new Stop(joined.reason === 'pool_full' ? 'This pool is full.' : joined.error, 409)
    }
    sendQueued(joined.queued)
    return { done: joined.restoredEntries > 0 ? 'Added, with their old picks' : 'Added to the pool' }
  })
}

export async function removeMember({ admin, staff, why }: By, poolId: string, userId: string): Promise<Done> {
  const [pool, member] = await Promise.all([poolNow(admin, poolId), membership(admin, poolId, userId)])
  if (!member) throw new Stop('They’re not in this pool any more.', 409)
  if (pool.admin_user_id === userId) throw new Stop('They run this pool. Hand it over first.')
  if (member.role === 'admin') throw new Stop('They’re an admin here. Make them a member first.')
  return act(admin, { staff, kind: 'remove_member', summary: 'Removed somebody from a pool', why, userId, poolId }, async () => {
    const { error, queued } = await removePlayer(admin, { poolId, memberId: member.member_id, userId, actorId: staff.account_id })
    if (error) throw new Error(`remove: ${error}`)
    sendQueued(queued)
    return { done: 'Removed from the pool' }
  })
}

/** Make somebody an admin of a pool, or a member again. Who runs it is `handOver`. */
export async function setRole({ admin, staff, why }: By, poolId: string, userId: string, role: unknown): Promise<Done> {
  if (role !== 'admin' && role !== 'player') throw new Stop('Choose a role.')
  const [pool, member] = await Promise.all([poolNow(admin, poolId), membership(admin, poolId, userId)])
  if (!member) throw new Stop('They’re not in this pool any more.', 409)
  if (member.role === role) throw new Stop(role === 'admin' ? 'They’re already an admin.' : 'They’re already a member.', 409)
  if (role === 'player' && pool.admin_user_id === userId) throw new Stop('They run this pool. Hand it over first.')
  return act(admin, { staff, kind: 'change_role', summary: role === 'admin' ? 'Made somebody a pool admin' : 'Made a pool admin a member', why, userId, poolId }, async () => {
    const { error } = await admin.from('pool_members').update({ role }).eq('member_id', member.member_id)
    if (error) throw new Error(`role: ${error.message}`)
    return { done: role === 'admin' ? 'They’re an admin now' : 'They’re a member now' }
  })
}

/**
 * Give a pool to another of its members. The new admin is made first and the old one stepped down
 * last, so a failure part-way leaves two admins, never none.
 */
export async function handOver({ admin, staff, why }: By, poolId: string, userId: string): Promise<Done> {
  const [pool, member] = await Promise.all([poolNow(admin, poolId), membership(admin, poolId, userId)])
  if (!member) throw new Stop('They need to be in the pool first.')
  if (pool.admin_user_id === userId && member.role === 'admin') throw new Stop('They already run it.', 409)
  return act(admin, { staff, kind: 'hand_over', summary: 'Handed a pool over', why, userId, poolId }, async () => {
    const made = await admin.from('pool_members').update({ role: 'admin' }).eq('member_id', member.member_id)
    if (made.error) throw new Error(`new admin: ${made.error.message}`)
    const given = await admin.from('pools').update({ admin_user_id: userId }).eq('pool_id', poolId)
    if (given.error) throw new Error(`hand over: ${given.error.message}`)
    if (pool.admin_user_id && pool.admin_user_id !== userId) {
      const down = await admin.from('pool_members').update({ role: 'player' }).eq('pool_id', poolId).eq('user_id', pool.admin_user_id).eq('role', 'admin')
      if (down.error) return { done: 'Handed over', but: 'The old admin is still an admin too.' }
    }
    return { done: 'Handed over' }
  })
}
