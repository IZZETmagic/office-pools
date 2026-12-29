import { cursorFrom } from '@/lib/staff/history'
import { LOG_FILTERS, readActivity, type LogFilter } from '@/lib/staff/read/activity'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin, request }) => {
  const asked = request.nextUrl.searchParams.get('filter') as LogFilter
  return readActivity(admin, LOG_FILTERS.includes(asked) ? asked : 'all', cursorFrom(request.nextUrl.searchParams.get('before')))
})
