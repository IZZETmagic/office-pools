import { cursorFrom } from '@/lib/staff/history'
import { logOpened } from '@/lib/staff/log'
import { readHistory } from '@/lib/staff/read/activity'
import { readPools } from '@/lib/staff/read/shared'
import { idFrom, NotFound, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(async ({ admin, staff, params, request }) => {
  const poolId = idFrom(params)
  if (!(await readPools(admin, [poolId])).has(poolId)) throw new NotFound()
  const history = await readHistory(admin, { poolId }, cursorFrom(request.nextUrl.searchParams.get('before')))
  await logOpened(admin, staff, { poolId })
  return history
})
