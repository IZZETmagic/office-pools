import { NextResponse } from 'next/server'

import { requireAuth } from '@/lib/auth'
import { withPerfLogging } from '@/lib/api-perf'
import { readRoomTrophies } from '@/lib/league/readTrophies'
import type { RoomTrophy } from '@/lib/league/trophies'
import { createAdminClient } from '@/lib/supabase/server'

// =============================================================
// GET /api/me/trophies: your league trophies, for the app's Trophy Room and Profile
// =============================================================
// The website reads the same thing on the server (`readTrophyRoom`). The World Cup badges are not here:
// the app reads those itself (mobile/lib/useTrophies.ts).
//
// ⚠ No id in the path, so there is nobody else to ask for: the subject is always the caller.
// =============================================================

export const dynamic = 'force-dynamic'

export type MyTrophiesResponse = { trophies: RoomTrophy[] }

async function handler() {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  try {
    const trophies = await readRoomTrophies(createAdminClient(), auth.data.userData.user_id)
    return NextResponse.json({ trophies } satisfies MyTrophiesResponse)
  } catch (e) {
    console.error('[me/trophies]', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'Could not read your trophies' }, { status: 500 })
  }
}

export const GET = withPerfLogging('/api/me/trophies', handler)
