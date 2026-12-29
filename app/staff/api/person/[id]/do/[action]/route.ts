import { addNote, sendCode, takeFlagOff } from '@/lib/staff/actions/people'
import { askedFor, whyFrom } from '@/lib/staff/actions/run'
import { idFrom, NotFound, staffRoute } from '@/lib/staff/route'

// What Support can do to a person
export const POST = staffRoute(async ({ admin, staff, params, request }) => {
  const userId = idFrom(params)
  const asked = await askedFor(request)
  if (params.action === 'note') return addNote({ admin, staff }, userId, asked)
  if (params.action === 'code') return sendCode({ admin, staff, why: whyFrom(asked) }, userId)
  if (params.action === 'unflag') return takeFlagOff({ admin, staff, why: whyFrom(asked) }, userId)
  throw new NotFound()
})
