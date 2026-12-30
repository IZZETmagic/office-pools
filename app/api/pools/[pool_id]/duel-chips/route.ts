import type { SupabaseClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

import { withPerfLogging } from '@/lib/api-perf'
import { requireAuth } from '@/lib/auth'
import type { ChipKey } from '@/lib/league/duelChips'
import { readDuelChips } from '@/lib/league/readDuelChips'
import { createAdminClient } from '@/lib/supabase/server'

// /api/pools/:pool_id/duel-chips — a Showdown pool's chips. GET reads them, POST plays one.
//
// The database holds every rule (`league_play_duel_chip`, migration 238). This proves who is asking and hands
// the answer back, always with the chips as they stand now, so a screen that was out of date is put right by
// being told no.
//
// ⚠ THE READ RUNS ON THE MEMBER'S OWN CLIENT, so a sealed week's chips are not in it. A week that is revealed
// but whose walk-out they have not watched IS in it: every screen asks `chipsVisible` before drawing one.
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ pool_id: string }> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
const isChip = (v: unknown): v is ChipKey => v === 'stakes' || v === 'room' || v === 'call'

type Asking = { refused: NextResponse } | { supabase: SupabaseClient; userId: string }

async function asMember(poolId: string): Promise<Asking> {
  const auth = await requireAuth()
  if (auth.error) return { refused: auth.error }
  const { supabase, userData } = auth.data
  const { data: membership } = await supabase
    .from('pool_members')
    .select('member_id')
    .eq('pool_id', poolId)
    .eq('user_id', userData.user_id)
    .maybeSingle()
  if (!membership) return { refused: NextResponse.json({ error: 'Not a member of this pool' }, { status: 403 }) }
  return { supabase, userId: userData.user_id }
}

async function handleGET(_req: NextRequest, { params }: Params) {
  const { pool_id } = await params
  const who = await asMember(pool_id)
  if ('refused' in who) return who.refused

  const { chips, error } = await readDuelChips(who.supabase, pool_id)
  if (error) {
    console.error(`[pools/duel-chips] pool ${pool_id}:`, error)
    return NextResponse.json({ error: 'Could not read the chips' }, { status: 500 })
  }
  return NextResponse.json(chips)
}

async function handlePOST(req: NextRequest, { params }: Params) {
  const { pool_id } = await params
  const who = await asMember(pool_id)
  if ('refused' in who) return who.refused

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const match = body?.fixtureNumber ?? null
  if (!body || !isId(body.duelId) || !isId(body.entryId) || !isChip(body.chip)
      || (match !== null && !Number.isInteger(match))) {
    return NextResponse.json({ error: 'duelId, entryId and chip required' }, { status: 400 })
  }

  // ⚠ The person is whoever is signed in. The function checks that the entry is theirs.
  const { data, error } = await createAdminClient().rpc('league_play_duel_chip', {
    p_duel_id: body.duelId,
    p_entry_id: body.entryId,
    p_user_id: who.userId,
    p_chip: body.chip,
    p_fixture_number: match,
  })
  if (error) {
    console.error(`[pools/duel-chips] pool ${pool_id} could not play:`, error.message)
    return NextResponse.json({ error: 'Could not play the chip' }, { status: 500 })
  }
  const answer = data as { ok: boolean; reason?: string }

  // ⚠ NULL when the list cannot be read back, never an empty one: the chip was still played (or refused), and
  // the screen keeps what it has until its next read.
  const after = await readDuelChips(who.supabase, pool_id)
  if (after.error) console.error(`[pools/duel-chips] pool ${pool_id} after playing:`, after.error)
  const chips = after.error ? null : after.chips

  if (answer.ok) return NextResponse.json({ ok: true, chips })
  return NextResponse.json(
    { ok: false, reason: answer.reason, chips },
    { status: answer.reason === 'not_your_entry' ? 403 : 409 },
  )
}

export const GET = withPerfLogging('pools/duel-chips', handleGET)
export const POST = withPerfLogging('pools/duel-chips', handlePOST)
