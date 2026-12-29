import { cursorFrom } from '@/lib/staff/history'
import { logOpened } from '@/lib/staff/log'
import { readMessages } from '@/lib/staff/read/person'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(async ({ admin, staff, params, request }) => {
  const userId = idFrom(params)
  const messages = await readMessages(admin, userId, cursorFrom(request.nextUrl.searchParams.get('before')))
  await logOpened(admin, staff, { userId })
  return messages
})
