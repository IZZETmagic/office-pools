import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { addPoints, CantAdjust, findAdjustable } from '@/lib/pools/adjustPoints'
import { createAdminClient } from '@/lib/supabase/server'

// =============================================================
// POST /api/pools/:pool_id/entries/:entry_id/adjust   { amount, reason, key }
// =============================================================
// A pool's admin adjusts one entry's points: ONE request that records it, changes the total, re-ranks
// and tells the member. The website and the app used to make those writes themselves, always to the
// World Cup's column, so nothing moved in a league pool (2026-12-28).
// =============================================================

const REASON_MAX = 500

export async function POST(request: NextRequest, { params }: { params: Promise<{ pool_id: string; entry_id: string }> }) {
  const { pool_id, entry_id } = await params
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { userData } = auth.data
  const admin = createAdminClient()

  const { data: caller, error } = await admin.from('pool_members').select('role').eq('pool_id', pool_id).eq('user_id', userData.user_id).maybeSingle()
  if (error) return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  // A super admin opens any pool as its admin (`isAdmin` in the pool's page.tsx)
  if (caller?.role !== 'admin' && !userData.is_super_admin) return NextResponse.json({ error: 'Admin access required' }, { status: 403 })

  const body = ((await request.json().catch(() => null)) ?? {}) as { amount?: unknown; reason?: unknown; key?: unknown }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!reason) return NextResponse.json({ error: 'A reason is required.' }, { status: 400 })
  if (reason.length > REASON_MAX) return NextResponse.json({ error: `Keep the reason under ${REASON_MAX} characters.` }, { status: 400 })

  try {
    const to = await findAdjustable(admin, entry_id, { amount: body.amount, id: body.key })
    // Being the admin of one pool is no reason to touch another's entries
    if (to.poolId !== pool_id) return NextResponse.json({ error: 'Entry not found.' }, { status: 404 })
    const but = await addPoints(admin, to, { reason, by: userData.user_id })
    return NextResponse.json({ adjusted: true, but: but.length ? but.join(' ') : null })
  } catch (e) {
    if (e instanceof CantAdjust) return NextResponse.json({ error: e.message }, { status: e.status })
    console.error('[adjust-points]', e)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
