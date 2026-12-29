import { createAdminClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { withPerfLogging } from '@/lib/api-perf'
import { deleteAccount } from '@/lib/account/deleteAccount'

// A member deletes their own account. What goes, and in what order, is lib/account/deleteAccount.ts.
async function handleDELETE() {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, user, userData } = auth.data

  const gone = await deleteAccount(createAdminClient(), { userId: userData.user_id, authUserId: user.id, authEmail: user.email })
  if (!gone.ok) {
    return NextResponse.json({ error: gone.error, ...(gone.ownedPools ? { ownedPools: gone.ownedPools } : {}) }, { status: gone.status })
  }

  // Sign out to clear cookies
  await supabase.auth.signOut()

  return NextResponse.json({ deleted: true })
}

export const DELETE = withPerfLogging('/api/account/delete', handleDELETE)
