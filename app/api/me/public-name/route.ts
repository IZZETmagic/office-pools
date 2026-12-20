import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'

// GET / PUT /api/me/public-name — the member's "Hide my name on public pages" switch (Customize
// Design, 218): initials instead of their name on pool landing pages and TV boards. Profile →
// Account on the website and in the app. The member's own row only.
export async function GET() {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { data, error } = await createAdminClient()
    .from('users')
    .select('hide_name_on_public_pages')
    .eq('user_id', auth.data.userData.user_id)
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not read the setting.' }, { status: 500 })
  return NextResponse.json({ hide: !!(data as { hide_name_on_public_pages?: boolean } | null)?.hide_name_on_public_pages })
}

export async function PUT(request: NextRequest) {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const body = (await request.json().catch(() => null)) as { hide?: unknown } | null
  if (!body || typeof body.hide !== 'boolean') return NextResponse.json({ error: 'Say whether to hide your name.' }, { status: 400 })
  const { error } = await createAdminClient()
    .from('users')
    .update({ hide_name_on_public_pages: body.hide })
    .eq('user_id', auth.data.userData.user_id)
  if (error) return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 })
  return NextResponse.json({ hide: body.hide })
}
