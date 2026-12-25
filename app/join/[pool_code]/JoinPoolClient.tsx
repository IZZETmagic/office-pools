'use client'

// =============================================================
// THE INVITE — what /join/CODE opens, before anyone signs in
// =============================================================
// Version B (Ryan, 2026-12-24): the pool's own colour fills the top, or its league's when it has no
// design; then how the game works and what it pays, the same as Discover's preview; Join stays in reach.
//
//   signed out → Join goes to sign-up and comes back here already joining (lib/pools/inviteLink.ts)
//   signed in  → Join joins and opens the pool, as everywhere else
//
// The server draws this first, so its clock words come from the viewer's clock (lib/viewerClock.ts).
// =============================================================

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { BrandMark, lookScope } from '@/components/pools/cardParts'
import { FactsStrip } from '@/components/pools/DiscoverPoolCard'
import { PoolRules } from '@/components/pools/PoolRules'
import { Alert } from '@/components/ui/Alert'
import { useToast } from '@/components/ui/Toast'
import { Wordmark } from '@/components/ui/Wordmark'
import { useViewerClock } from '@/hooks/useViewerClock'
import { hasCompetitionMark } from '@/lib/design/competitionMark'
import { getModeName } from '@/lib/design/poolMode'
import { DEFAULT_MAIN, designGradient, designLook, leagueMain, type ResolvedDesign } from '@/lib/pools/design'
import { formatSince, predictionStyleOf, PREDICTION_STYLE_LABEL } from '@/lib/pools/discoverCard'
import type { DiscoverPool } from '@/lib/pools/discoverPool'
import { rememberJoinPress, signInHref, signUpHref, takeJoinPress } from '@/lib/pools/inviteLink'
import { competitionNameOf } from '@/lib/pools/poolPreview'
import type { ViewerClock } from '@/lib/viewerClock'

type Props = {
  pool: DiscoverPool
  signedIn: boolean
  /** Why nobody can join (lib/poolStatus.ts), or null. The join itself refuses for the same reasons. */
  closedReason: string | null
  serverClock: ViewerClock
}

const COLUMN = 'mx-auto w-full max-w-[520px] px-5'
const JOIN_BUTTON =
  'flex h-[52px] w-full items-center justify-center rounded-pill bg-primary-fill text-18 font-black text-on-primary transition-colors hover:bg-primary-fill-pressed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40'

export function JoinPoolClient({ pool, signedIn, closedReason, serverClock }: Props) {
  const clock = useViewerClock(serverClock)
  const now = new Date(clock.now)

  return (
    <div className="flex min-h-screen flex-col bg-snow">
      <InviteTop pool={pool} now={now} timeZone={clock.timeZone} />

      <div className={`${COLUMN} flex grow flex-col gap-4 pt-4 pb-8`}>
        <PoolRules pool={pool} now={now} />
      </div>

      <div className="sticky bottom-0 border-t border-silver/40 bg-snow pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className={COLUMN}>
          {closedReason ? (
            <p className="rounded-pill bg-surface-tertiary px-4 py-4 text-center t-card-title text-muted">{closedReason}</p>
          ) : signedIn ? (
            <JoinButton pool={pool} />
          ) : (
            <Link href={signUpHref(pool.poolCode)} onClick={() => rememberJoinPress(pool.poolCode)} className={JOIN_BUTTON}>
              Join pool
            </Link>
          )}
          {!signedIn && (
            <p className="pt-3 text-center t-body text-muted">
              Have an account?{' '}
              <Link href={signInHref(pool.poolCode)} className="font-bold text-primary-text hover:underline">
                Sign in
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function JoinButton({ pool }: { pool: DiscoverPool }) {
  const router = useRouter()
  const { showToast } = useToast()
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const join = useCallback(async () => {
    setJoining(true)
    setError(null)
    try {
      const res = await fetch('/api/pools/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pool_id: pool.poolId }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to join pool.')
        setJoining(false)
        return
      }
      // Still "joining" until the pool's page replaces this one, so it can't be pressed twice.
      showToast(`Joined "${pool.poolName}"!`, 'success')
      router.push(`/pools/${pool.poolId}`)
      router.refresh()
    } catch {
      setError('Something went wrong. Please try again.')
      setJoining(false)
    }
  }, [pool.poolId, pool.poolName, router, showToast])

  // Back from signing up, having pressed Join before it: finish what they asked for. Taking the press
  // forgets it, so this happens once, and a refresh or a second visit joins nobody.
  useEffect(() => {
    if (takeJoinPress(pool.poolCode)) queueMicrotask(join)
  }, [pool.poolCode, join])

  return (
    <>
      {error && <Alert variant="error" className="mb-3">{error}</Alert>}
      <button type="button" onClick={join} disabled={joining} className={JOIN_BUTTON}>
        {joining ? 'Joining…' : 'Join pool'}
      </button>
    </>
  )
}

function InviteTop({ pool, now, timeZone }: { pool: DiscoverPool; now: Date; timeZone: string | null }) {
  // A plain pool is drawn as a design of its league's colour, so there is one way to draw the top.
  const design: ResolvedDesign = pool.brand ?? {
    name: '',
    color: leagueMain(pool.externalLeagueId) ?? DEFAULT_MAIN,
    accent: null,
    logoUrl: null,
    emoji: null,
  }
  const look = designLook(design.color, design.accent)
  const style = predictionStyleOf(pool)
  // The league shows once: as the tile, or in the strip when the tile is the pool's own picture. A
  // tile's logo has no name beside it, so then the league's name joins the pills.
  const ownPicture = !!(design.logoUrl || design.emoji)
  const league = competitionNameOf(pool)
  const pills = [
    getModeName(pool.predictionMode ?? '', pool.leagueMode),
    style && PREDICTION_STYLE_LABEL[style],
    ownPicture && hasCompetitionMark(pool.externalLeagueId) ? null : league,
  ].filter((p): p is string => !!p)
  const since = formatSince(pool.createdAt, timeZone)

  return (
    <header className={lookScope(look)} style={{ background: designGradient(design.color, design.accent), color: look.text }}>
      <div className={`${COLUMN} flex flex-col items-center gap-3 pt-6 pb-6 text-center`}>
        <Link href="/" className="rounded-chip focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current">
          <Wordmark size={20} mono />
        </Link>
        <p className="mt-2 t-card-title" style={{ color: look.quiet }}>You&rsquo;re invited to</p>
        <BrandMark brand={design} size={76} pad={7} fallback={pool.poolName} league={pool.externalLeagueId} />
        <div className="flex max-w-full flex-col gap-1">
          {design.name && <p className="t-caption" style={{ color: look.soft }}>{design.name}</p>}
          <h1 className="t-page-title [overflow-wrap:anywhere]">{pool.poolName}</h1>
          <p className="t-body font-semibold" style={{ color: look.quiet }}>
            {pool.adminName ? `Run by ${pool.adminName} · since ${since}` : `Since ${since}`}
          </p>
        </div>
        {pool.description && (
          <p className="line-clamp-4 t-body [overflow-wrap:anywhere]" style={{ color: look.quiet }}>{pool.description}</p>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          {pills.map((pill) => (
            <span key={pill} className="rounded-pill px-2.5 py-1 text-12 font-bold" style={{ backgroundColor: look.chip, color: look.text }}>
              {pill}
            </span>
          ))}
        </div>
        <div className="mt-1 w-full">
          <FactsStrip pool={pool} now={now} look={look} showLeague={ownPicture && hasCompetitionMark(pool.externalLeagueId)} large />
        </div>
      </div>
    </header>
  )
}
