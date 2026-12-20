import 'server-only'
import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { canCustomize } from './design'

/** The columns the design routes read back, and what they return to the page. */
export const DESIGN_SELECT =
  'pool_id, pool_name, archived_at, status, brand_name, brand_slug, brand_emoji, brand_color, brand_accent, ' +
  'brand_logo_url, brand_landing_url, brand_prize_1st, brand_prize_2nd, brand_prize_3rd, brand_landing_on, brand_show_description'

/** The public URL prefix of the `pool-logos` bucket. */
export function logoBase(): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, '')}/storage/v1/object/public/pool-logos`
}

type Access =
  | { ok: true; userId: string; isSuperAdmin: boolean; admin: ReturnType<typeof createAdminClient>; pool: Record<string, unknown> }
  | { ok: false; response: NextResponse }

/**
 * The caller must be signed in and allowed to customize this pool (its admin, or a super admin),
 * and the pool must not be archived. Reads use the service role: the design columns are the
 * server's to write (217), and the membership check below is what grants access.
 */
export async function designAccess(poolId: string): Promise<Access> {
  const auth = await requireAuth()
  if (auth.error) return { ok: false, response: auth.error }
  const { userData } = auth.data
  const admin = createAdminClient()

  const [{ data: membership }, { data: pool, error }] = await Promise.all([
    admin.from('pool_members').select('role').eq('pool_id', poolId).eq('user_id', userData.user_id).maybeSingle(),
    admin.from('pools').select(DESIGN_SELECT).eq('pool_id', poolId).maybeSingle(),
  ])
  if (error) return { ok: false, response: NextResponse.json({ error: 'Could not read the pool.' }, { status: 500 }) }
  if (!pool) return { ok: false, response: NextResponse.json({ error: 'Pool not found.' }, { status: 404 }) }
  if (!canCustomize({ role: membership?.role, isSuperAdmin: !!userData.is_super_admin })) {
    return { ok: false, response: NextResponse.json({ error: 'Admin access required.' }, { status: 403 }) }
  }
  const row = pool as unknown as Record<string, unknown>
  if (row.archived_at) return { ok: false, response: NextResponse.json({ error: 'This pool is archived.' }, { status: 409 }) }
  return { ok: true, userId: userData.user_id, isSuperAdmin: !!userData.is_super_admin, admin, pool: row }
}
