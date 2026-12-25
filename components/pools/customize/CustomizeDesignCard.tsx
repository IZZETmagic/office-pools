'use client'

// The way into Customize Design: a card in the pool's Settings tab, second under Share & Invite
// (Ryan, 2026-12-20: "a card there that says customize pool has a description of what it does").
// The whole card is the link, and it says what's on.
//
// A designed pool's card wears the design at full strength, as the pool's own card and header do
// (option A, Ryan 2026-12-25: the old faint tint "seems a little washed with colour"). A pool with
// no design keeps the plain card. The app draws the same: mobile/components/customize/CustomizeDesignCard.tsx.

import Link from 'next/link'
import { BrandMark, lookScope } from '@/components/pools/cardParts'
import { Icon } from '@/components/ui/Icon'
import { designGradient, designLook, LANDING_PAGES_OPEN, resolveDesign, type DesignLook } from '@/lib/pools/design'
import type { PoolData } from '@/app/pools/[pool_id]/types'

type CardPool = Pick<
  PoolData,
  | 'pool_id' | 'pool_name' | 'brand_name' | 'brand_emoji' | 'brand_color' | 'brand_accent' | 'brand_logo_url'
  | 'brand_slug' | 'brand_landing_on'
>

export function CustomizeDesignCard({ pool, league = null }: { pool: CardPool; league?: number | null }) {
  const brand = resolveDesign(pool, league)
  const look = brand ? designLook(brand.color, brand.accent) : null
  const landingOn = !!pool.brand_slug && pool.brand_landing_on !== false
  // The card mentions the landing page only while pool admins can have one (LANDING_PAGES_OPEN).
  const about = LANDING_PAGES_OPEN
    ? 'Your logo or picture, your colours, the pool card and a landing page to invite people.'
    : 'Your logo or picture, your colours and the pool card.'
  const surface = look
    ? `${lookScope(look)} transition-all hover:-translate-y-0.5 hover:shadow-md`
    : 'bg-surface transition-colors hover:bg-mist/40 dark:shadow-none dark:border dark:border-border-default'

  return (
    <Link
      href={`/pools/${pool.pool_id}/customize`}
      aria-label={`Customize Design: ${about}`}
      className={`flex items-center gap-3.5 rounded-card p-4 shadow-card lg:col-span-1 ${look ? 'lg:gap-5 lg:p-6' : ''} ${surface}`}
      style={brand ? { background: designGradient(brand.color, brand.accent) } : undefined}
    >
      {brand ? (
        <>
          <span className="shrink-0 lg:hidden"><BrandMark brand={brand} size={52} pad={5} fallback={pool.pool_name} league={league} /></span>
          {/* Desktop: the card is as tall as Share & Invite beside it, so the mark grows to hold the space. */}
          <span className="hidden shrink-0 lg:block"><BrandMark brand={brand} size={88} pad={7} fallback={pool.pool_name} league={league} /></span>
        </>
      ) : (
        <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-primary-600/12 text-primary-text">
          <Icon name="sparkles" size={20} weight="semibold" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={`t-section-header ${look ? '' : 'text-ink'}`} style={look ? { color: look.text } : undefined}>Customize Design</span>
        <span className={`t-body ${look ? '' : 'text-muted'}`} style={look ? { color: look.quiet } : undefined}>{about}</span>
        {(brand || landingOn) && (
          <span className="mt-1 flex flex-wrap gap-1.5">
            {brand && <Chip look={look}>ON</Chip>}
            {landingOn && <Chip look={look}>LANDING PAGE ON</Chip>}
          </span>
        )}
      </span>
      <span className={`inline-flex shrink-0 ${look ? '' : 'text-muted'}`} style={look ? { color: look.text } : undefined}>
        <Icon name="chevron.right" size={18} weight="semibold" />
      </span>
    </Link>
  )
}

/** In the design's words on its colour. On the plain card, blue: a landing page can be on before the pool has a design. */
function Chip({ look, children }: { look: DesignLook | null; children: string }) {
  return (
    <span
      className={`rounded-pill px-2 py-0.5 t-detail font-bold tracking-[0.5px] ${look ? '' : 'bg-primary-600/12 text-primary-text'}`}
      style={look ? { backgroundColor: look.chip, color: look.text } : undefined}
    >
      {children}
    </span>
  )
}
