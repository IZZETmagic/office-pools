import { NextRequest, NextResponse } from 'next/server'
import { canEditLanding, slugCandidates, slugProblem, touchesLanding, validateDesignPatch } from '@/lib/pools/design'
import { DESIGN_SELECT, designAccess, logoBase } from '@/lib/pools/designAccess'
import { landingState } from '@/lib/pools/landing'
import { queuePublicPageOn } from '@/lib/pools/publicPage'
import type { createAdminClient } from '@/lib/supabase/server'

// GET   /api/pools/:pool_id/design — the pool's design, for its Customize Design pages, and whether
//       this viewer may edit its landing page (`landingAllowed` — the app hides that part without it).
//       ?slug=x — is that web address free for this pool? { available, error? }
// PATCH /api/pools/:pool_id/design — save part of it. Body: DesignPatch (lib/pools/design.ts).
//
// ⚠ LANDING PAGES ARE CLOSED TO POOL ADMINS (`canEditLanding`) until build plan steps 7–9 ship. A save
// that turns a page on or sets its address, prizes or description is refused for them; super admins
// keep the power they had in Super Admin.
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
    const slug = asked.trim().toLowerCase()
    const problem = slugProblem(slug)
    if (problem === 'reserved') return NextResponse.json({ available: false, error: 'This address isn’t available.' })
    if (problem) return NextResponse.json({ available: false })
    const { data: taken } = await access.admin.from('pools').select('pool_id').eq('brand_slug', slug).neq('pool_id', pool_id).maybeSingle()
    return NextResponse.json(taken ? { available: false, error: 'Another pool already has this address.' } : { available: true })
  }

  return NextResponse.json({ design: access.pool, landingAllowed: canEditLanding({ isSuperAdmin: access.isSuperAdmin }) })
}

/** Up to two of `slugCandidates` that no pool holds. */
async function freeSuggestions(admin: ReturnType<typeof createAdminClient>, slug: string): Promise<string[]> {
  const candidates = slugCandidates(slug, new Date().getFullYear() + 1)
  if (!candidates.length) return []
  const { data } = await admin.from('pools').select('brand_slug').in('brand_slug', candidates)
  const held = new Set((data ?? []).map((r) => r.brand_slug as string))
  return candidates.filter((c) => !held.has(c)).slice(0, 2)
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

  if (touchesLanding(body) && !canEditLanding({ isSuperAdmin })) {
    return NextResponse.json({ errors: { body: 'Landing pages aren’t open yet.' } }, { status: 403 })
  }

  const base = logoBase()
  const currentLogo = (pool.brand_logo_url as string | null) ?? null
  const result = validateDesignPatch(body, { poolId: pool_id, logoBase: base, currentLogoUrl: currentLogo })
  if (!result.ok) return NextResponse.json({ errors: result.errors }, { status: 400 })
  const update = result.update

  // A page SportPool has taken down (220) stays down: its admin can't switch it back on. Only a
  // super admin turns it back on, from Super Admin → Customize Design → Reports.
  if (update.brand_landing_on === true) {
    const { data: takedown } = await admin.from('landing_takedowns').select('pool_id').eq('pool_id', pool_id).maybeSingle()
    if (takedown) return NextResponse.json({ errors: { landingOn: 'This page was taken down by SportPool.' } }, { status: 409 })
  }

  // An address another pool holds. The unique index (pools_brand_slug_unique) is the real guarantee;
  // this gives the admin the sentence instead of a 500.
  if (typeof update.brand_slug === 'string' && update.brand_slug !== pool.brand_slug) {
    const { data: taken } = await admin.from('pools').select('pool_id').eq('brand_slug', update.brand_slug).neq('pool_id', pool_id).maybeSingle()
    if (taken) {
      return NextResponse.json(
        { errors: { slug: 'Another pool already has this address.' }, suggestions: await freeSuggestions(admin, update.brand_slug) },
        { status: 409 },
      )
    }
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

  // The page just went public (Customize Design, 218): every other member is told once — a push, and
  // the "This pool has a public page" card in Activity, which needs no queueing (it reads the pool).
  // The admin who turned it on has answered by doing it. Best effort: the save stands either way.
  if (landingState(pool as Parameters<typeof landingState>[0]) !== 'live' && landingState(saved as Parameters<typeof landingState>[0]) === 'live') {
    try {
      await admin.from('pool_members').update({ public_page_seen_at: new Date().toISOString() }).eq('pool_id', pool_id).eq('user_id', userId)
      await queuePublicPageOn(admin, { poolId: pool_id, actorId: userId })
    } catch (err) {
      console.error('[design] public page notice failed', err)
    }
  }

  return NextResponse.json({ design: saved })
}
