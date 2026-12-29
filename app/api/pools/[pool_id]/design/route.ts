import { NextRequest, NextResponse } from 'next/server'
import { canEditLanding } from '@/lib/pools/design'
import { designAccess } from '@/lib/pools/designAccess'
import { checkAddress, saveDesign } from '@/lib/pools/saveDesign'

// GET   /api/pools/:pool_id/design — the pool's design, for its Customize Design pages, and whether
//       this viewer may edit its landing page (`landingAllowed` — the app hides that part without it).
//       ?slug=x — is that web address free for this pool? { available, error? }
// PATCH /api/pools/:pool_id/design — save part of it. Body: DesignPatch (lib/pools/design.ts).
//
// Landing pages: `canEditLanding` decides who may turn a page on or set its address, prizes or
// description. Open to pool admins since 2026-12-20 (steps 7–9 live); a save from anyone else is refused.
//
// Customize Design, step 1. Pool admins (free for now) and super admins. Every value is checked by
// `validateDesignPatch`, then written with the service role — migration 217 refuses the design
// columns to any end-user role, so this route is the only way in for a pool admin.
//
// ⚠ REQUIRES migration 217 (brand_landing_on, brand_show_description). DESIGN_SELECT names both; do
// not deploy this ahead of it — PostgREST answers an unknown column with a 400.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, { params }: { params: Promise<{ pool_id: string }> }) {
  const { pool_id } = await params
  const access = await designAccess(pool_id)
  if (!access.ok) return access.response

  const asked = request.nextUrl.searchParams.get('slug')
  if (asked !== null) {
    if (!canEditLanding({ isSuperAdmin: access.isSuperAdmin })) {
      return NextResponse.json({ error: 'Landing pages aren’t open yet.' }, { status: 403 })
    }
    return NextResponse.json(await checkAddress(access.admin, pool_id, asked))
  }

  return NextResponse.json({ design: access.pool, landingAllowed: canEditLanding({ isSuperAdmin: access.isSuperAdmin }) })
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ pool_id: string }> }) {
  const { pool_id } = await params
  const access = await designAccess(pool_id)
  if (!access.ok) return access.response
  const { admin, pool, userId, isSuperAdmin } = access

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ errors: { body: 'Nothing to save.' } }, { status: 400 })
  }

  const result = await saveDesign(admin, pool, body, { isSuperAdmin, actorId: userId })
  if (!result.ok) return NextResponse.json(result.body, { status: result.status })

  await admin.from('admin_audit_log').insert({
    action: 'update_design',
    performed_by: userId,
    pool_id,
    summary: `Updated the design of "${pool.pool_name as string}"`,
    details: { updated_fields: Object.keys(result.update), ...result.update },
  })
  return NextResponse.json({ design: result.saved })
}
