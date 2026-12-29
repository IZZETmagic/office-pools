import { logOpened } from '@/lib/staff/log'
import { readEntry } from '@/lib/staff/read/entry'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(async ({ admin, staff, params, request }) => {
  const entryId = idFrom(params)
  const entry = await readEntry(admin, entryId, request.nextUrl.searchParams.get('week'))
  await logOpened(admin, staff, { entryId, userId: entry.person.id, poolId: entry.pool.id })
  return entry
})
