// =============================================================
// GET /api/pools/[pool_id]/lms/history — every finished round, slim
// =============================================================
// The season wall's earlier rounds (Ryan, 2026-12-23, option B). Asked for only when a member scrolls
// back past the current round; the round itself still comes from `/lms`. See lib/league/lmsHistory.ts.
//
// ⚠ `?through=N` (the newest finished round the caller knows of, from `past_rounds`) is only a cache key:
// a finished round never changes, so the same URL may be kept for an hour; a round closing changes N.
// =============================================================

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ pool_id: string }> },
) {
  const { pool_id } = await params
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  const { data: membership } = await supabase
    .from('pool_members')
    .select('member_id')
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .single()
  if (!membership) return NextResponse.json({ error: 'Not a member of this pool' }, { status: 403 })

  const { data: pool } = await supabase
    .from('pools')
    .select('pool_id, league_season_id, league_mode')
    .eq('pool_id', pool_id)
    .single()
  if (!pool?.league_season_id) return NextResponse.json({ error: 'Not a league pool' }, { status: 404 })
  if (pool.league_mode !== 'last_man_standing') {
    return NextResponse.json({ error: 'Not a Last Man Standing pool' }, { status: 404 })
  }

  // Today's entries, exactly as `/lms` builds its rows: admin for the roster (members can't read each
  // other's entries), retired entries left out (migration 134).
  const { createAdminClient } = await import('@/lib/supabase/server')
  const admin = createAdminClient()
  const { data: memberRows, error: memberErr } = await admin.from('pool_members').select('member_id').eq('pool_id', pool_id)
  if (memberErr) return NextResponse.json({ error: `members: ${memberErr.message}` }, { status: 502 })
  const memberIds = (memberRows ?? []).map((m) => m.member_id)
  const { data: entryRows, error: entryErr } = await admin
    .from('pool_entries')
    .select('entry_id')
    .in('member_id', memberIds.length > 0 ? memberIds : ['00000000-0000-0000-0000-000000000000'])
    .is('retired_at', null)
    .order('entry_id')
  if (entryErr) return NextResponse.json({ error: `entries: ${entryErr.message}` }, { status: 502 })

  const { readSeasonClubs } = await import('@/lib/league/table')
  const { readLmsHistory } = await import('@/lib/league/lmsHistory')
  const clubsRes = await readSeasonClubs(supabase, pool.league_season_id as string)
  if (clubsRes.error) return NextResponse.json({ error: `clubs: ${clubsRes.error}` }, { status: 502 })

  // The member's own client: migration 086's policies decide which picks come back.
  const { history, error } = await readLmsHistory(
    supabase,
    pool_id,
    (entryRows ?? []).map((e) => e.entry_id as string),
    clubsRes.clubs,
  )
  if (error || !history) return NextResponse.json({ error: error ?? 'No history' }, { status: 502 })

  return NextResponse.json(history, { headers: { 'Cache-Control': 'private, max-age=3600' } })
}
