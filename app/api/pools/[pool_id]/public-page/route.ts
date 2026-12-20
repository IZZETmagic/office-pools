import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'

// POST /api/pools/[pool_id]/public-page  { hide: boolean }
// The answer to Activity → Needs you → "This pool has a public page" (Customize Design, 218).
//   hide: true   Show my initials — turns on the member's own switch (every public page)
//   hide: false  Keep my name — changes nothing but the answer
// Either way the card goes: pool_members.public_page_seen_at is stamped. Service role, because no
// end user may write that column (151 keeps members off it; 219 keeps pool admins off it too); the
// caller's own membership row is the only one touched, and only the caller's own users row.
export async function POST(request: NextRequest, { params }: { params: Promise<{ pool_id: string }> }) {
  const { pool_id } = await params
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { userData } = auth.data
  const body = (await request.json().catch(() => null)) as { hide?: unknown } | null
  if (!body || typeof body.hide !== 'boolean') {
    return NextResponse.json({ error: 'Say whether to hide your name.' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: member, error } = await admin
    .from('pool_members')
    .update({ public_page_seen_at: new Date().toISOString() })
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .select('member_id')
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 })
  if (!member) return NextResponse.json({ error: 'You aren’t in this pool.' }, { status: 404 })

  if (body.hide) {
    const { error: e2 } = await admin.from('users').update({ hide_name_on_public_pages: true }).eq('user_id', userData.user_id)
    if (e2) return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, hide: body.hide })
}
