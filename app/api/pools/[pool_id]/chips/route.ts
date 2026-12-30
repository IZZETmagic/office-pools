import type { SupabaseClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

import { withPerfLogging } from '@/lib/api-perf'
import { requireAuth } from '@/lib/auth'
import type { ChipsSwitch } from '@/lib/league/duelChips'
import { sendQueued } from '@/lib/notifications/sendQueued'
import { invalidatePoolCache } from '@/lib/poolData'
import { queueChipsNotice } from '@/lib/pools/chipsNotice'
import { createAdminClient } from '@/lib/supabase/server'

// /api/pools/:pool_id/chips — an admin's switch for Showdown chips. GET reads it, PATCH {on} turns it.
// (Playing a chip is /duel-chips.)
//
// The database holds every rule (`league_set_pool_chips`, migration 239). This proves who is asking, then tells
// the members. ⚠ They are told from here, not from the page: a page can be closed before it gets round to it.
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ pool_id: string }> }

type Asking = { refused: NextResponse } | { admin: SupabaseClient; userId: string }

async function asAdmin(poolId: string): Promise<Asking> {
  const auth = await requireAuth()
  if (auth.error) return { refused: auth.error }
  const userId = auth.data.userData.user_id
  const admin = createAdminClient()
  const { data } = await admin.from('pool_members').select('role').eq('pool_id', poolId).eq('user_id', userId).maybeSingle()
  if ((data as { role: string } | null)?.role !== 'admin') {
    return { refused: NextResponse.json({ error: 'Admin access required' }, { status: 403 }) }
  }
  return { admin, userId }
}

/** Null when it cannot be read, which is not the same as off. */
async function readSwitch(admin: SupabaseClient, poolId: string): Promise<ChipsSwitch | null> {
  const { data, error } = await admin.rpc('league_pool_chips', { p_pool_id: poolId })
  if (error) console.error(`[pools/chips] pool ${poolId}:`, error.message)
  return error ? null : (data as ChipsSwitch)
}

async function handleGET(_req: NextRequest, { params }: Params) {
  const { pool_id } = await params
  const who = await asAdmin(pool_id)
  if ('refused' in who) return who.refused
  const chips = await readSwitch(who.admin, pool_id)
  return chips ? NextResponse.json(chips) : NextResponse.json({ error: 'Could not read the chips switch' }, { status: 500 })
}

async function handlePATCH(req: NextRequest, { params }: Params) {
  const { pool_id } = await params
  const who = await asAdmin(pool_id)
  if ('refused' in who) return who.refused

  const body = (await req.json().catch(() => null)) as { on?: unknown } | null
  if (typeof body?.on !== 'boolean') return NextResponse.json({ error: 'on must be true or false' }, { status: 400 })
  const on = body.on

  const { data, error } = await who.admin.rpc('league_set_pool_chips', { p_pool_id: pool_id, p_on: on, p_user_id: who.userId })
  if (error) {
    console.error(`[pools/chips] pool ${pool_id} could not be set:`, error.message)
    return NextResponse.json({ error: 'Could not change chips' }, { status: 500 })
  }
  const answer = data as
    | { ok: true; changed: boolean; set_at: string | null; set_by: string | null }
    | { ok: false; reason: string }

  if (answer.ok && answer.changed) invalidatePoolCache(pool_id)
  let told = true
  // ⚠ ALSO WHEN NOTHING CHANGED: the first answer may have been lost, or its notice may have failed, and pressing
  // again is how an admin finishes the job. The queue drops whoever already has this change's notice. No date and
  // no admin means chips came with the pool, or that admin's account is gone: there is nothing to tell.
  if (answer.ok && answer.set_at && answer.set_by) {
    try {
      sendQueued(await queueChipsNotice(who.admin, { poolId: pool_id, actorId: answer.set_by, on, setAt: answer.set_at }))
    } catch (err) {
      // The switch moved; only the news of it failed. Said, not undone.
      console.error(`[pools/chips] pool ${pool_id}: members could not be told:`, err)
      told = false
    }
  }

  const chips = await readSwitch(who.admin, pool_id)
  if (!answer.ok) return NextResponse.json({ ok: false, reason: answer.reason, chips }, { status: 409 })
  return NextResponse.json({ ok: true, told, chips })
}

export const GET = withPerfLogging('pools/chips', handleGET)
export const PATCH = withPerfLogging('pools/chips', handlePATCH)
