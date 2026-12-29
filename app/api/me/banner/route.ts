import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { currentBanner, markBanner } from '@/lib/banner/current'
import { createAdminClient } from '@/lib/supabase/server'

const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } }
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

// GET  — the banner at the top of Home, or null. The app asks; the website reads it with the page.
// POST — { id, closed? }  this member saw it, or closed it.
export async function GET() {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  return NextResponse.json({ banner: await currentBanner(createAdminClient(), auth.data.userData.user_id) }, PRIVATE)
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const body = (await request.json().catch(() => null)) as { id?: unknown; closed?: unknown } | null
  if (typeof body?.id !== 'string' || !UUID.test(body.id)) return NextResponse.json({ error: 'No banner' }, { status: 400 })
  try {
    await markBanner(createAdminClient(), auth.data.userData.user_id, body.id, body.closed === true)
    return NextResponse.json({ ok: true }, PRIVATE)
  } catch (e) {
    console.error('[banner]', e)
    return NextResponse.json({ error: 'That didn’t save' }, { status: 500 })
  }
}
