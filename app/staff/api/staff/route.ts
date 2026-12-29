import { readTeam } from '@/lib/staff/read/team'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin, staff }) => readTeam(admin, staff), 'super_admin')
