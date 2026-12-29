import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { enqueue } from '@/lib/notifications/outbox'
import { sendQueued } from '@/lib/notifications/sendQueued'

// =============================================================
// Adjusting an entry's points: the one way, for a pool's admin and for staff
// =============================================================
// ⚠ TWO PLACES, ONE PER ENGINE. League pools read `league_entry_totals.point_adjustment`, which every
// re-score keeps. World Cup pools read `pool_entries.point_adjustment`, which league scoring never
// looks at. Until 2026-12-28 the website and the app wrote the World Cup one in every pool, so a
// league adjustment told the member about points that never appeared. Migration 228 refuses that
// write in a league pool, for the app builds that still make it.
//
// `findAdjustable` says whether it can be done and changes nothing, so staff can log in between.
// =============================================================

const MOST = 10_000
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Why it can't be done, in words for the person who asked. */
export class CantAdjust extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) {
    super(message)
  }
}

export type Adjustable = { entryId: string; userId: string; poolId: string; league: boolean; amount: number; id: string }

/** `id` is made by the screen when it opens, so pressing twice, or again after a slow answer, adds once. */
export async function findAdjustable(admin: SupabaseClient, entryId: string, asked: { amount: unknown; id: unknown }): Promise<Adjustable> {
  const { amount, id } = asked
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount === 0) throw new CantAdjust('Use a whole number, like 50 or -50.')
  if (Math.abs(amount) > MOST) throw new CantAdjust('10,000 points is the most at once.')
  if (typeof id !== 'string' || !UUID.test(id)) throw new CantAdjust('Close this and try again.')

  const { data, error } = await admin.from('pool_entries')
    .select('entry_id, retired_at, user_id, pool_members(pool_id, pools(prediction_mode, league_mode))').eq('entry_id', entryId).maybeSingle()
  if (error) throw new Error(`entry: ${error.message}`)
  if (!data) throw new CantAdjust('Entry not found.', 404)
  const entry = data as unknown as {
    retired_at: string | null; user_id: string
    pool_members: { pool_id: string; pools: { prediction_mode: string; league_mode: string | null } } | null
  }
  if (entry.retired_at || !entry.pool_members) throw new CantAdjust('This entry isn’t in the pool any more.')
  const { pool_id: poolId, pools: pool } = entry.pool_members
  if (pool.league_mode === 'last_man_standing') throw new CantAdjust('Last Man Standing has no points.')
  return { entryId, userId: entry.user_id, poolId, league: pool.prediction_mode === 'league_pickem', amount, id }
}

/** Adds the points, re-ranks and tells the member. Returns the parts that didn't happen, in words. */
export async function addPoints(admin: SupabaseClient, to: Adjustable, said: { reason: string; by: string }): Promise<string[]> {
  const { entryId, poolId, amount, id, league } = to
  const line = await admin.from('point_adjustments').insert({ id, entry_id: entryId, pool_id: poolId, amount, reason: said.reason, created_by: said.by })
  if (line.error?.code === '23505') throw new CantAdjust('That one’s already been added.', 409)
  if (line.error) throw new Error(`adjustment: ${line.error.message}`)
  try {
    await (league ? addToLeague(admin, poolId, entryId, amount) : addToWorldCup(admin, entryId, said.reason))
  } catch (e) {
    // The total didn't change, so its record can't stay
    const undo = await admin.from('point_adjustments').delete().eq('id', id)
    if (undo.error) console.error('[adjust-points] record left without its points:', id, undo.error.message)
    throw e
  }

  // From here the points are in. What's left can fail without undoing them.
  const but: string[] = []
  const ranked = await (league
    ? admin.rpc('league_finalize_ranks', { p_pool_id: poolId })
    : admin.rpc('lite_recalc_entry', { p_entry_id: entryId, p_pool_id: poolId }))
  if (ranked.error) {
    console.error('[adjust-points] places:', ranked.error.message)
    but.push('Places update at the next score.')
  }
  try {
    sendQueued(await enqueue(admin, [{ type: 'points_adjusted', userId: to.userId, poolId, dedupKey: `points_adjusted:${id}`, payload: { adjustmentId: id } }]))
  } catch (e) {
    console.error('[adjust-points] notice:', e)
    but.push('They weren’t told.')
  }
  return but
}

async function addToWorldCup(admin: SupabaseClient, entryId: string, reason: string): Promise<void> {
  // The sum of the records, which is what the leaderboard's own two-minute check compares against
  const { data, error } = await admin.from('point_adjustments').select('amount').eq('entry_id', entryId)
  if (error) throw new Error(`adjustments: ${error.message}`)
  const total = (data as Array<{ amount: number }>).reduce((n, a) => n + a.amount, 0)
  const saved = await admin.from('pool_entries').update({ point_adjustment: total, adjustment_reason: reason }).eq('entry_id', entryId)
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
  throw new CantAdjust('Scores are coming in for this entry. Try again in a minute.', 409)
}
