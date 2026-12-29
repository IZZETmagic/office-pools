import { NextRequest, NextResponse } from 'next/server'
import { designAccess } from '@/lib/pools/designAccess'
import { uploadLogo } from '@/lib/pools/saveDesign'

// POST /api/pools/:pool_id/design/logo — upload a logo or picture for the pool (multipart, `file`).
//
// Customize Design, step 1. Same rules as Super Admin's upload (PNG, JPEG or WebP, up to 2 MB), but the
// file goes under `pools/<pool_id>/` with a fresh name, never overwriting. It does NOT change the
// pool: the page shows the new picture in its preview, and Save sends the returned URL to PATCH
// /design, which only accepts URLs under this pool's folder and deletes the one it replaces.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ pool_id: string }> }) {
  const { pool_id } = await params
  const access = await designAccess(pool_id)
  if (!access.ok) return access.response

  const file = await request.formData().then((f) => f.get('file'), () => null)
  const done = await uploadLogo(access.admin, pool_id, file)
  if ('error' in done) return NextResponse.json({ error: done.error }, { status: done.status })
  return NextResponse.json(done)
}
