import { startFile } from '@/lib/staff/actions/finance'
import { askedFor } from '@/lib/staff/actions/run'
import { staffRoute } from '@/lib/staff/route'

// Where to put an invoice. The file itself goes straight to storage from the browser.
export const POST = staffRoute(async ({ admin, staff, request }) => {
  return startFile({ admin, staff }, await askedFor(request))
}, 'super_admin')
