import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/server'
import { landingState } from '@/lib/pools/landing'
import { LANDING_POOL_SELECT, readLandingShare, readLandingView } from '@/lib/pools/landingData'
import { LandingOff } from '../_components/LandingOff'
import { LandingPage } from './landing/LandingPage'

// A pool's landing page (Customize Design step 7): live only while the pool is open and its page is
// on (lib/pools/landing.ts); one frame with a section per game (lib/pools/landingData.ts). Step 8:
// its share preview — the title and description here, the picture in ./opengraph-image.tsx.
export const revalidate = 60

/** One read per request, shared by the metadata and the page. */
const readPool = cache(async (slug: string) => {
  const { data } = await createAdminClient().from('pools').select(LANDING_POOL_SELECT).eq('brand_slug', slug).maybeSingle()
  return data
})

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const pool = await readPool(slug)
  if (!pool) return {}
  const url = `/play/${slug}`
  const state = landingState(pool)
  // Off, finished or taken down: say so, and nothing of the pool. (No images: the picture file
  // decides those.)
  if (state !== 'live') {
    const title =
      state === 'finished' ? 'This pool has finished' : state === 'removed' ? 'This page isn’t available' : 'This pool’s page is turned off'
    return { title, openGraph: { title, url, type: 'website' }, twitter: { card: 'summary_large_image', title } }
  }
  const { share } = readLandingShare(pool as Parameters<typeof readLandingShare>[0])
  return {
    title: share.title,
    description: share.description,
    openGraph: { title: share.title, description: share.description, url, type: 'website' },
    twitter: { card: 'summary_large_image', title: share.title, description: share.description },
  }
}

export default async function BrandedLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const pool = await readPool(slug)
  if (!pool) notFound()

  // Turned off, reset, archived or finished: the address stays, the page doesn't.
  const state = landingState(pool)
  if (state !== 'live') return <LandingOff state={state} />

  return <LandingPage view={await readLandingView(createAdminClient(), pool as Parameters<typeof readLandingView>[1])} />
}
