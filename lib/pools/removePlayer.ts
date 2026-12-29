import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { recalculatePool } from '@/lib/scoring'
import { queueMemberRemoved } from './adminNotices'

/**
 * Take a player out of a pool, rescore it, and queue the notice that tells them. The caller checks who
 * may, and that they're a player. Used by a pool's admin and by staff.
 *
 * The membership is deleted and its entries DETACH, not retired: that is what `queueMemberRemoved` reads
 * as proof of a removal, and what brings their picks back if they rejoin.
 *
 * The rescore and the notice can fail without undoing it: the player HAS been removed.
 */
export async function removePlayer(
  admin: SupabaseClient,
  a: { poolId: string; memberId: string; userId: string; actorId: string },
): Promise<{ error: string | null; queued: number[] }> {
  const { error } = await admin.from('pool_members').delete().eq('member_id', a.memberId).eq('pool_id', a.poolId)
  if (error) return { error: error.message, queued: [] }

  const recalc = await recalculatePool({ poolId: a.poolId })
  if (!recalc.success) console.error(`[remove-player] rescore after removal failed for pool ${a.poolId}:`, recalc.error)

  try {
    return { error: null, queued: await queueMemberRemoved(admin, { poolId: a.poolId, userId: a.userId, actorId: a.actorId }) }
  } catch (err) {
    console.error('[remove-player] notice not queued:', err instanceof Error ? err.message : err)
    return { error: null, queued: [] }
  }
}
