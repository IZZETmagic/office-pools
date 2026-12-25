import { DEFAULT_MAIN, leagueMain, WHITE } from '@/lib/pools/design'
import { readInvite } from '@/lib/pools/invite'
import { inviteWords } from '@/lib/pools/inviteWords'
import { landingShareImage, sportPoolShareImage } from '@/lib/pools/shareImage'

// The picture an invite link shows in a chat: the landing page's share picture, with the pool's name.
// Drawn like the page: the pool's colour, or its league's. SportPool's own picture for a wrong code.
export const alt = 'An invitation to a pool on SportPool'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const revalidate = 600

export default async function Image({ params }: { params: Promise<{ pool_code: string }> }) {
  const invite = await readInvite((await params).pool_code.toUpperCase())
  if (!invite) return sportPoolShareImage()
  const { pool } = invite
  return landingShareImage(inviteWords(pool).picture, {
    main: pool.brand?.color ?? leagueMain(pool.externalLeagueId) ?? DEFAULT_MAIN,
    accent: pool.brand?.accent ?? WHITE,
    logoUrl: pool.brand?.logoUrl ?? null,
    emoji: pool.brand?.emoji ?? null,
    league: pool.externalLeagueId,
    title: pool.poolName,
  })
}
