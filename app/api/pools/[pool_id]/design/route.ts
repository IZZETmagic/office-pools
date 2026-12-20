import { NextRequest, NextResponse } from 'next/server'
import { validateDesignPatch } from '@/lib/pools/design'
import { DESIGN_SELECT, designAccess, logoBase } from '@/lib/pools/designAccess'

// GET   /api/pools/:pool_id/design — the pool's design, for its Customize Design pages.
// PATCH /api/pools/:pool_id/design — save part of it. Body: DesignPatch (lib/pools/design.ts).
//
// Customize Design, step 1. Pool admins (free for now) and super admins. Every value is checked by
// `validateDesignPatch`, then written with the service role — migration 217 refuses the design
// columns to any end-user role, so this route is the only way in for a pool admin.
//
// ⚠ REQUIRES migration 217 (brand_landing_on, brand_show_description). DESIGN_SELECT names both; do
// not deploy this ahead of it — PostgREST answers an unknown column with a 400.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_request: NextRequest, { params }: { params: Promise<{ pool_id: string }> }) {
  const { pool_id } = await params
  const access = await designAccess(pool_id)
  if (!access.ok) return access.response
  return NextResponse.json({ design: access.pool })
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ pool_id: string }> }) {
  const { pool_id } = await params
  const access = await designAccess(pool_id)
  if (!access.ok) return access.response
  const { admin, pool, userId } = access

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ errors: { body: 'Nothing to save.' } }, { status: 400 })
  }

  const base = logoBase()
  const currentLogo = (pool.brand_logo_url as string | null) ?? null
  const result = validateDesignPatch(body, { poolId: pool_id, logoBase: base, currentLogoUrl: currentLogo })
  if (!result.ok) return NextResponse.json({ errors: result.errors }, { status: 400 })
  const update = result.update

  // An address another pool holds. The unique index (pools_brand_slug_unique) is the real guarantee;
  // this gives the admin the sentence instead of a 500.
  if (typeof update.brand_slug === 'string' && update.brand_slug !== pool.brand_slug) {
    const { data: taken } = await admin.from('pools').select('pool_id').eq('brand_slug', update.brand_slug).neq('pool_id', pool_id).maybeSingle()
    if (taken) return NextResponse.json({ errors: { slug: 'Another pool already has this address.' } }, { status: 409 })
  }

  const { data: saved, error } = await admin.from('pools').update(update).eq('pool_id', pool_id).select(DESIGN_SELECT).single()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ errors: { slug: 'Another pool already has this address.' } }, { status: 409 })
    return NextResponse.json({ errors: { body: 'Could not save. Try again.' } }, { status: 500 })
  }

  // A replaced or removed logo this pool uploaded is deleted. One that predates pools/<id>/ (a super
  // admin's upload) is left alone: it may be shared, and it is not this route's to remove.
  if ('brand_logo_url' in update && currentLogo && update.brand_logo_url !== currentLogo && currentLogo.startsWith(`${base}/pools/${pool_id}/`)) {
    await admin.storage.from('pool-logos').remove([currentLogo.slice(base.length + 1)])
  }

  await admin.from('admin_audit_log').insert({
    action: 'update_design',
    performed_by: userId,
    pool_id,
    summary: `Updated the design of "${pool.pool_name as string}"`,
    details: { updated_fields: Object.keys(update), ...update },
  })

  return NextResponse.json({ design: saved })
}
