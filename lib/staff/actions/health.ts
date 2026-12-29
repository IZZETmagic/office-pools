import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Staff } from '../gate'
import { Stop } from '../route'
import { act, type Asked, type By, type Done } from './run'

/** Live scores for every competition, on or off. The job reads this before anything else it does. */
export async function setMatchUpdates({ admin, staff, why }: By, on: boolean): Promise<Done> {
  const { data, error } = await admin.from('sync_settings').select('setting_value').eq('setting_key', 'sync_enabled').maybeSingle()
  if (error) throw new Error(`match updates: ${error.message}`)
  const now = data?.setting_value === true || data?.setting_value === 'true'
  if (now === on) throw new Stop(on ? 'They’re already on.' : 'They’re already paused.', 409)
  return act(admin, { staff, kind: 'match_updates', summary: on ? 'Started match updates' : 'Paused match updates', why }, async () => {
    // ⚠ `updated_by` points at a player, so it's emptied: the staff log says who
    const { data: saved, error: e } = await admin
      .from('sync_settings')
      .update({ setting_value: on, updated_at: new Date().toISOString(), updated_by: null })
      .eq('setting_key', 'sync_enabled').select('setting_key')
    if (e || !saved.length) throw new Error(`match updates: ${e?.message ?? 'no setting to change'}`)
    return { done: on ? 'Match updates are on' : 'Match updates paused' }
  })
}

export async function handleError({ admin, staff }: { admin: SupabaseClient; staff: Staff }, asked: Asked): Promise<Done> {
  const id = asked.id
  if (typeof id !== 'number' || !Number.isSafeInteger(id)) throw new Stop('Choose an error.')
  return act(admin, { staff, kind: 'error_handled', summary: 'Marked an error handled' }, async () => {
    const { data, error } = await admin
      .from('server_errors')
      .update({ handled_at: new Date().toISOString(), handled_by: staff.account_id })
      .eq('id', id).is('handled_at', null).select('id')
    if (error) throw new Error(`error: ${error.message}`)
    if (!data.length) throw new Stop('Somebody has already handled this.', 409)
    return { done: 'Marked handled' }
  })
}
