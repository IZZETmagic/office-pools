import { cursorFrom } from '@/lib/staff/history'
import { readReports } from '@/lib/staff/read/reports'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin, request }) => {
  const q = request.nextUrl.searchParams
  const pool = q.get('pool')
  return readReports(admin, {
    show: q.get('show') === 'done' ? 'done' : 'waiting',
    before: cursorFrom(q.get('before')),
    ...(pool === null ? {} : { poolId: idFrom({ id: pool }) }),
  })
})
