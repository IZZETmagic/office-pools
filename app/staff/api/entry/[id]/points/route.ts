import { adjustPoints } from '@/lib/staff/actions/points'
import { askedFor, whyFrom } from '@/lib/staff/actions/run'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const POST = staffRoute(async ({ admin, staff, params, request }) => {
  const asked = await askedFor(request)
  return adjustPoints({ admin, staff, why: whyFrom(asked) }, idFrom(params), asked)
}, 'super_admin')
