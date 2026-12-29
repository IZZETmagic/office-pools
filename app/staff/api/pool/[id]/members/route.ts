import { logOpened } from '@/lib/staff/log'
import { readPoolMembers } from '@/lib/staff/read/pool'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(async ({ admin, staff, params, request }) => {
  const poolId = idFrom(params)
  const page = Number(request.nextUrl.searchParams.get('page'))
  const members = await readPoolMembers(admin, poolId, Number.isInteger(page) && page > 0 ? page : 0)
  await logOpened(admin, staff, { poolId })
  return members
})
