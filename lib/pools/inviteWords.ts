// What a shared invite link says in a chat: the title, the line under it, and the picture's words.
//
// ⚠ No description and no member's name. A preview travels further than the page.
//
// PURE — tested in __tests__/invite.test.ts.

import { getModeName } from '@/lib/design/poolMode'
import { poolTypeOf } from './discoverCard'
import type { DiscoverPool } from './discoverPool'
import type { LandingShare } from './landingView'
import { competitionNameOf, longModeName } from './poolPreview'

export type InviteWords = { title: string; invitation: string; description: string; picture: LandingShare }

export function inviteWords(pool: DiscoverPool): InviteWords {
  const competition = competitionNameOf(pool)
  const game = longModeName(poolTypeOf(pool))
  const what = [competition, game].filter(Boolean).join(' ')
  const invitation = `You’re invited to ${pool.poolName}`
  const description = `Join ${what ? `this ${what} pool` : 'this pool'} on SportPool.`
  const players = `${pool.memberCount} ${pool.memberCount === 1 ? 'player' : 'players'}`
  return {
    title: pool.poolName,
    invitation,
    description,
    picture: {
      title: invitation,
      description,
      kicker: 'You’re invited to',
      heading: [pool.poolName, ''],
      meta: [competition, getModeName(pool.predictionMode ?? '', pool.leagueMode), players].filter(Boolean).join(' · '),
    },
  }
}
