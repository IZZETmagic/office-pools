// What members are told when an admin turns Showdown chips on or off.
//
// Queued by the route that turns the switch (/api/pools/:id/chips), so a notice exists only if the switch
// moved, and sent by the notification outbox: once, retried if a send fails. Written at SEND time from the pool
// as it is then, so chips turned off since are not announced as starting, and somebody who has left is not told.
//
// Turning chips on in a pool that is already running changes its rules, and a rule change is announced
// (Decision 6). A pool created with chips changes nobody's rules, so it queues nothing.

import type { SupabaseClient } from '@supabase/supabase-js'

import { chipsOffTemplate, chipsOnTemplate } from '@/lib/email/templates'
import { enqueue, type Composed, type Composer, type OutboxRow } from '@/lib/notifications/outbox'

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL || 'https://sportpool.io'

type Pool = {
  pool_id: string
  pool_name: string
  archived_at: string | null
  league_chips_from: number | null
  league_chips_set_at: string | null
  season: { matchweek_count: number } | { matchweek_count: number }[] | null
}

/** Queue the news for every member but the admin. `setAt` is the moment of the change, so each change is its own. */
export async function queueChipsNotice(
  admin: SupabaseClient,
  a: { poolId: string; actorId: string; on: boolean; setAt: string },
): Promise<number[]> {
  const { data, error } = await admin.from('pool_members').select('user_id').eq('pool_id', a.poolId).neq('user_id', a.actorId)
  if (error) throw new Error(`pool_members: ${error.message}`)
  const type = a.on ? 'chips_on' as const : 'chips_off' as const
  return enqueue(admin, ((data ?? []) as Array<{ user_id: string }>).map(({ user_id }) => ({
    type,
    userId: user_id,
    poolId: a.poolId,
    dedupKey: `${type}:${a.poolId}:${a.setAt}:${user_id}`,
    // Its 48 hours count from the change, not from the queueing: an old one queued again reaches nobody.
    eventAt: a.setAt,
    payload: { setAt: a.setAt },
  })))
}

const composer = (on: boolean): Composer => async (admin: SupabaseClient, rows: OutboxRow[]) => {
  const poolIds = [...new Set(rows.map((r) => r.pool_id).filter((p): p is string => !!p))]
  const userIds = [...new Set(rows.map((r) => r.user_id).filter((u): u is string => !!u))]
  const [pools, members, users] = await Promise.all([
    admin.from('pools')
      .select('pool_id, pool_name, archived_at, league_chips_from, league_chips_set_at, season:league_seasons(matchweek_count)')
      .in('pool_id', poolIds),
    admin.from('pool_members').select('pool_id, user_id').in('pool_id', poolIds).in('user_id', userIds),
    admin.from('users').select('user_id, full_name, username').in('user_id', userIds),
  ])
  // A failed read is thrown, so the outbox tries again. It must never read as "they left".
  for (const r of [pools, members, users]) if (r.error) throw new Error(r.error.message)
  const poolById = new Map(((pools.data ?? []) as unknown as Pool[]).map((p) => [p.pool_id, p]))
  const inPool = new Set(((members.data ?? []) as Array<{ pool_id: string; user_id: string }>).map((m) => `${m.pool_id}:${m.user_id}`))
  const names = new Map(((users.data ?? []) as Array<{ user_id: string; full_name: string | null; username: string | null }>)
    .map((u) => [u.user_id, u.full_name || u.username]))

  return new Map(rows.map((row): [number, Composed] => {
    const pool = row.pool_id ? poolById.get(row.pool_id) : undefined
    if (!pool || !row.user_id) return [row.outbox_id, { skip: 'not_found' }]
    // Another change since, or none of this member's business any more.
    const same = Date.parse(pool.league_chips_set_at ?? '') === Date.parse(String(row.payload.setAt))
    if (!same || (pool.league_chips_from !== null) !== on || pool.archived_at || !inPool.has(`${pool.pool_id}:${row.user_id}`)) {
      return [row.outbox_id, { skip: 'no_longer_true' }]
    }
    const to = { userName: names.get(row.user_id) || 'there', poolName: pool.pool_name, poolUrl: `${appUrl()}/pools/${pool.pool_id}` }
    const from = pool.league_chips_from
    const season = Array.isArray(pool.season) ? pool.season[0] : pool.season
    const email = from === null ? chipsOffTemplate(to) : chipsOnTemplate({ ...to, matchweek: from, lastMatchweek: season?.matchweek_count ?? null })
    return [row.outbox_id, {
      emails: [{ key: on ? 'chips_on' : 'chips_off', ...email, tags: [{ name: 'category', value: on ? 'chips_on' : 'chips_off' }] }],
      push: from === null
        ? { title: 'Chips are off', body: `${pool.pool_name}: duels stay as they were.`, data: { type: 'chips_off', pool_id: pool.pool_id } }
        : { title: `Chips start at Matchweek ${from}`, body: `${pool.pool_name}: three to play on your duels.`, data: { type: 'chips_on', pool_id: pool.pool_id } },
    }]
  }))
}

export const composeChipsOn = composer(true)
export const composeChipsOff = composer(false)
