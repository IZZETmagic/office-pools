import { sendBroadcast } from '@/lib/staff/actions/broadcast'
import { askedFor } from '@/lib/staff/actions/run'
import { readBroadcast } from '@/lib/staff/read/broadcast'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin }) => readBroadcast(admin), 'super_admin')

export const POST = staffRoute(async ({ admin, staff, request }) => {
  return sendBroadcast({ admin, staff }, await askedFor(request))
}, 'super_admin')
