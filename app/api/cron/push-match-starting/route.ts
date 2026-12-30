import { NextRequest, NextResponse } from 'next/server'
import { refuseWithoutJobKey } from '@/lib/jobKey'
import { withPerfLogging } from '@/lib/api-perf'
import { fireMatchStartingPushes } from '@/lib/push/time-based'

// =============================================================
// GET /api/cron/push-match-starting
//
// Every-30-min Supabase cron. Pushes "kicks off in Xh" to users in any
// pool that uses a tournament with an imminent kickoff (T+60-90 min window).
//
// Category: PREDICTIONS.
// =============================================================

async function handle(request: NextRequest) {
  const refused = refuseWithoutJobKey(request)
  if (refused) return refused

  const result = await fireMatchStartingPushes()
  return NextResponse.json({ ok: true, ...result })
}

export const GET = withPerfLogging('/api/cron/push-match-starting', handle)
export const POST = withPerfLogging('/api/cron/push-match-starting', handle)
