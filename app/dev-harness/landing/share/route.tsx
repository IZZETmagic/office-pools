import { NextRequest, NextResponse } from 'next/server'
import { isPublicProduction } from '@/lib/devHarnessGate'
import { createAdminClient } from '@/lib/supabase/server'
import { LANDING_POOL_SELECT, readLandingShare } from '@/lib/pools/landingData'
import { landingShareImage, sportPoolShareImage } from '@/lib/pools/shareImage'

// Dev harness: any pool's share picture from its real data, whether or not its page is on.
// /dev-harness/landing/share?pool=<pool_id> (no pool: SportPool's own picture); &color=, &accent= and
// &plain=1 as on the landing harness (in memory only). A route handler is
// not under ../layout.tsx's gate, so it checks the same gate itself.
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (isPublicProduction()) return new NextResponse('Not found', { status: 404 })
  const poolId = request.nextUrl.searchParams.get('pool')
  if (!poolId) return sportPoolShareImage()
  const { data: pool } = await createAdminClient().from('pools').select(LANDING_POOL_SELECT).eq('pool_id', poolId).maybeSingle()
  if (!pool) return new NextResponse('No such pool', { status: 404 })
  const q = request.nextUrl.searchParams
  const color = q.get('color')
  const accent = q.get('accent')
  const { share, look } = readLandingShare({
    ...pool,
    brand_slug: pool.brand_slug ?? 'preview',
    ...(color ? { brand_color: color === 'none' ? null : `#${color}` } : {}),
    ...(accent ? { brand_accent: `#${accent}` } : {}),
    ...(q.get('plain') ? { brand_logo_url: null, brand_emoji: null } : {}),
  } as Parameters<typeof readLandingShare>[0])
  return landingShareImage(share, look)
}
