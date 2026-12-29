import { readHome } from '@/lib/staff/read/activity'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin, staff }) => readHome(admin, staff.account_id))
