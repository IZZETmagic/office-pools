import { askedFor, whyFrom } from '@/lib/staff/actions/run'
import { addStaff, resetAuthenticator, setStaffAccess, setStaffRole } from '@/lib/staff/actions/team'
import { NotFound, staffRoute } from '@/lib/staff/route'

export const POST = staffRoute(async ({ admin, staff, params, request }) => {
  const asked = await askedFor(request)
  if (params.action === 'add') return addStaff({ admin, staff }, asked)
  const by = { admin, staff, why: whyFrom(asked) }
  if (params.action === 'role') return setStaffRole(by, asked)
  if (params.action === 'off' || params.action === 'on') return setStaffAccess(by, asked, params.action === 'on')
  if (params.action === 'authenticator') return resetAuthenticator(by, asked)
  throw new NotFound()
}, 'super_admin')
