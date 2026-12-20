'use client'

// The way into Customize Design: a card in the pool's Settings tab, second under Share & Invite
// (Ryan, 2026-12-20: "a card there that says customize pool has a description of what it does").
// The whole card is the link. It shows the pool's own mark when it has a design, and says what's on.

import Link from 'next/link'
import { BrandMark } from '@/components/pools/cardParts'
import { Icon } from '@/components/ui/Icon'
import { LANDING_PAGES_OPEN, hasCustomDesign, normalizeHex } from '@/lib/pools/design'
import type { PoolData } from '@/app/pools/[pool_id]/types'

export function CustomizeDesignCard({ pool }: { pool: PoolData }) {
  const color = normalizeHex(pool.brand_color)
  const brand = hasCustomDesign(pool)
    ? { name: pool.brand_name!.trim(), color: color!, accent: normalizeHex(pool.brand_accent), logoUrl: pool.brand_logo_url, emoji: pool.brand_emoji }
    : null
  const landingOn = !!pool.brand_slug && pool.brand_landing_on !== false
  // Until landing pages open to pool admins (build plan steps 7–9), the card doesn't offer one.
  const about = LANDING_PAGES_OPEN
    ? 'Your logo or picture, your colours, the pool card and a landing page to invite people.'
    : 'Your logo or picture, your colours and the pool card.'

  return (
    <Link
      href={`/pools/${pool.pool_id}/customize`}
      aria-label={`Customize Design: ${about}`}
      className="flex items-center gap-3.5 rounded-card bg-surface p-4 shadow-card transition-colors hover:bg-mist/40 dark:shadow-none dark:border dark:border-border-default lg:col-span-1"
      style={brand ? { backgroundImage: `linear-gradient(135deg, ${brand.color}26 0%, transparent 70%)` } : undefined}
    >
      {brand ? (
        <BrandMark brand={brand} size={40} pad={4} />
      ) : (
        <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-primary-600/12 text-primary-text">
          <Icon name="sparkles" size={20} weight="semibold" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="t-section-header text-ink">Customize Design</span>
        <span className="t-body text-muted">{about}</span>
        {(brand || landingOn) && (
          <span className="mt-1 flex flex-wrap gap-1.5">
            {brand && <span className="rounded-pill bg-success-500/14 px-2 py-0.5 t-detail font-bold tracking-[0.5px] text-green-text">ON</span>}
            {landingOn && <span className="rounded-pill bg-primary-600/12 px-2 py-0.5 t-detail font-bold tracking-[0.5px] text-primary-text">LANDING PAGE ON</span>}
          </span>
        )}
      </span>
      <Icon name="chevron.right" size={18} weight="semibold" className="text-muted" />
    </Link>
  )
}
