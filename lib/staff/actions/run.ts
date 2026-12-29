import 'server-only'
import { after, type NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { COMPOSERS } from '@/lib/notifications/composers'
import { dispatch } from '@/lib/notifications/outbox'
import { createAdminClient } from '@/lib/supabase/server'
import type { Staff } from '../gate'
import { logStaff, type LogEntry } from '../log'
import { Stop } from '../route'

// =============================================================
// Doing something from /staff
// =============================================================
// Check it can be done (`Stop` says why not) → write the log → do it. If the log can't be written,
// nothing happens. If it then fails, a second line in the log says so.
//
// ⚠ A member of staff isn't a player: their id never goes in a column that points at `users`.
// =============================================================

export type By = { admin: SupabaseClient; staff: Staff; why: string }
/** What the screen says once it's done. `but`: the part that didn't happen. */
export type Done = { done: string; but?: string }

export async function act<T>(admin: SupabaseClient, entry: LogEntry, work: () => Promise<T>): Promise<T> {
  await logStaff(admin, entry)
  try {
    return await work()
  } catch (e) {
    const line = { ...entry, kind: 'didnt_work', summary: `Didn’t go through: ${entry.summary}`.slice(0, 300), why: null }
    // The person or pool may be half gone, so the line is tried without its links too
    await logStaff(admin, line)
      .catch(() => logStaff(admin, { ...line, userId: null, poolId: null, entryId: null }))
      .catch((err) => console.error('[staff] could not log a failure', err))
    throw e
  }
}

export type Asked = Record<string, unknown>

export async function askedFor(request: NextRequest): Promise<Asked> {
  const body = await request.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Asked) : {}
}

/** A field of text, trimmed. */
export function words(asked: Asked, field: string, max: number, missing: string): string {
  const value = typeof asked[field] === 'string' ? (asked[field] as string).trim() : ''
  if (!value) throw new Stop(missing)
  if (value.length > max) throw new Stop(`Keep it under ${max} characters.`)
  return value
}
export const whyFrom = (asked: Asked) => words(asked, 'why', 500, 'Say why.')

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export function idIn(asked: Asked, field: string, missing: string): string {
  const id = asked[field]
  if (typeof id !== 'string' || !UUID.test(id)) throw new Stop(missing)
  return id
}

/** Send what an action queued, after the answer has gone. The outbox retries anything that fails. */
export function sendQueued(ids: number[]): void {
  if (ids.length === 0) return
  after(() => dispatch(createAdminClient(), COMPOSERS, { ids }).then(
    () => undefined,
    (e) => console.error('[staff] notices not sent yet; the outbox will retry:', e),
  ))
}
