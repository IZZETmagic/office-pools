import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  LOGO_MAX_BYTES, LOGO_TYPES, canEditLanding, logoFolder, slugCandidates, slugProblem, sniffImageType, touchesLanding, validateDesignPatch,
} from './design'
import { DESIGN_SELECT, logoBase } from './designAccess'
import { landingState } from './landing'
import { queuePublicPageOn } from './publicPage'

// Saving a pool's design, checking a web address and uploading a logo. The pool admin's routes
// (/api/pools/:id/design) and staff (/staff) both run these; each checks who may first.

type Row = Record<string, unknown>
export type SaveDesignResult =
  | { ok: true; saved: Row; update: Row; /** Notices to send, if the page just went public. */ queued: number[] }
  | { ok: false; status: number; body: { errors: Record<string, string>; suggestions?: string[] } }

const refuse = (status: number, errors: Record<string, string>, suggestions?: string[]): SaveDesignResult => ({
  ok: false, status, body: { errors, ...(suggestions ? { suggestions } : {}) },
})

/** Up to two of `slugCandidates` that no pool holds. */
async function freeSuggestions(admin: SupabaseClient, slug: string): Promise<string[]> {
  const candidates = slugCandidates(slug, new Date().getFullYear() + 1)
  if (!candidates.length) return []
  const { data } = await admin.from('pools').select('brand_slug').in('brand_slug', candidates)
  const held = new Set((data ?? []).map((r) => r.brand_slug as string))
  return candidates.filter((c) => !held.has(c)).slice(0, 2)
}

export async function saveDesign(
  admin: SupabaseClient,
  pool: Row,
  body: unknown,
  who: {
    /** /staff's Design tab. A pool's own admin leaves it out. */
    staff?: boolean
    actorId: string
    /** Runs once the change is known to be good, before it's written. If it throws, nothing is saved. */
    before?: (update: Row) => Promise<void>
  },
): Promise<SaveDesignResult> {
  const poolId = pool.pool_id as string
  if (touchesLanding(body) && !canEditLanding({ staff: who.staff })) return refuse(403, { body: 'Landing pages aren’t open yet.' })

  const base = logoBase()
  const currentLogo = (pool.brand_logo_url as string | null) ?? null
  const result = validateDesignPatch(body, { poolId, logoBase: base, currentLogoUrl: currentLogo })
  if (!result.ok) return refuse(400, result.errors as Record<string, string>)
  const update = result.update as Row

  // A page SportPool has taken down (220) stays down: its admin can't switch it back on. Staff put it
  // back from its report.
  if (update.brand_landing_on === true) {
    const { data: takedown } = await admin.from('landing_takedowns').select('pool_id').eq('pool_id', poolId).maybeSingle()
    if (takedown) return refuse(409, { landingOn: 'This page was taken down by SportPool.' })
  }

  // An address another pool holds. The unique index (pools_brand_slug_unique) is the real guarantee;
  // this gives the admin the sentence instead of a 500.
  if (typeof update.brand_slug === 'string' && update.brand_slug !== pool.brand_slug) {
    const { data: taken } = await admin.from('pools').select('pool_id').eq('brand_slug', update.brand_slug).neq('pool_id', poolId).maybeSingle()
    if (taken) return refuse(409, { slug: 'Another pool already has this address.' }, await freeSuggestions(admin, update.brand_slug))
  }

  await who.before?.(update)

  const { data, error } = await admin.from('pools').update(update).eq('pool_id', poolId).select(DESIGN_SELECT).single()
  if (error) {
    if (error.code === '23505') return refuse(409, { slug: 'Another pool already has this address.' })
    return refuse(500, { body: 'Could not save. Try again.' })
  }
  const saved = data as unknown as Row

  // A replaced or removed logo this pool uploaded is deleted. One that predates pools/<id>/ (a super
  // admin's upload) is left alone: it may be shared, and it is not ours to remove.
  if ('brand_logo_url' in update && currentLogo && update.brand_logo_url !== currentLogo && currentLogo.startsWith(`${base}/pools/${poolId}/`)) {
    await admin.storage.from('pool-logos').remove([currentLogo.slice(base.length + 1)])
  }

  // The page just went public (Customize Design, 218): every other member is told once — a push, and
  // the "This pool has a public page" card in Activity, which needs no queueing (it reads the pool).
  // The admin who turned it on has answered by doing it. Best effort: the save stands either way.
  let queued: number[] = []
  if (landingState(pool as Parameters<typeof landingState>[0]) !== 'live' && landingState(saved as Parameters<typeof landingState>[0]) === 'live') {
    try {
      await admin.from('pool_members').update({ public_page_seen_at: new Date().toISOString() }).eq('pool_id', poolId).eq('user_id', who.actorId)
      queued = await queuePublicPageOn(admin, { poolId, actorId: who.actorId })
    } catch (err) {
      console.error('[design] public page notice failed', err)
    }
  }
  return { ok: true, saved, update, queued }
}

/** Is this web address free for this pool? */
export async function checkAddress(admin: SupabaseClient, poolId: string, asked: string): Promise<{ available: boolean; error?: string }> {
  const slug = asked.trim().toLowerCase()
  const problem = slugProblem(slug)
  if (problem === 'reserved') return { available: false, error: 'This address isn’t available.' }
  if (problem) return { available: false }
  const { data: taken } = await admin.from('pools').select('pool_id').eq('brand_slug', slug).neq('pool_id', poolId).maybeSingle()
  return taken ? { available: false, error: 'Another pool already has this address.' } : { available: true }
}

/** Put a logo or picture in this pool's folder. It isn't the pool's until the design is saved with it. */
export async function uploadLogo(admin: SupabaseClient, poolId: string, file: unknown): Promise<{ url: string } | { error: string; status: number }> {
  if (!(file instanceof File)) return { error: 'No picture.', status: 400 }
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return { error: 'PNG, JPG or WebP.', status: 400 }
  if (file.size > LOGO_MAX_BYTES) return { error: 'Up to 2 MB.', status: 400 }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = sniffImageType(bytes)
  if (!type || type !== file.type) return { error: 'PNG, JPG or WebP.', status: 400 }

  const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1]
  const path = `${logoFolder(poolId)}logo-${Date.now()}.${ext}`
  const { error } = await admin.storage.from('pool-logos').upload(path, Buffer.from(bytes), { contentType: type, upsert: false })
  if (error) return { error: 'Upload failed. Try again.', status: 500 }
  return { url: `${logoBase()}/${path}` }
}
