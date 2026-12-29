import { cursorFrom } from '@/lib/staff/history'
import { logOpened } from '@/lib/staff/log'
import { readHistory } from '@/lib/staff/read/activity'
import { readUser } from '@/lib/staff/read/person'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(async ({ admin, staff, params, request }) => {
  const userId = idFrom(params)
  await readUser(admin, userId)
  const history = await readHistory(admin, { userId }, cursorFrom(request.nextUrl.searchParams.get('before')))
  await logOpened(admin, staff, { userId })
  return history
})
