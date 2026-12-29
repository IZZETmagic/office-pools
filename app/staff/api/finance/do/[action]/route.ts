import { doFinance } from '@/lib/staff/actions/finance'
import { askedFor } from '@/lib/staff/actions/run'
import { staffRoute } from '@/lib/staff/route'

export const POST = staffRoute(async ({ admin, staff, params, request }) => {
  return doFinance({ admin, staff }, params.action, await askedFor(request))
}, 'super_admin')
