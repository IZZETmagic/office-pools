import { addMember, handOver, removeMember, setRole } from '@/lib/staff/actions/members'
import { changeCode, deletePool, setArchived, setJoining } from '@/lib/staff/actions/pools'
import { askedFor, idIn, whyFrom } from '@/lib/staff/actions/run'
import { idFrom, NotFound, staffRoute } from '@/lib/staff/route'

export const maxDuration = 60

// Everything that changes a pool or who's in it. Taking its page down is /page, which Support can do.
export const POST = staffRoute(async ({ admin, staff, params, request }) => {
  const poolId = idFrom(params)
  const asked = await askedFor(request)
  const by = { admin, staff, why: whyFrom(asked) }
  const person = () => idIn(asked, 'userId', 'Choose somebody.')
  switch (params.action) {
    case 'code': return changeCode(by, poolId, asked.code)
    case 'joining': return setJoining(by, poolId, asked.open)
    case 'archive': return setArchived(by, poolId, asked.archived)
    case 'delete': return deletePool(by, poolId, asked.confirm)
    case 'add': return addMember(by, poolId, person())
    case 'remove': return removeMember(by, poolId, person())
    case 'role': return setRole(by, poolId, person(), asked.role)
    case 'hand-over': return handOver(by, poolId, person())
    default: throw new NotFound()
  }
}, 'super_admin')
