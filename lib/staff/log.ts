import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Staff } from './gate'

export type LogEntry = {
  staff: Staff
  /** opened, sign_in, … */
  kind: string
  /** What happened. ⚠ Never a member's name or email: the links carry who, and empty if they leave. */
  summary: string
  why?: string | null
  userId?: string | null
  poolId?: string | null
  entryId?: string | null
}

/** Writes to the staff log. Throws when it can't, so nothing goes ahead unrecorded. */
export async function logStaff(admin: SupabaseClient, e: LogEntry): Promise<void> {
  const { error } = await admin.from('staff_log').insert({
    staff_id: e.staff.account_id,
    kind: e.kind,
    summary: e.summary,
    why: e.why ?? null,
    user_id: e.userId ?? null,
    pool_id: e.poolId ?? null,
    entry_id: e.entryId ?? null,
  })
  if (error) throw new Error(`staff log: ${error.message}`)
}

const AGAIN_AFTER_MS = 30 * 60_000

/** One line per person, entry or pool opened. Moving round the same one for half an hour is still one. */
export async function logOpened(
  admin: SupabaseClient,
  staff: Staff,
  what: { userId: string } | { poolId: string } | { entryId: string; userId: string; poolId: string },
): Promise<void> {
  const link = 'entryId' in what ? { entry_id: what.entryId } : 'userId' in what ? { user_id: what.userId, entry_id: null } : { pool_id: what.poolId, entry_id: null }
  let seen = admin
    .from('staff_log')
    .select('id')
    .eq('staff_id', staff.account_id)
    .eq('kind', 'opened')
    .gte('at', new Date(Date.now() - AGAIN_AFTER_MS).toISOString())
  for (const [column, id] of Object.entries(link)) seen = id === null ? seen.is(column, null) : seen.eq(column, id)
  const { data, error } = await seen.limit(1)
  if (error) throw new Error(`staff log: ${error.message}`)
  if (data.length > 0) return
  await logStaff(admin, {
    staff,
    kind: 'opened',
    summary: 'entryId' in what ? 'Opened an entry' : 'userId' in what ? 'Opened a person' : 'Opened a pool',
    ...what,
  })
}
