import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { HomeBannerData } from './page'

/**
 * The banner showing now, unless this member has closed it. Home comes first: anything that goes wrong
 * here is "no banner", never a broken page.
 */
export async function currentBanner(admin: SupabaseClient, userId: string, now = new Date()): Promise<HomeBannerData | null> {
  try {
    const at = now.toISOString()
    const { data: b, error } = await admin.from('site_banners')
      .select('id, title, body, link_label, link_path, tone, shows_until')
      .is('ended_at', null).lte('shows_from', at).gt('shows_until', at)
      .limit(1).maybeSingle()
    if (error) throw new Error(error.message)
    if (!b) return null
    const view = await admin.from('site_banner_views').select('closed_at').eq('banner_id', b.id).eq('user_id', userId).maybeSingle()
    if (view.error) throw new Error(view.error.message)
    if (view.data?.closed_at) return null
    return {
      id: b.id, title: b.title, body: b.body, tone: b.tone, until: b.shows_until, seen: !!view.data,
      link: b.link_label && b.link_path ? { label: b.link_label, path: b.link_path } : null,
    }
  } catch (e) {
    console.error('[banner] could not read:', e)
    return null
  }
}

/** This member saw it, or closed it. The first time seen is kept, and closed stays closed. */
export async function markBanner(admin: SupabaseClient, userId: string, id: string, closed: boolean): Promise<void> {
  const at = new Date().toISOString()
  const { error } = await admin.from('site_banner_views').insert({ banner_id: id, user_id: userId, seen_at: at, closed_at: closed ? at : null })
  if (!error || error.code === '23503') return // 23503: there's no such banner
  if (error.code !== '23505') throw new Error(`banner view: ${error.message}`)
  if (!closed) return
  const update = await admin.from('site_banner_views').update({ closed_at: at }).eq('banner_id', id).eq('user_id', userId).is('closed_at', null)
  if (update.error) throw new Error(`banner view: ${update.error.message}`)
}
