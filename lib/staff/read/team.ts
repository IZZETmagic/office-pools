import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Staff } from '../gate'
import type { TeamMember } from '../types'

/** Everyone who is, or was, on the staff. They're never deleted: the log points at them. */
export async function readTeam(admin: SupabaseClient, me: Staff): Promise<TeamMember[]> {
  const { data, error } = await admin.from('staff').select('account_id, name, email, role, active').order('active', { ascending: false }).order('created_at')
  if (error) throw new Error(`staff list: ${error.message}`)
  return Promise.all(
    (data as Staff[]).map(async (s) => {
      // The last thing they did, which includes signing in
      const last = await admin.from('staff_log').select('at').eq('staff_id', s.account_id).order('at', { ascending: false }).limit(1)
      if (last.error) throw new Error(`staff log: ${last.error.message}`)
      return { id: s.account_id, name: s.name, email: s.email, role: s.role, active: s.active, last: (last.data[0] as { at: string } | undefined)?.at ?? null, me: s.account_id === me.account_id }
    }),
  )
}
