import { readFinance } from '@/lib/staff/read/finance'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin }) => readFinance(admin), 'super_admin')
