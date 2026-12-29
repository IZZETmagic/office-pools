import 'server-only'
import { addPoints, CantAdjust, findAdjustable } from '@/lib/pools/adjustPoints'
import { NotFound, Stop } from '../route'
import { act, type Asked, type By, type Done } from './run'

/** The same way a pool's admin adjusts points (`lib/pools/adjustPoints.ts`), written in the staff log first. */
export async function adjustPoints({ admin, staff, why }: By, entryId: string, asked: Asked): Promise<Done> {
  try {
    const to = await findAdjustable(admin, entryId, { amount: asked.amount, id: asked.key })
    const summary = `Adjusted points by ${to.amount > 0 ? '+' : ''}${to.amount}`
    return await act(admin, { staff, kind: 'adjust_points', summary, why, userId: to.userId, poolId: to.poolId, entryId }, async () => {
      const but = await addPoints(admin, to, { reason: why, by: staff.account_id })
      return { done: 'Points adjusted', ...(but.length ? { but: but.join(' ') } : {}) }
    })
  } catch (e) {
    if (!(e instanceof CantAdjust)) throw e
    throw e.status === 404 ? new NotFound() : new Stop(e.message, e.status)
  }
}
