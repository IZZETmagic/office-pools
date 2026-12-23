'use client'

// The preview beside (or above) each Customize Design screen: the REAL Pools card and Home card,
// drawn from the viewer's own card with the unsaved design swapped in, plus small pictures of the top
// of the pool and of the landing page. Tabs pick one (mockups: "Pool card · Home card · Pool page ·
// Landing page"); a screen shows only the tabs its settings change.

import { useState, type CSSProperties } from 'react'
import { AppPoolCard } from '@/components/pools/AppPoolCard'
import { BrandMark } from '@/components/pools/cardParts'
import { HomePoolCard } from '@/components/pools/HomePoolCard'
import { designHeaderGradient, designHeaderVars, designLook, designShade, designText, selectedTabColours, wordsOnAccent } from '@/lib/pools/design'
import { landingLook } from '@/lib/pools/landingView'
import type { WebPoolCard } from '@/lib/pools/webCard'

export type PreviewTab = 'Pool card' | 'Home card' | 'Pool page' | 'Landing page'
type Brand = NonNullable<WebPoolCard['brand']>

export function PreviewPanel({
  tabs,
  card,
  brand,
  landing,
}: {
  tabs: readonly PreviewTab[]
  /** The viewer's card for this pool; its `brand` is replaced by `brand`. */
  card: WebPoolCard
  /** The design as it stands on screen, saved or not; null shows the SportPool look. */
  brand: Brand | null
  landing: { poolName: string; memberCount: number; description: string | null; slug: string | null; prizes: (string | null)[] }
}) {
  const [active, setActive] = useState<PreviewTab>(tabs[0])
  const shown = tabs.includes(active) ? active : tabs[0]
  const drawn: WebPoolCard = { ...card, brand }

  return (
    <section aria-label="Preview" className="rounded-card bg-surface shadow-card dark:shadow-none dark:border dark:border-border-subtle p-4 flex flex-col gap-3">
      <p className="t-caption text-muted">Preview</p>
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Preview" className="flex gap-1 rounded-pill bg-mist p-1">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={t === shown}
              onClick={() => setActive(t)}
              className={`flex-1 min-w-0 truncate rounded-pill px-1.5 py-[7px] text-xs font-bold transition-colors ${
                t === shown ? 'bg-surface text-ink shadow-card dark:shadow-none' : 'text-muted hover:text-ink'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="pointer-events-none select-none" aria-hidden="true">
        {shown === 'Pool card' && <AppPoolCard card={drawn} />}
        {shown === 'Home card' && (
          <div className="flex justify-center">
            <HomePoolCard card={drawn} />
          </div>
        )}
        {shown === 'Pool page' && <PoolPagePreview poolName={card.poolName} brand={brand} league={card.externalLeagueId} />}
        {shown === 'Landing page' && <LandingPreview brand={brand} league={card.externalLeagueId} {...landing} />}
      </div>
    </section>
  )
}

/** The top of the pool as members see it (Customize Design step 3), small. */
function PoolPagePreview({ poolName, brand, league }: { poolName: string; brand: Brand | null; league: number | null }) {
  const tab = brand ? selectedTabColours(brand.color, brand.accent) : null
  // The header's own colours (light designs, step 5): white words, or dark ones on a light design.
  const vars = brand ? (designHeaderVars(designLook(brand.color, brand.accent)) as CSSProperties) : undefined
  return (
    <div className="rounded-[18px] overflow-hidden border border-border-subtle">
      <div className={brand ? 'p-3.5' : 'p-3.5 bg-surface'} style={brand ? { ...vars, background: designHeaderGradient(brand.color, brand.accent) } : undefined}>
        <div className="flex items-center gap-2.5">
          {brand ? (
            <BrandMark brand={brand} size={30} pad={3} fallback={poolName} league={league} />
          ) : (
            <span className="text-lg font-black text-ink">Sport<span className="text-primary-600">Pool</span></span>
          )}
          {brand && (
            <div className="min-w-0">
              {brand.name && <p className="truncate t-detail font-extrabold uppercase tracking-[1px] text-[color:var(--dh-80)]">{brand.name}</p>}
              <p className="truncate text-base font-black text-[color:var(--dh-text)]">{poolName}</p>
            </div>
          )}
        </div>
        <div className="mt-3 flex gap-1.5">
          {['Banter', 'Leaderboard', 'Predictions'].map((t) => {
            const on = t === 'Leaderboard'
            return (
              <span
                key={t}
                className={`rounded-pill px-2.5 py-[5px] text-xs font-bold ${
                  brand ? (on ? '' : 'bg-[color:var(--dh-tab)] text-[color:var(--dh-70)]') : on ? 'bg-primary-600/12 text-primary-700' : 'bg-mist text-muted'
                }`}
                style={brand && on && tab ? { backgroundColor: tab.fill, color: tab.ink } : undefined}
              >
                {t}
              </span>
            )
          })}
        </div>
      </div>
      <div className="h-16 bg-snow px-3.5 py-2.5 flex flex-col gap-2">
        <span className="h-2.5 w-[70%] rounded-pill bg-mist" />
        <span className="h-2.5 w-[45%] rounded-pill bg-mist" />
      </div>
    </div>
  )
}

/** The landing page's top, small: the address, the hero in the design, and the prizes. */
function LandingPreview({
  brand,
  league,
  poolName,
  memberCount,
  description,
  slug,
  prizes,
}: {
  brand: Brand | null
  league: number | null
  poolName: string
  memberCount: number
  description: string | null
  slug: string | null
  prizes: (string | null)[]
}) {
  const main = brand?.color ?? '#1B2340'
  const accent = brand?.accent ?? '#FFFFFF'
  const set = prizes.map((p, i) => ({ p, label: ['1ST', '2ND', '3RD'][i] })).filter((x) => x.p)
  // A light design draws as its landing page does (`landingLook`); every other keeps this preview's own sweep.
  const L = landingLook(main, accent)
  const look = designLook(main, accent)
  const hero = L.light
    ? { background: L.gradient, color: L.text }
    : { background: `linear-gradient(135deg, ${main} 0%, ${designShade(main, 0.3)} 45%, #000008 100%)`, color: '#FFFFFF' }
  return (
    <div className="rounded-[18px] overflow-hidden border border-border-subtle bg-[#F7F8FC]">
      <div className="bg-[#1C2030] px-3 py-2 text-xs font-semibold text-[#8B97B8] truncate">sportpool.io/play/{slug ?? 'your-address'}</div>
      <div className="px-3.5 py-[18px] text-center" style={hero}>
        {brand && (
          <div className="mb-2 flex justify-center">
            <BrandMark brand={brand} size={40} pad={3} fallback={poolName} league={league} />
          </div>
        )}
        <p className="text-xl leading-[22px] font-black">
          {brand?.name || poolName}
          {brand?.name && <span className="block truncate" style={{ color: L.highlight }}>{poolName}</span>}
        </p>
        {description && <p className="mx-auto mt-2 max-w-[300px] line-clamp-2 t-detail" style={{ color: designText(look, 0.8) }}>{description}</p>}
        <span
          className="mt-2.5 inline-block rounded-[10px] px-3.5 py-[7px] text-xs font-extrabold"
          style={L.light ? { backgroundColor: L.heroButton, color: L.onHeroButton } : { backgroundColor: accent, color: wordsOnAccent(accent, brand?.color ?? null) }}
        >
          Join the pool
        </span>
        <p className="mt-2 t-detail" style={{ color: L.t60 }}>{memberCount} {memberCount === 1 ? 'player' : 'players'}</p>
      </div>
      {set.length > 0 && (
        <div className="flex gap-1.5 p-2.5">
          {set.map(({ p, label }) => (
            <div key={label} className="flex-1 rounded-[10px] border border-[#EEF1F8] bg-white px-1 py-[7px] text-center">
              <p className="t-detail font-extrabold tracking-[0.8px] text-[#5F6B8A]">{label}</p>
              <p className="mt-0.5 font-mono text-xs font-extrabold text-[#1B2340] truncate">{p}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
