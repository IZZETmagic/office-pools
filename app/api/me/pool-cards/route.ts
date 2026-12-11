import { NextResponse } from 'next/server'

import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { withPerfLogging } from '@/lib/api-perf'
import { readAppPoolCards } from '@/lib/pools/appCards'

// =============================================================
// GET /api/me/pool-cards — the app's Home and Pools cards
// =============================================================
// Item 9, step 5. The same card read as the website's Home and Pools
// (`readPoolCards`, lib/pools/cardRead.ts), so the same pool shows the same
// points, rank, level and progress on the phone and on the website. See
// lib/pools/appCards.ts for what the app adds on top.
//
// One request where the app made a dozen or more from the phone, each a round
// trip to us-east-1: the membership read, two roll-ups, every pick row, three
// bracket tables, the rounds, an unread count per pool, and the home-scoring
// route.
//
// ## ⚠ NO ID IN THE PATH, SO NOTHING TO GUARD
//
// The member is resolved from the session. The service role inside the card
// read only ever sees pool and entry ids that came out of this member's own
// membership read, which runs on their own client.
//
// ## ⚠ SHIPS BEFORE THE APP UPDATE THAT CALLS IT
//
// App builds from before step 5 call `/api/users/:id/home-scoring` and read
// the rest from Supabase directly. That route stays until none are in use.
// =============================================================

export const dynamic = 'force-dynamic'

async function handler() {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  try {
    const body = await readAppPoolCards(supabase, createAdminClient(), userData.user_id)
    return NextResponse.json(body)
  } catch (e) {
    console.error('[me/pool-cards] —', e instanceof Error ? e.message : String(e))
    return NextResponse.json({ error: 'Could not read your pools' }, { status: 500 })
  }
}

export const GET = withPerfLogging('/api/me/pool-cards', handler)
