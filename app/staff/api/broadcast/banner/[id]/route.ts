import { changeBanner, takeDown } from '@/lib/staff/actions/broadcast'
import { askedFor } from '@/lib/staff/actions/run'
import { idFrom, Stop, staffRoute } from '@/lib/staff/route'

// { do: 'change' | 'down' }
export const POST = staffRoute(async ({ admin, staff, params, request }) => {
  const id = idFrom(params)
  const asked = await askedFor(request)
  if (asked.do === 'change') return changeBanner({ admin, staff }, id, asked)
  if (asked.do === 'down') return takeDown({ admin, staff }, id, asked)
  throw new Stop('Choose one.')
}, 'super_admin')
