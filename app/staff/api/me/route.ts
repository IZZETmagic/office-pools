import { staffRoute } from '@/lib/staff/route'
import type { Me } from '@/lib/staff/types'

export const GET = staffRoute(async ({ staff }): Promise<Me> => ({ name: staff.name, email: staff.email, role: staff.role }))
