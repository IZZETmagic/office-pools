import 'server-only'
import { createAdminClient } from '@/lib/supabase/server'
import { createStaffClient } from './session'

// =============================================================
// THE STAFF GATE — checked first, on every staff call
// =============================================================
// An active staff member, on their own @sportpool.io address, who gave their authenticator code in the
// last 12 hours, with the right role. Nothing is read or written for anybody else.
//
// ⚠ THE 12 HOURS IS HERE, not in the project's session settings, which would sign players out too. It
// counts from the authenticator code (`amr`), not from the token, which renews itself every hour.
//
// ⚠ THE ADDRESS IS CHECKED EVERY TIME: a staff account whose email is changed stops working.
// =============================================================

export const STAFF_HOURS = 12
export const STAFF_EMAIL = /^[^@\s]+@sportpool\.io$/

export type StaffRole = 'support' | 'super_admin'
export type Staff = { account_id: string; name: string; email: string; role: StaffRole; active: boolean }

export type StaffClaims = {
  sub?: string
  aal?: string
  amr?: Array<{ method?: string; timestamp?: number }>
}

export type GateInput = {
  /** The account Supabase Auth says this token belongs to. */
  account: { id: string; email: string | null | undefined } | null
  /** What the same token says. Only ever passed after Auth has checked it. */
  claims: StaffClaims | null
  staff: Staff | null
  role?: StaffRole
  now: number
}

/** `needs_code`: a staff member who has to give their authenticator code (again). */
export type Refusal = 'signed_out' | 'not_staff' | 'needs_code' | 'role'

/** Is this account on the staff list at all? The part sign-in can ask before there's a code. */
export function isOnStaffList(account: GateInput['account'], staff: Staff | null): boolean {
  const email = account?.email?.trim().toLowerCase() ?? ''
  return !!account && !!staff && staff.active && staff.account_id === account.id && STAFF_EMAIL.test(email) && staff.email === email
}

export function checkStaff({ account, claims, staff, role = 'support', now }: GateInput): Refusal | null {
  if (!account || !claims || claims.sub !== account.id) return 'signed_out'
  if (!isOnStaffList(account, staff)) return 'not_staff'
  const codes = (Array.isArray(claims.amr) ? claims.amr : [])
    .filter((a) => a?.method === 'totp' && typeof a.timestamp === 'number')
    .map((a) => a.timestamp as number)
  const newest = codes.length ? Math.max(...codes) : null
  if (claims.aal !== 'aal2' || newest === null || now / 1000 - newest > STAFF_HOURS * 3600) return 'needs_code'
  if (role === 'super_admin' && staff!.role !== 'super_admin') return 'role'
  return null
}

function readClaims(token: string): StaffClaims | null {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as StaffClaims
  } catch {
    return null
  }
}

/** Who this browser's staff sign-in belongs to. Auth checks the exact token the claims are read from. */
export async function readStaffSession(client: Awaited<ReturnType<typeof createStaffClient>>) {
  const { data: { session } } = await client.auth.getSession()
  if (!session) return { account: null, claims: null, staff: null }
  const { data: { user }, error } = await client.auth.getUser(session.access_token)
  if (error || !user) return { account: null, claims: null, staff: null }

  const { data, error: staffErr } = await createAdminClient()
    .from('staff')
    .select('account_id, name, email, role, active')
    .eq('account_id', user.id)
    .maybeSingle()
  // Can't check, so nobody gets in. Thrown rather than answered "not staff", which would sign them out.
  if (staffErr) throw new Error(`staff list: ${staffErr.message}`)
  return { account: { id: user.id, email: user.email }, claims: readClaims(session.access_token), staff: (data as Staff | null) ?? null }
}

export async function requireStaff(
  role: StaffRole = 'support',
): Promise<{ data: { staff: Staff }; error: null } | { data: null; error: Refusal }> {
  const found = await readStaffSession(await createStaffClient())
  const refused = checkStaff({ ...found, role, now: Date.now() })
  if (refused) return { data: null, error: refused }
  return { data: { staff: found.staff! }, error: null }
}
