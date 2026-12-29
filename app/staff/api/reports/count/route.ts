import { countWaiting } from '@/lib/staff/read/reports'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin }) => countWaiting(admin))
