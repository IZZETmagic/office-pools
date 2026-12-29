import { periodFrom } from '@/lib/staff/dashboard'
import { readDashboard } from '@/lib/staff/read/dashboard'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin, request }) => readDashboard(admin, periodFrom(request.nextUrl.searchParams.get('period'))), 'super_admin')
