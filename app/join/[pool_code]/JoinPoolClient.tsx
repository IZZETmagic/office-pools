'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { Icon } from '@/components/ui/Icon'
import { useToast } from '@/components/ui/Toast'
import { poolJoinability } from '@/lib/poolStatus'
import { getModeLongName } from '@/lib/design/poolMode'
import { designGradient, designLook, designText, resolveDesign } from '@/lib/pools/design'

type PoolInfo = {
  pool_id: string
  pool_name: string
  pool_code: string
  description: string | null
  status: string
  accepting_members: boolean | null
  prediction_mode: string
  league_mode: string | null
  brand_name: string | null
  brand_emoji: string | null
  brand_color: string | null
  brand_accent: string | null
  brand_logo_url: string | null
  external_league_id?: number | null
}

type JoinPoolClientProps = {
  pool: PoolInfo
  memberCount: number
  isAlreadyMember: boolean
}

export function JoinPoolClient({ pool, memberCount, isAlreadyMember }: JoinPoolClientProps) {
  const router = useRouter()
  const { showToast } = useToast()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Mirrors the server-side gate in /api/pools/join so the button state and the
  // API refusal always agree, including which reason is shown.
  const { canJoin, reason: blockedReason } = poolJoinability(pool)

  const handleJoin = async () => {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/pools/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pool_id: pool.pool_id }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to join pool.')
        setLoading(false)
        return
      }

      // The join sends its own welcome now (lib/pools/join.ts, N3) — nothing to call here.

      showToast(`Joined "${pool.pool_name}"!`, 'success')
      router.push(`/pools/${pool.pool_id}`)
      router.refresh()
    } catch {
      setError('Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  // The one rule (lib/pools/design.ts): a pool with a design gets its colour here (or the fallback).
  const design = resolveDesign(pool, pool.external_league_id)
  const brandColor = design?.color ?? null
  // White words on the colour, as always; dark words on a light design (light designs, step 4),
  // whose header is its card's solid gradient — a see-through end would let a dark page darken it.
  const look = design ? designLook(design.color, design.accent) : null
  const header =
    design && look?.light
      ? { background: designGradient(design.color, design.accent), color: look.text }
      : brandColor
        ? { background: `linear-gradient(135deg, ${brandColor} 0%, ${brandColor}dd 100%)` }
        : undefined
  const words = look?.light ? look.text : undefined
  const invited = look?.light ? designText(look, 0.6) : undefined

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-secondary px-4">
      <div className="max-w-md w-full">
        <div className="bg-surface rounded-card shadow-card border border-border-subtle overflow-hidden">
          {/* Header */}
          <div
            className={`px-6 py-8 text-center ${words ? '' : 'text-white'} ${!brandColor ? 'bg-gradient-to-br from-primary-600 to-primary-700' : ''}`}
            style={header}
          >
            <div className="mb-3">
              {pool.brand_logo_url ? (
                <img src={pool.brand_logo_url} alt={pool.brand_name || ''} className="w-16 h-16 rounded-control object-cover mx-auto" />
              ) : (
                <span className="text-4xl">{pool.brand_emoji || '\u26BD'}</span>
              )}
            </div>
            <p className={`t-caption mb-2 ${invited ? '' : 'text-white/60'}`} style={invited ? { color: invited } : undefined}>You&apos;ve been invited to join</p>
            <h1 className={`t-section-header ${words ? '' : 'text-white'}`} style={words ? { color: words } : undefined}>{pool.pool_name}</h1>
          </div>

          {/* Details */}
          <div className="px-6 py-5 space-y-4">
            {pool.description && (
              <p className="t-body text-muted">{pool.description}</p>
            )}

            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-1.5 text-muted">
                <Icon name="person.3.fill" size={16} weight="semibold" />
                <span>{memberCount} {memberCount === 1 ? 'member' : 'members'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-muted">
                <Icon name="ticket.fill" size={16} weight="semibold" />
                <span>{getModeLongName(pool.prediction_mode, pool.league_mode)}</span>
              </div>
            </div>

            {error && <Alert variant="error">{error}</Alert>}

            {/* Actions */}
            {isAlreadyMember ? (
              <div className="space-y-3">
                <Alert variant="success">You&apos;re already a member of this pool.</Alert>
                <Button
                  fullWidth
                  size="lg"
                  onClick={() => router.push(`/pools/${pool.pool_id}`)}
                >
                  Go to Pool
                </Button>
              </div>
            ) : !canJoin ? (
              <Alert variant="error">{blockedReason}</Alert>
            ) : (
              <Button
                fullWidth
                size="lg"
                onClick={handleJoin}
                loading={loading}
                loadingText="Joining..."
              >
                Join Pool
              </Button>
            )}
          </div>
        </div>

        {/* Footer link */}
        <p className="text-center mt-4">
          <a href="/pools" className="text-sm text-muted hover:underline">
            &larr; Browse all pools
          </a>
        </p>
      </div>
    </div>
  )
}
