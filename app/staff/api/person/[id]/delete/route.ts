import { deletePerson } from '@/lib/staff/actions/people'
import { askedFor, whyFrom } from '@/lib/staff/actions/run'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const maxDuration = 60

export const POST = staffRoute(async ({ admin, staff, params, request }) => {
  const asked = await askedFor(request)
  return deletePerson({ admin, staff, why: whyFrom(asked) }, idFrom(params), asked.confirm)
}, 'super_admin')
