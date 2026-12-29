import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { reportServerError } from '@/lib/errors/report'
import { createAdminClient } from '@/lib/supabase/server'
import { requireStaff, type Refusal, type Staff, type StaffRole } from './gate'

const PRIVATE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }
const STATUS: Record<Refusal, number> = { signed_out: 401, needs_code: 401, not_staff: 403, role: 403 }

export const staffJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: PRIVATE })

/** Thrown by a read when the person, entry or pool isn't there. */
export class NotFound extends Error {}

/** Thrown when it can't be done, with a sentence for the member of staff. Anything else thrown is "failed". */
export class Stop extends Error {
  constructor(message: string, public status: 400 | 409 | 502 = 400) {
    super(message)
  }
}

type Call = { staff: Staff; admin: SupabaseClient; params: Record<string, string>; request: NextRequest }

/**
 * Every staff call: the gate first, then the work. `routes.guard.test.ts` fails on a route that isn't
 * wrapped in this.
 */
export function staffRoute(work: (call: Call) => Promise<unknown>, role: StaffRole = 'support') {
  return async (request: NextRequest, context: { params: Promise<Record<string, string>> }) => {
    try {
      const { data, error } = await requireStaff(role)
      if (error) return staffJson({ error }, STATUS[error])
      const body = await work({ staff: data.staff, admin: createAdminClient(), params: await context.params, request })
      return body instanceof NextResponse ? body : staffJson(body)
    } catch (e) {
      if (e instanceof NotFound) return staffJson({ error: 'not_found' }, 404)
      if (e instanceof Stop) return staffJson({ error: 'stopped', message: e.message }, e.status)
      console.error(`[staff] ${request.method} ${request.nextUrl.pathname}`, e)
      await reportServerError(request.nextUrl.pathname, e)
      return staffJson({ error: 'failed' }, 500)
    }
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** An id from the address. Anything else is "not found", not a database error. */
export function idFrom(params: Record<string, string>, key = 'id'): string {
  const id = params[key] ?? ''
  if (!UUID.test(id)) throw new NotFound()
  return id
}
