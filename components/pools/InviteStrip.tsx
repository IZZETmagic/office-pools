// Which pool someone is signing up or signing in for, above the form, when an invite sent them
// (/signup?redirectTo=/join/CODE). Those pages used to say nothing of the pool.
//
// Draws nothing for any other visit, for a wrong code, or if the pool can't be read: a label must never
// stand between someone and signing in.

import { CompetitionBadge } from '@/components/competitions/CompetitionRail'
import { readInvite } from '@/lib/pools/invite'
import { inviteCodeIn } from '@/lib/pools/inviteLink'
import { BrandMark } from './cardParts'

export async function InviteStrip({ redirectTo, label }: { redirectTo: string | string[] | undefined; label: string }) {
  const code = inviteCodeIn(Array.isArray(redirectTo) ? redirectTo[0] : redirectTo)
  if (!code) return null
  const invite = await readInvite(code).catch((err) => {
    console.error('[invite] strip:', err)
    return null
  })
  if (!invite) return null
  const { pool } = invite
  return (
    <div className="mb-6 flex items-center gap-3 rounded-control bg-snow p-3">
      {pool.brand ? (
        <BrandMark brand={pool.brand} size={40} pad={3} fallback={pool.poolName} league={pool.externalLeagueId} />
      ) : (
        <CompetitionBadge externalLeagueId={pool.externalLeagueId} size={44} />
      )}
      <div className="min-w-0">
        <p className="t-caption text-muted">{label}</p>
        <p className="truncate t-card-title text-ink">{pool.poolName}</p>
      </div>
    </div>
  )
}
