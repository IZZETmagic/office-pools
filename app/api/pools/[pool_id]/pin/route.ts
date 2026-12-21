import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'

// PUT / DELETE /api/pools/:pool_id/pin — pin a pool to the top of the caller's lists, or unpin it
// (pool order step 3, migration 221). The website (long-press on a phone, ⋯ or right-click on a
// desktop) and the app (long-press) both call this.
//
// ⚠ The member's own pin only: `pool_pins` is service-role only, and this checks the caller is a
// member of the pool before writing. A pin says nothing to anyone else and changes nothing else.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function memberOf(poolId: string) {
  const auth = await requireAuth()
  if (auth.error) return { error: auth.error }
  if (!UUID.test(poolId)) return { error: NextResponse.json({ error: 'Pool not found' }, { status: 404 }) }
  const admin = createAdminClient()
  const userId = auth.data.userData.user_id
  const { data: membership, error } = await admin
    .from('pool_members')
    .select('member_id')
    .eq('pool_id', poolId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) return { error: NextResponse.json({ error: 'Could not check the pool. Try again.' }, { status: 500 }) }
  if (!membership) return { error: NextResponse.json({ error: 'You are not a member of this pool' }, { status: 404 }) }
  return { admin, userId }
}

export async function PUT(_request: NextRequest, { params }: { params: Promise<{ pool_id: string }> }) {
  const { pool_id } = await params
  const who = await memberOf(pool_id)
  if ('error' in who) return who.error
  // Pinning again keeps the first pin's time: order among pins does not use it, and nothing should
  // move because a button was pressed twice.
  const { data, error } = await who.admin
    .from('pool_pins')
    .upsert({ user_id: who.userId, pool_id }, { onConflict: 'user_id,pool_id', ignoreDuplicates: true })
    .select('pinned_at')
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not pin. Try again.' }, { status: 500 })
  let pinnedAt = (data as { pinned_at?: string } | null)?.pinned_at ?? null
  if (!pinnedAt) {
    const { data: row } = await who.admin
      .from('pool_pins')
      .select('pinned_at')
      .eq('user_id', who.userId)
      .eq('pool_id', pool_id)
      .maybeSingle()
    pinnedAt = (row as { pinned_at?: string } | null)?.pinned_at ?? null
  }
  return NextResponse.json({ pinned: true, pinnedAt })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ pool_id: string }> }) {
  const { pool_id } = await params
  const who = await memberOf(pool_id)
  if ('error' in who) return who.error
  const { error } = await who.admin.from('pool_pins').delete().eq('user_id', who.userId).eq('pool_id', pool_id)
  if (error) return NextResponse.json({ error: 'Could not unpin. Try again.' }, { status: 500 })
  return NextResponse.json({ pinned: false, pinnedAt: null })
}
