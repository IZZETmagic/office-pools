import { checkAddress } from '@/lib/pools/saveDesign'
import { changeDesign } from '@/lib/staff/actions/pools'
import { readDesignEditor } from '@/lib/staff/read/pool'
import { askedFor, whyFrom } from '@/lib/staff/actions/run'
import { idFrom, staffJson, staffRoute } from '@/lib/staff/route'

// The editor a pool's admin uses, opened by staff: what's saved, whether an address is free, and saving
export const GET = staffRoute(async ({ admin, params, request }) => {
  const poolId = idFrom(params)
  const slug = request.nextUrl.searchParams.get('slug')
  return slug === null ? readDesignEditor(admin, poolId) : checkAddress(admin, poolId, slug)
}, 'super_admin')

export const PATCH = staffRoute(async ({ admin, staff, params, request }) => {
  const { why, ...patch } = await askedFor(request)
  const saved = await changeDesign({ admin, staff, why: whyFrom({ why }) }, idFrom(params), patch)
  return saved.ok ? { design: saved.saved } : staffJson(saved.body, saved.status)
}, 'super_admin')
