import { logOpened } from '@/lib/staff/log'
import { readPoolDesign } from '@/lib/staff/read/pool'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(async ({ admin, staff, params }) => {
  const poolId = idFrom(params)
  const design = await readPoolDesign(admin, poolId)
  await logOpened(admin, staff, { poolId })
  return design
})
