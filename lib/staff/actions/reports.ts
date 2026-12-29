import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { sweepBanterMedia } from '@/lib/banter/mediaSweep'
import { NotFound, Stop } from '../route'
import { poolNow } from './members'
import { act, type By, type Done } from './run'

const ALREADY = 'Somebody has already dealt with this.'

/** Claim the open reports. Only the first person to press gets them. */
async function close(admin: SupabaseClient, table: 'pool_message_reports' | 'landing_reports', ids: string[], status: 'actioned' | 'dismissed'): Promise<string[]> {
  const { data, error } = await admin.from(table).update({ status, resolved_at: new Date().toISOString() }).in('report_id', ids).eq('status', 'open').select('report_id')
  if (error) throw new Error(`${table}: ${error.message}`)
  return (data as Array<{ report_id: string }>).map((r) => r.report_id)
}
async function reopen(admin: SupabaseClient, table: 'pool_message_reports' | 'landing_reports', ids: string[]) {
  const { error } = await admin.from(table).update({ status: 'open', resolved_at: null }).in('report_id', ids)
  if (error) console.error(`[staff] could not reopen ${table}`, ids, error.message)
}

/** A reported Banter message: take it down, or leave it. Everybody's report on it closes together. */
export async function decideMessage({ admin, staff, why }: By, reportId: string, decision: unknown): Promise<Done> {
  if (decision !== 'remove' && decision !== 'fine') throw new Stop('Choose one.')
  const { data: asked, error } = await admin.from('pool_message_reports').select('report_id, message_id, pool_id, reported_user_id, status').eq('report_id', reportId).maybeSingle()
  if (error) throw new Error(`report: ${error.message}`)
  if (!asked) throw new NotFound()
  if (asked.status !== 'open') throw new Stop(ALREADY, 409)
  let ids = [reportId]
  if (asked.message_id) {
    const same = await admin.from('pool_message_reports').select('report_id').eq('message_id', asked.message_id).eq('status', 'open')
    if (same.error) throw new Error(`report: ${same.error.message}`)
    ids = (same.data as Array<{ report_id: string }>).map((r) => r.report_id)
  }
  const remove = decision === 'remove'
  const entry = { staff, kind: remove ? 'remove_message' : 'report_fine', summary: remove ? 'Removed a reported message' : 'Closed a message report, nothing wrong', why, userId: asked.reported_user_id as string | null, poolId: asked.pool_id as string }
  return act(admin, entry, async () => {
    const mine = await close(admin, 'pool_message_reports', ids, remove ? 'actioned' : 'dismissed')
    if (mine.length === 0) throw new Stop(ALREADY, 409)
    if (!remove) return { done: 'Report closed' }
    if (!asked.message_id) return { done: 'Report closed', but: 'The message had already gone.' }
    try {
      await removeMessage(admin, asked.message_id)
    } catch (e) {
      await reopen(admin, 'pool_message_reports', mine)
      throw e
    }
    return { done: 'Message removed' }
  })
}

/** What `delete_pool_message` does, which only a signed-in player can call. `deleted_by` stays empty for the same reason. */
async function removeMessage(admin: SupabaseClient, messageId: string): Promise<void> {
  const reactions = await admin.from('pool_message_reactions').delete().eq('message_id', messageId)
  if (reactions.error) throw new Error(`reactions: ${reactions.error.message}`)
  const { error } = await admin.from('pool_messages')
    .update({ content: 'Message deleted', message_type: 'text', metadata: {}, mentions: [], deleted_at: new Date().toISOString(), deleted_by: null })
    .eq('message_id', messageId).is('deleted_at', null)
  if (error) throw new Error(`message: ${error.message}`)
  // A photo's file is queued by the database; this clears it now rather than at the next sweep
  await sweepBanterMedia(admin).catch((e) => console.error('[staff] photo sweep:', e))
}

/** A pool's public page: take it down, put it back, or close its reports. Works from a report or the pool. */
export async function decidePage({ admin, staff, why }: By, poolId: string, decision: unknown): Promise<Done> {
  if (decision !== 'off' && decision !== 'on' && decision !== 'fine') throw new Stop('Choose one.')
  await poolNow(admin, poolId)
  const [reports, down] = await Promise.all([
    admin.from('landing_reports').select('report_id').eq('pool_id', poolId).eq('status', 'open'),
    admin.from('landing_takedowns').select('pool_id').eq('pool_id', poolId).maybeSingle(),
  ])
  if (reports.error || down.error) throw new Error(`page: ${(reports.error ?? down.error)!.message}`)
  const ids = (reports.data as Array<{ report_id: string }>).map((r) => r.report_id)
  if (decision === 'off' && down.data) throw new Stop('The page is already down.', 409)
  if (decision === 'on' && !down.data) throw new Stop('The page isn’t down.', 409)
  if (decision === 'fine' && ids.length === 0) throw new Stop(ALREADY, 409)
  const summary = { off: 'Took a pool page down', on: 'Put a pool page back', fine: 'Closed a page report, nothing wrong' }[decision]
  return act(admin, { staff, kind: `page_${decision}`, summary, why, poolId }, async () => {
    if (decision === 'fine') {
      if ((await close(admin, 'landing_reports', ids, 'dismissed')).length === 0) throw new Stop(ALREADY, 409)
      return { done: 'Report closed' }
    }
    if (decision === 'on') {
      const { error } = await admin.from('landing_takedowns').delete().eq('pool_id', poolId)
      if (error) throw new Error(`page back: ${error.message}`)
      return { done: 'The page is back' }
    }
    const { error } = await admin.from('landing_takedowns').insert({ pool_id: poolId, taken_down_by: null })
    if (error?.code === '23505') throw new Stop('The page is already down.', 409)
    if (error) throw new Error(`page down: ${error.message}`)
    // The page is down either way; a report left open is only a reminder
    const left = ids.length > 0 && (await close(admin, 'landing_reports', ids, 'actioned').then(() => false, () => true))
    return left ? { done: 'The page is down', but: 'Its report is still open.' } : { done: 'The page is down' }
  })
}
