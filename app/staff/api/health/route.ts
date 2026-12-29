import { readHealth } from '@/lib/staff/read/health'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin }) => readHealth(admin))
