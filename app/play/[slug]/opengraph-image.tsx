import { createAdminClient } from '@/lib/supabase/server'
import { landingState } from '@/lib/pools/landing'
import { LANDING_POOL_SELECT, readLandingShare } from '@/lib/pools/landingData'
import { landingShareImage, sportPoolShareImage } from '@/lib/pools/shareImage'

// The picture a shared landing link shows (Customize Design step 8): the pool's design and game
// while its page is live; SportPool's own picture otherwise, so an off or finished page's link
// shows nothing of the pool. Next adds it to the page's og:image (page.tsx sets no images).
export const alt = 'A pool on SportPool'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const revalidate = 600

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { data: pool } = await createAdminClient().from('pools').select(LANDING_POOL_SELECT).eq('brand_slug', slug).maybeSingle()
  if (!pool || landingState(pool) !== 'live') return sportPoolShareImage()
  const { share, look } = readLandingShare(pool as Parameters<typeof readLandingShare>[0])
  return landingShareImage(share, look)
}
