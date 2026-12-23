import { JoinPoolClient } from '@/app/join/[pool_code]/JoinPoolClient'

// Dev harness (not served on the public site — see ../layout.tsx): the join page's card for a sample
// pool in any design. /dev-harness/join?color=FFD100&accent=0F2A44 (&emoji=⚽, &logo=<url>). Sample
// data only: nothing is read, and its pool id is made up, so its button cannot join a real pool.
export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: { searchParams: Promise<{ color?: string; accent?: string; emoji?: string; logo?: string }> }) {
  const { color, accent, emoji, logo } = await searchParams
  return (
    <JoinPoolClient
      pool={{
        pool_id: 'harness-not-a-pool',
        pool_name: 'Sunshine League',
        pool_code: 'SAMPLE01',
        description: 'A sample pool for checking designs.',
        status: 'open',
        accepting_members: true,
        prediction_mode: 'full_tournament',
        league_mode: 'pickem',
        brand_name: 'Office League',
        brand_emoji: logo ? null : (emoji ?? '⚽'),
        brand_color: color ? `#${color}` : null,
        brand_accent: accent ? `#${accent}` : null,
        brand_logo_url: logo ?? null,
        external_league_id: 39,
      }}
      memberCount={12}
      isAlreadyMember={false}
    />
  )
}
