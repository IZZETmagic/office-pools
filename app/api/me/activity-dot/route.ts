import { NextResponse } from 'next/server'

import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { withPerfLogging } from '@/lib/api-perf'
import { readActivityDot } from '@/lib/activity/readActivityDot'

// =============================================================
// GET /api/me/activity-dot — should the Activity link carry a dot?
// =============================================================
// Yes or no, for the signed-in member only (Decision 19, 2026-12-14). The rule is in
// lib/activity/dotRule.ts; the read in lib/activity/readActivityDot.ts uses the Activity page's own
// Needs-you readers. The client asks at most once a minute per open tab
// (lib/activity/useActivityDot.ts), so this is not called per page view.
//
// A failure answers "no dot" rather than an error: the dot is a pointer, and Activity itself still
// shows everything.

async function handler() {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { userData } = auth.data

  let dot = false
  try {
    dot = await readActivityDot(createAdminClient(), userData.user_id, Date.now())
  } catch (err) {
    console.error('[activity-dot] read failed', err)
  }
  return NextResponse.json({ dot }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export const GET = withPerfLogging('/api/me/activity-dot', handler)
