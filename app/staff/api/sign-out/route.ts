import { staffJson } from '@/lib/staff/route'
import { createStaffClient } from '@/lib/staff/session'

export async function POST() {
  // This browser's staff sign-in only
  await (await createStaffClient()).auth.signOut({ scope: 'local' })
  return staffJson({ ok: true })
}
