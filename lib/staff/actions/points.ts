import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { enqueue } from '@/lib/notifications/outbox'
import { NotFound, Stop } from '../route'
import { isLeaguePool, isLms } from '../read/standing'
import { act, idIn, sendQueued, type Asked, type By, type Done } from './run'

// =============================================================
// Adjusting an entry's points
// =============================================================
// ⚠ TWO PLACES, ONE PER ENGINE. League pools read `league_entry_totals.point_adjustment`, which every
// re-score keeps. World Cup pools read `pool_entries.point_adjustment`, which league scoring never
// looks at. Writing the wrong one tells the member about points that never appear.
// =============================================================

const MOST = 10_000
type Entry = { entry_id: string; retired_at: string | null; member_id: string | null; user_id: string }

export async function adjustPoints({ admin, staff, why }: By, entryId: string, asked: Asked): Promise<Done> {
  const amount = asked.amount
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MOST) throw new Stop('Use a whole number, like 50 or -50.')
  // Made by the screen when it opens, so pressing twice, or again after a slow answer, adds once
  const id = idIn(asked, 'key', 'Close this and try again.')

  const { data, error } = await admin.from('pool_entries')
    .select('entry_id, retired_at, member_id, user_id, pool_members(pool_id, pools(prediction_mode, league_mode))').eq('entry_id', entryId).maybeSingle()
  if (error) throw new Error(`entry: ${error.message}`)
  if (!data) throw new NotFound()
  const entry = data as unknown as Entry & { pool_members: { pool_id: string; pools: { prediction_mode: string; league_mode: string | null } } | null }
  if (entry.retired_at || !entry.pool_members) throw new Stop('This entry isn’t in the pool any more.')
  const { pool_id: poolId, pools: pool } = entry.pool_members
  if (isLms(pool)) throw new Stop('Last Man Standing has no points.')

  const summary = `Adjusted points by ${amount > 0 ? '+' : ''}${amount}`
  return act(admin, { staff, kind: 'adjust_points', summary, why, userId: entry.user_id, poolId, entryId }, async () => {
    const line = await admin.from('point_adjustments').insert({ id, entry_id: entryId, pool_id: poolId, amount, reason: why, created_by: staff.account_id })
    if (line.error?.code === '23505') throw new Stop('That one’s already been added.', 409)
    if (line.error) throw new Error(`adjustment: ${line.error.message}`)
    try {
      await (isLeaguePool(pool) ? addToLeague(admin, poolId, entryId, amount) : addToWorldCup(admin, entryId, why))
    } catch (e) {
      // The total didn't change, so its record can't stay
      const undo = await admin.from('point_adjustments').delete().eq('id', id)
      if (undo.error) console.error('[staff] adjustment left without its points:', id, undo.error.message)
      throw e
    }

    // From here the points are in. What's left can fail without undoing them.
    const but: string[] = []
    const ranked = await (isLeaguePool(pool)
      ? admin.rpc('league_finalize_ranks', { p_pool_id: poolId })
      : admin.rpc('lite_recalc_entry', { p_entry_id: entryId, p_pool_id: poolId }))
    if (ranked.error) {
      console.error('[staff] places after an adjustment:', ranked.error.message)
      but.push('Places update at the next score.')
    }
    try {
      sendQueued(await enqueue(admin, [{ type: 'points_adjusted', userId: entry.user_id, poolId, dedupKey: `points_adjusted:${id}`, payload: { adjustmentId: id } }]))
    } catch (e) {
      console.error('[staff] adjustment notice:', e)
      but.push('They weren’t told.')
    }
    return { done: 'Points adjusted', ...(but.length ? { but: but.join(' ') } : {}) }
  })
}

async function addToWorldCup(admin: SupabaseClient, entryId: string, why: string): Promise<void> {
  // The sum of the records, which is what the leaderboard's own two-minute check compares against
  const { data, error } = await admin.from('point_adjustments').select('amount').eq('entry_id', entryId)
  if (error) throw new Error(`adjustments: ${error.message}`)
  const total = (data as Array<{ amount: number }>).reduce((n, a) => n + a.amount, 0)
  const saved = await admin.from('pool_entries').update({ point_adjustment: total, adjustment_reason: why }).eq('entry_id', entryId)
  if (saved.error) throw new Error(`entry points: ${saved.error.message}`)
}

type Totals = { match_points: number; bonus_points: number; point_adjustment: number }

/** Added only to the totals just read. If a score lands in between, read again. */
async function addToLeague(admin: SupabaseClient, poolId: string, entryId: string, amount: number): Promise<void> {
  for (let turn = 0; turn < 5; turn++) {
    const read = await admin.from('league_entry_totals').select('match_points, bonus_points, point_adjustment').eq('entry_id', entryId).maybeSingle()
    if (read.error) throw new Error(`league totals: ${read.error.message}`)
    if (!read.data) {
      const { error } = await admin.from('league_entry_totals').insert({ entry_id: entryId, pool_id: poolId, point_adjustment: amount, total_points: amount })
      if (!error) return
      if (error.code !== '23505') throw new Error(`league totals: ${error.message}`)
      continue
    }
    const t = read.data as Totals
    const { data, error } = await admin.from('league_entry_totals')
      .update({ point_adjustment: t.point_adjustment + amount, total_points: t.match_points + t.bonus_points + t.point_adjustment + amount })
      .eq('entry_id', entryId).eq('match_points', t.match_points).eq('bonus_points', t.bonus_points).eq('point_adjustment', t.point_adjustment)
      .select('entry_id')
    if (error) throw new Error(`league totals: ${error.message}`)
    if (data.length > 0) return
  }
  throw new Stop('Scores are coming in for this entry. Try again in a minute.', 409)
}
