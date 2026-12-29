import { handleError, setMatchUpdates } from '@/lib/staff/actions/health'
import { askedFor, whyFrom } from '@/lib/staff/actions/run'
import { NotFound, staffRoute } from '@/lib/staff/route'

export const POST = staffRoute(async ({ admin, staff, params, request }) => {
  const asked = await askedFor(request)
  if (params.action === 'pause' || params.action === 'start') return setMatchUpdates({ admin, staff, why: whyFrom(asked) }, params.action === 'start')
  if (params.action === 'handled') return handleError({ admin, staff }, asked)
  throw new NotFound()
}, 'super_admin')
