import { logOpened } from '@/lib/staff/log'
import { readPerson } from '@/lib/staff/read/person'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(async ({ admin, staff, params }) => {
  const userId = idFrom(params)
  const person = await readPerson(admin, userId)
  await logOpened(admin, staff, { userId })
  return person
})
