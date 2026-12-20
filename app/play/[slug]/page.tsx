import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/server'
import { getLeaderboardForPool } from './getLeaderboard'
import { getTournamentSummary } from './getTournamentSummary'
import BrandedLandingClient from './BrandedLandingClient'
import { LandingOff } from '../_components/LandingOff'
import { landingState } from '@/lib/pools/landing'

export const revalidate = 60

export default async function BrandedLandingPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const supabase = createAdminClient()

  const { data: pool } = await supabase
    .from('pools')
    .select('*, pool_members(count)')
    .eq('brand_slug', slug)
    .single()

  if (!pool) notFound()
  // Turned off, reset, archived or finished: the address stays, the page doesn't (lib/pools/landing.ts).
  const state = landingState(pool)
  if (state !== 'live') return <LandingOff state={state} />

  const memberCount = pool.pool_members?.[0]?.count ?? 0
  const primaryColor = pool.brand_color || '#1E3A8A'
  const accentColor = pool.brand_accent || '#FFC300'

  // Derive gradient from primary color
  function darken(hex: string, amount: number): string {
    const num = parseInt(hex.replace('#', ''), 16)
    const r = Math.max(0, (num >> 16) - amount)
    const g = Math.max(0, ((num >> 8) & 0x00ff) - amount)
    const b = Math.max(0, (num & 0x0000ff) - amount)
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
  }

  // Lighten a hex color
  function lighten(hex: string, amount: number): string {
    const num = parseInt(hex.replace('#', ''), 16)
    const r = Math.min(255, (num >> 16) + amount)
    const g = Math.min(255, ((num >> 8) & 0x00ff) + amount)
    const b = Math.min(255, (num & 0x0000ff) + amount)
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
  }

  const poolConfig = {
    name: pool.pool_name,
    brandName: pool.brand_name || pool.pool_name,
    poolCode: pool.pool_code,
    poolId: pool.pool_id,
    slug,
    logoUrl: pool.brand_logo_url || '',
    tagline: 'Predict. Compete. Win.',
    primaryColor,
    primaryGradient: `linear-gradient(135deg, ${primaryColor} 0%, ${darken(primaryColor, 20)} 40%, ${darken(primaryColor, 60)} 100%)`,
    accentColor,
    accentColorLight: lighten(accentColor, 80),
    memberCount,
    mode: pool.prediction_mode === 'progressive' ? 'Progressive' : pool.prediction_mode === 'bracket_picker' ? 'Bracket Picker' : 'Full Tournament',
    brandEmoji: pool.brand_emoji || null,
    status: pool.status,
    entryFee: pool.entry_fee && pool.entry_fee > 0
      ? new Intl.NumberFormat('en-US', { style: 'currency', currency: pool.entry_fee_currency || 'USD' }).format(pool.entry_fee)
      : null,
    prizes: [
      // Text only — the medal glyph and tier tint are BrandedLandingClient's
      // PRIZE_TIERS, so the two landing pages can't drift apart.
      { place: '1st Place', prize: pool.brand_prize_1st || 'TBD' },
      { place: '2nd Place', prize: pool.brand_prize_2nd || 'TBD' },
      { place: '3rd Place', prize: pool.brand_prize_3rd || 'TBD' },
    ],
  }

  const [{ players, isMock }, tournament] = await Promise.all([
    getLeaderboardForPool(pool.pool_id),
    getTournamentSummary(pool.tournament_id),
  ])

  return (
    <BrandedLandingClient
      poolConfig={poolConfig}
      players={players}
      isMock={isMock}
      tournament={tournament}
    />
  )
}
