import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { queuePoolArchived, queuePoolRestored } from '@/lib/pools/adminNotices'
import { DESIGN_SELECT } from '@/lib/pools/designAccess'
import { saveDesign, type SaveDesignResult } from '@/lib/pools/saveDesign'
import { count } from '../words'
import { logStaff } from '../log'
import { NotFound, Stop } from '../route'
import { poolNow } from './members'
import { act, sendQueued, type By, type Done } from './run'

export async function changeCode({ admin, staff, why }: By, poolId: string, asked: unknown): Promise<Done> {
  const code = typeof asked === 'string' ? asked.trim().toUpperCase() : ''
  if (!/^[A-Z0-9]{4,20}$/.test(code)) throw new Stop('Use 4 to 20 letters and numbers.')
  const pool = await poolNow(admin, poolId)
  if (pool.pool_code === code) throw new Stop('That’s already its code.', 409)
  const taken = await admin.from('pools').select('pool_id').eq('pool_code', code).maybeSingle()
  if (taken.error) throw new Error(`code: ${taken.error.message}`)
  if (taken.data) throw new Stop('Another pool has that code.', 409)
  return act(admin, { staff, kind: 'pool_code', summary: `Changed a pool code from ${pool.pool_code} to ${code}`, why, poolId }, async () => {
    const { error } = await admin.from('pools').update({ pool_code: code }).eq('pool_id', poolId)
    if (error?.code === '23505') throw new Stop('Another pool has that code.', 409)
    if (error) throw new Error(`code: ${error.message}`)
    return { done: `The code is ${code} now` }
  })
}

export async function setJoining({ admin, staff, why }: By, poolId: string, open: unknown): Promise<Done> {
  if (typeof open !== 'boolean') throw new Stop('Choose open or closed.')
  const pool = await poolNow(admin, poolId)
  if (pool.archived_at) throw new Stop('This pool is archived.')
  if (pool.status === 'completed') throw new Stop('This pool has finished.')
  if ((pool.accepting_members !== false) === open) throw new Stop(open ? 'Joining is already open.' : 'Joining is already closed.', 409)
  return act(admin, { staff, kind: 'joining', summary: open ? 'Opened joining' : 'Closed joining', why, poolId }, async () => {
    const { error } = await admin.from('pools').update({ accepting_members: open }).eq('pool_id', poolId)
    if (error) throw new Error(`joining: ${error.message}`)
    return { done: open ? 'Joining is open' : 'Joining is closed' }
  })
}

/** Archive or bring back. Its members are told, as when its own admin does it. */
export async function setArchived({ admin, staff, why }: By, poolId: string, archived: unknown): Promise<Done> {
  if (typeof archived !== 'boolean') throw new Stop('Choose one.')
  const already = archived ? 'It’s already archived.' : 'It isn’t archived.'
  if (!!(await poolNow(admin, poolId)).archived_at === archived) throw new Stop(already, 409)
  return act(admin, { staff, kind: archived ? 'archive_pool' : 'restore_pool', summary: archived ? 'Archived a pool' : 'Brought a pool back', why, poolId }, async () => {
    const at = new Date().toISOString()
    const change = admin.from('pools').update({ archived_at: archived ? at : null, archived_by: null, updated_at: at }).eq('pool_id', poolId)
    // Only if it's still as we found it, so two people pressing at once tell the members once
    const { data, error } = await (archived ? change.is('archived_at', null) : change.not('archived_at', 'is', null)).select('pool_id')
    if (error) throw new Error(`archive: ${error.message}`)
    if (data.length === 0) throw new Stop(already, 409)
    const done = archived ? 'Pool archived' : 'Pool brought back'
    try {
      const actorId = staff.account_id
      sendQueued(archived ? await queuePoolArchived(admin, { poolId, actorId, archivedAt: at }) : await queuePoolRestored(admin, { poolId, actorId, restoredAt: at }))
      return { done }
    } catch (e) {
      console.error('[staff] archive notices:', e)
      return { done, but: 'Its members weren’t told.' }
    }
  })
}

export async function deletePool({ admin, staff, why }: By, poolId: string, confirm: unknown): Promise<Done> {
  const pool = await poolNow(admin, poolId)
  if (typeof confirm !== 'string' || confirm.trim().toUpperCase() !== pool.pool_code.toUpperCase()) throw new Stop('That code doesn’t match.')
  const [paid, members] = await Promise.all([
    admin.from('pool_purchases').select('purchase_id', { count: 'exact', head: true }).eq('pool_id', poolId),
    admin.from('pool_members').select('member_id', { count: 'exact', head: true }).eq('pool_id', poolId),
  ])
  if (paid.error || members.error) throw new Error(`delete pool: ${(paid.error ?? members.error)!.message}`)
  // The payment record holds the pool in place (ON DELETE RESTRICT)
  if (paid.count) throw new Stop('Somebody paid for this pool, so it can’t be deleted. Archive it instead.')
  const summary = `Deleted the pool ${pool.pool_name.slice(0, 100)} (${pool.pool_code}), ${count(members.count ?? 0, 'member')}`
  return act(admin, { staff, kind: 'delete_pool', summary, why, poolId }, async () => {
    // One statement: everything in the pool goes with it, or nothing does
    const { data, error } = await admin.from('pools').delete().eq('pool_id', poolId).select('pool_id')
    if (error) throw new Error(`delete pool: ${error.message}`)
    if (data.length === 0) throw new Stop('It had already gone.', 409)
    return { done: 'Pool deleted' }
  })
}

export async function designRow(admin: SupabaseClient, poolId: string): Promise<Record<string, unknown>> {
  const { data, error } = await admin.from('pools').select(DESIGN_SELECT).eq('pool_id', poolId).maybeSingle()
  if (error) throw new Error(`design: ${error.message}`)
  if (!data) throw new NotFound()
  return data as unknown as Record<string, unknown>
}

export async function changeDesign({ admin, staff, why }: By, poolId: string, patch: unknown): Promise<SaveDesignResult> {
  const row = await designRow(admin, poolId)
  if (row.archived_at) throw new Stop('This pool is archived.')
  const saved = await saveDesign(admin, row, patch, {
    isSuperAdmin: true,
    actorId: staff.account_id,
    before: () => logStaff(admin, { staff, kind: 'design', summary: 'Changed a pool’s design', why, poolId }),
  })
  if (saved.ok) sendQueued(saved.queued)
  return saved
}
