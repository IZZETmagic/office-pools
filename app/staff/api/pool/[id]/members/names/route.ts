import { readMemberNames } from '@/lib/staff/read/pool'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin, params }) => readMemberNames(admin, idFrom(params)))
