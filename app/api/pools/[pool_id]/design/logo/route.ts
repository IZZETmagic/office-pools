import { NextRequest, NextResponse } from 'next/server'
import { LOGO_MAX_BYTES, LOGO_TYPES, logoFolder, sniffImageType } from '@/lib/pools/design'
import { designAccess, logoBase } from '@/lib/pools/designAccess'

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

  let file: File | null = null
  try {
    file = (await request.formData()).get('file') as File | null
  } catch {
    file = null
  }
  if (!file || typeof file === 'string') return NextResponse.json({ error: 'No picture.' }, { status: 400 })
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return NextResponse.json({ error: 'PNG, JPG or WebP.' }, { status: 400 })
  if (file.size > LOGO_MAX_BYTES) return NextResponse.json({ error: 'Up to 2 MB.' }, { status: 400 })

  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = sniffImageType(bytes)
  if (!type || type !== file.type) return NextResponse.json({ error: 'PNG, JPG or WebP.' }, { status: 400 })

  const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1]
  const path = `${logoFolder(pool_id)}logo-${Date.now()}.${ext}`
  const { error } = await access.admin.storage
    .from('pool-logos')
    .upload(path, Buffer.from(bytes), { contentType: type, upsert: false })
  if (error) return NextResponse.json({ error: 'Upload failed. Try again.' }, { status: 500 })

  return NextResponse.json({ url: `${logoBase()}/${path}` })
}
