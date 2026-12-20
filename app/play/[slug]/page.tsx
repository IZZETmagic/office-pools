import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/server'
import { landingState } from '@/lib/pools/landing'
import { LANDING_POOL_SELECT, readLandingView } from '@/lib/pools/landingData'
import { LandingOff } from '../_components/LandingOff'
import { LandingPage } from './landing/LandingPage'

// A pool's landing page (Customize Design step 7): live only while the pool is open and its page is
// on (lib/pools/landing.ts); one frame with a section per game (lib/pools/landingData.ts).
export const revalidate = 60

export default async function BrandedLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const admin = createAdminClient()
  const { data: pool } = await admin.from('pools').select(LANDING_POOL_SELECT).eq('brand_slug', slug).maybeSingle()
  if (!pool) notFound()

  // Turned off, reset, archived or finished: the address stays, the page doesn't.
  const state = landingState(pool)
  if (state !== 'live') return <LandingOff state={state} />

  return <LandingPage view={await readLandingView(admin, pool as Parameters<typeof readLandingView>[1])} />
}
