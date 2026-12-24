'use client'

// =============================================================
// THE POOL PREVIEW — what opens when you click a pool on Discover
// =============================================================
// The app's preview (mobile/app/pool-preview/[id].tsx, "preview A") on the website: the Discover card,
// How it works, the pool's points, then Share and Join. A sheet on a phone, one column in a dialog on a
// desktop (Ryan, 2026-12-24: popup A). It replaced "Would you like to join galacticoco?", which said
// nothing about the game. Joining opens the pool, as in the app and on the invite page.
//
// The words and prices are lib/pools/poolPreview.ts, held to the app's by a test.
// =============================================================

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { CompetitionBadge } from '@/components/competitions/CompetitionRail'
import { Alert } from '@/components/ui/Alert'
import { Icon } from '@/components/ui/Icon'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import type { DiscoverPool } from '@/lib/pools/discoverPool'
import { competitionNameOf, previewLines, shareMessage } from '@/lib/pools/poolPreview'
import { DiscoverPoolCard } from './DiscoverPoolCard'

const TITLE_ID = 'pool-preview-title'

export function PoolPreviewModal({ pool, now, onClose }: { pool: DiscoverPool; now: Date; onClose: () => void }) {
  const router = useRouter()
  const { showToast } = useToast()
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    if (!joining) onClose()
  }

  async function join() {
    setJoining(true)
    setError(null)
    try {
      const res = await fetch('/api/pools/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pool_code: pool.poolCode }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to join pool.')
        setJoining(false)
        return
      }
      // Still "joining" until the pool's page replaces this one, so it can't be pressed twice.
      showToast(`Joined "${data.pool_name}"!`, 'success')
      router.push(`/pools/${data.pool_id}`)
    } catch {
      setError('Something went wrong. Please try again.')
      setJoining(false)
    }
  }

  async function share() {
    // The message carries the link itself, so it goes as text alone — adding `url` would send it twice.
    const { message } = shareMessage(pool)
    if (navigator.share) {
      // Closing the share sheet rejects too; there is nothing to say about it.
      await navigator.share({ text: message }).catch(() => {})
      return
    }
    try {
      await navigator.clipboard.writeText(message)
      showToast('Invite copied', 'success')
    } catch {
      showToast('Could not copy the invite', 'error')
    }
  }

  const steps = previewLines(pool, pool, now)
  const league = competitionNameOf(pool)

  return (
    <Modal isOpen onClose={close} titleId={TITLE_ID} size="sm" className="bg-snow">
      <div className="flex shrink-0 items-center justify-between px-5 pt-2 pb-2 sm:pt-4">
        {league ? (
          <p className="flex min-w-0 items-center gap-2">
            <CompetitionBadge externalLeagueId={pool.externalLeagueId} />
            <span className="t-card-title truncate text-ink">{league}</span>
          </p>
        ) : (
          <SectionLabel>Public pool</SectionLabel>
        )}
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="grid h-9 w-9 place-items-center rounded-pill bg-surface-tertiary text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
        >
          <Icon name="xmark" size={15} weight="bold" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">
        {/* shrink-0: the column scrolls, and a clipped card would otherwise be squeezed to fit instead. */}
        <div className="shrink-0">
          <DiscoverPoolCard variant="hero" pool={pool} now={now} titleId={TITLE_ID} />
        </div>

        {steps.length > 0 && (
          <Section label="How it works">
            <ol className="flex flex-col gap-3 rounded-control bg-surface px-4 py-3">
              {steps.map((line, i) => (
                <li key={line} className="flex gap-3">
                  <span aria-hidden="true" className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-pill bg-primary-600/12 text-12 font-black text-primary-text">
                    {i + 1}
                  </span>
                  <span className="t-body min-w-0 flex-1 text-ink">{line}</span>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {pool.points.map((card) => (
          <Section key={card.title} label={card.title}>
            <dl className="rounded-control bg-surface pl-4">
              {card.rows.map((row, i) => (
                <div key={row.label} className={`flex min-h-[46px] items-center justify-between gap-3 pr-4 ${i ? 'border-t border-silver/40' : ''}`}>
                  <dt className="text-[15px] font-bold text-ink">{row.label}</dt>
                  <dd className="t-num text-[15px] text-primary-text">{row.points}</dd>
                </div>
              ))}
            </dl>
            {card.footnote && <p className="px-1 text-12 font-medium text-muted">{card.footnote}</p>}
          </Section>
        ))}
      </div>

      <div className="shrink-0 border-t border-silver/40 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {error && <Alert variant="error" className="mb-3">{error}</Alert>}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={share}
            aria-label="Share this pool"
            className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-pill bg-surface-tertiary text-ink transition-colors hover:bg-silver focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
          >
            <Icon name="square.and.arrow.up" size={20} weight="semibold" />
          </button>
          <button
            type="button"
            onClick={join}
            disabled={joining}
            className="h-[52px] flex-1 rounded-pill bg-primary-fill text-[17px] font-black text-on-primary transition-colors hover:bg-primary-fill-pressed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
          >
            {joining ? 'Joining…' : 'Join pool'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function SectionLabel({ children }: { children: string }) {
  return <p className="px-1 text-12 font-bold uppercase tracking-[1.4px] text-muted">{children}</p>
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex shrink-0 flex-col gap-2">
      <SectionLabel>{label}</SectionLabel>
      {children}
    </section>
  )
}
