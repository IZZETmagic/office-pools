import { notFound, redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/server'
import { landingState } from '@/lib/pools/landing'

export default async function BrandedJoinPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const supabase = createAdminClient()

  const { data: pool } = await supabase
    .from('pools')
    .select('pool_code, brand_slug, brand_landing_on, status, archived_at, landing_takedowns(taken_down_at)')
    .eq('brand_slug', slug)
    .single()

  if (!pool) notFound()
  // The join link follows the page's switch: off or finished, it shows the page's own message.
  if (landingState(pool) !== 'live') redirect(`/play/${slug}`)

  redirect(`/join/${pool.pool_code}`)
}
