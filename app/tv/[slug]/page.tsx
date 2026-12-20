import { notFound, redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/server'
import { landingState } from '@/lib/pools/landing'
import { LANDING_POOL_SELECT, readTvBoard, tvColours } from '@/lib/pools/landingData'
import { LandingOff } from '@/app/play/_components/LandingOff'
import { TVLeaderboardClient } from './TVLeaderboardClient'

// The TV board: shares the landing page's switch (Customize Design decision 2) and reads each game's
// own standings (lib/pools/landingData.ts readTvBoard). Last Man Standing has no ranking to put on a
// screen, so its TV address shows the landing page.
export const revalidate = 30

export default async function BrandedTVPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const admin = createAdminClient()
  const { data: pool } = await admin.from('pools').select(LANDING_POOL_SELECT).eq('brand_slug', slug).maybeSingle()
  if (!pool) notFound()

  const state = landingState(pool)
  if (state !== 'live') return <LandingOff state={state} />

  const row = pool as Parameters<typeof readTvBoard>[1]
  const board = await readTvBoard(admin, row)
  if (!board) redirect(`/play/${slug}`)

  const { main, accent } = tvColours(row)
  const memberCount = row.pool_members?.[0]?.count ?? 0
  return (
    <TVLeaderboardClient
      players={board.players}
      columns={board.columns}
      memberCount={board.players.length || memberCount}
      isMock={board.isMock}
      poolConfig={{
        name: row.pool_name,
        brandName: row.brand_name?.trim() || row.pool_name,
        logoUrl: row.brand_logo_url || '',
        primaryColor: main,
        accentColor: accent,
        memberCount,
        mode: board.mode,
        slug,
      }}
    />
  )
}
