import { NextRequest, NextResponse } from 'next/server'
import { refuseWithoutJobKey } from '@/lib/jobKey'
import { createAdminClient } from '@/lib/supabase/server'
import { crewNoticesEnabled, runCrewNotices } from '@/lib/crews/notify'
import { cronJob } from '@/lib/errors/report'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Crew seat notices, the one reminder, and any invite the moment of adding didn't send (156) —
// lib/crews/notify.runCrewNotices. Meant to run every ~15 minutes from pg_cron, like the league
// outbox; NOT YET SCHEDULED — that, and turning `crew_notices_enabled` on, are ship steps (wording
// approved by Ryan 2026-10-02).
//
// Auth: Bearer <CRON_SECRET> only.
async function handle(request: NextRequest) {
  const refused = refuseWithoutJobKey(request)
  if (refused) return refused
  const admin = createAdminClient()
  if (!(await crewNoticesEnabled(admin))) {
    return NextResponse.json({ ok: true, skipped: true, reason: 'crew_notices_enabled is not true' })
  }
  const result = await runCrewNotices(admin, Date.now())
  return NextResponse.json({ ok: true, ...result })
}

export const GET = cronJob('crew-notices', handle)
export const POST = GET
