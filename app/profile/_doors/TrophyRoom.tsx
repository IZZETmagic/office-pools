'use client'

// =============================================================
// Profile → Trophy Room — the app's two shelves (Profile hub step 4, 2026-12-19)
// =============================================================
// mobile/app/profile/trophies.tsx: "Podium finishes" (1st / 2nd / 3rd across finished pools) and
// "Badges" (the lifetime ledger, each saying which pool it came from). Tapping a badge opens its
// sheet, as in the app (BadgeDetailSheet): how it is earned, how many times, and one row per pool it
// came from, newest first, each opening that pool. A sheet on a phone and a popup on desktop, which is
// what the shared Modal does by itself. Ryan picked the sheet over the old box under the grid,
// 2026-12-22. The rules are lib/profile/trophies.ts, held to the app's by
// trophies.parity.test.ts; the read is lib/profile/trophyRead.ts.
//
// Desktop puts the podium beside the badges; a phone stacks them in the app's order.
//
// ⚠ NO "STILL TO EARN" SHELF, DELIBERATELY (the app's call): the only badge rules that exist are
// World Cup rules, and advertising them to a Premier League member shows badges nobody can earn.
//
// ⚠ THE UNLOCK DATES ARE NEVER SERVER-RENDERED. They are local dates, and a server in UTC would
// print a different day from the browser near midnight — React #418, the bug the Home greeting had.
// The sheet only exists after a click, so it is drawn in the browser alone.
// =============================================================

import Link from 'next/link'
import { useState } from 'react'

import { BP_BADGE_DEFINITIONS } from '@/app/pools/[pool_id]/analytics/bracketPickerXpSystem'
import { BADGE_DEFINITIONS } from '@/app/pools/[pool_id]/analytics/xpSystem'
import { BadgeMedallion } from '@/components/BadgeMedallion'
import { Icon } from '@/components/ui/Icon'
import { Modal } from '@/components/ui/Modal'
import { ordinal } from '@/lib/crews/words'
import { rarityTint } from '@/lib/design/badges'
import { badgeSource, earnedIn, formatBadgeName, type BadgeTally, type Podium } from '@/lib/profile/trophies'

const DEFINITIONS = new Map([...BADGE_DEFINITIONS, ...BP_BADGE_DEFINITIONS].map((b) => [b.id, b]))

/** A rarity as TEXT: the app's colours (greenText, goldText), which hold up on their own tint. */
const RARITY_TEXT: Record<string, string> = {
  Common: 'var(--sp-slate)',
  Uncommon: 'var(--success-800)',
  Rare: 'var(--primary-700)',
  'Very Rare': 'var(--sp-rarity-vrare)',
  Legendary: 'var(--accent-800)',
}

/** The app's three podium colours: gold, the silver it hand-mixes, and bronze. */
const SILVER = '#A7B0C4'
const medalOf = (rank: 1 | 2 | 3) => (rank === 1 ? 'var(--sp-accent)' : rank === 2 ? SILVER : 'var(--sp-bronze)')

function Shelf({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-12 font-bold uppercase tracking-[0.06em] text-muted">{title}</h2>
      {children}
    </section>
  )
}

function Note({ text }: { text: string }) {
  return <p className="rounded-card bg-surface p-6 text-center text-13 font-medium text-muted">{text}</p>
}

function PodiumCard({ podium }: { podium: Podium }) {
  const steps = [
    { rank: 2 as const, count: podium.second, height: 'h-10', ground: 'bg-mist' },
    { rank: 1 as const, count: podium.first, height: 'h-[60px]', ground: '' },
    { rank: 3 as const, count: podium.third, height: 'h-7', ground: 'bg-mist' },
  ]
  return (
    <div className="flex flex-col gap-4 rounded-card bg-surface border border-border-subtle p-4">
      <div className="flex items-end gap-2" role="img" aria-label={`${podium.first} first, ${podium.second} second, ${podium.third} third`}>
        {steps.map((s) => (
          <div key={s.rank} className="flex flex-1 flex-col items-center gap-1.5">
            <span
              className={`flex items-center justify-center rounded-pill text-16 font-black text-white ${s.rank === 1 ? 'h-[46px] w-[46px]' : 'h-[38px] w-[38px]'}`}
              style={{ background: medalOf(s.rank) }}
            >
              {s.rank}
            </span>
            <span
              className={`flex self-stretch items-center justify-center rounded-t-lg text-16 font-black text-ink ${s.height} ${s.ground}`}
              style={s.rank === 1 ? { background: 'var(--sp-accent-light)' } : undefined}
            >
              ×{s.count}
            </span>
          </div>
        ))}
      </div>
      {podium.finishes.length === 0 ? (
        <p className="text-center text-12 font-medium text-muted">
          Finish in the top three of a pool and it lands here when the pool ends.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {podium.finishes.map((f) => (
            <li key={f.poolId} className="flex items-center gap-2.5">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-pill" style={{ background: medalOf(f.rank) }} />
              <span className="flex-1 min-w-0 truncate text-13 font-bold text-ink">{f.poolName}</span>
              <span className="text-12 font-medium text-muted">
                {ordinal(f.rank)} of {f.field}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function formatUnlockDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * The badge's sheet — the app's BadgeDetailSheet in its Trophy Room form: the medallion, its rarity and
 * count, how it is earned, and the pools it came from. The XP bonus is left out, as in the app: XP is
 * per pool, so a lifetime shelf has no one figure.
 */
function BadgeSheet({ badge, onClose }: { badge: BadgeTally; onClose: () => void }) {
  const def = DEFINITIONS.get(badge.id)
  const rows = earnedIn(badge)
  return (
    <Modal isOpen onClose={onClose} size="sm" titleId="badge-sheet-title">
      <div className="relative flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pb-6 pt-2 sm:px-6 sm:pt-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-2 sm:right-6 sm:top-6 flex h-8 w-8 items-center justify-center rounded-pill bg-mist text-ink transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
        >
          <Icon name="xmark" size={12} weight="semibold" />
        </button>

        <div className="flex flex-col items-center gap-2">
          <BadgeMedallion id={badge.id} emoji={def?.emoji ?? '🏅'} size={128} />
          <h2 id="badge-sheet-title" className="text-center text-20 font-bold text-ink">
            {formatBadgeName(badge.id)}
          </h2>
          <div className="flex items-center gap-1">
            {def ? (
              <span
                className="rounded-pill px-2 py-0.5 text-10 font-bold tracking-[0.04em]"
                style={{ color: RARITY_TEXT[def.rarity] ?? RARITY_TEXT.Common, background: rarityTint(def.rarity) }}
              >
                {def.rarity.toUpperCase()}
              </span>
            ) : null}
            <span className="rounded-pill bg-primary-fill px-2 py-0.5 text-11 font-bold text-on-primary">{badge.count}×</span>
          </div>
        </div>

        {def ? (
          <div className="flex flex-col gap-1 rounded-control border border-primary-600/15 bg-primary-600/[0.06] p-3">
            <span className="text-11 font-semibold uppercase tracking-[0.05em] text-primary-700">How you earned it</span>
            <p className="text-14 leading-5 text-ink">{def.condition}</p>
          </div>
        ) : null}

        {rows.length > 0 ? (
          <div className="flex flex-col">
            <span className="pb-1 text-11 font-semibold uppercase tracking-[0.05em] text-muted">Earned in</span>
            <ul className="flex flex-col">
              {rows.map((row, i) => (
                <li key={row.poolId} className={i === 0 ? '' : 'border-t border-border-subtle'}>
                  <Link
                    href={`/pools/${row.poolId}`}
                    className="flex items-center gap-2.5 py-3 transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40 rounded-inset"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-14 font-bold text-ink">{row.poolName ?? 'A pool'}</span>
                      {row.entryNames.length > 0 ? (
                        <span className="truncate text-12 font-medium text-muted">{row.entryNames.join(' · ')}</span>
                      ) : null}
                    </span>
                    <span className="text-12 font-medium text-muted">{formatUnlockDate(row.unlockedAt)}</span>
                    <Icon name="chevron.right" size={11} weight="semibold" className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}

export function TrophyRoom({ badges, podium }: { badges: BadgeTally[] | null; podium: Podium | null }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const open = badges?.find((b) => b.id === openId) ?? null
  const total = badges ? badges.reduce((s, b) => s + b.count, 0) : null

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start">
      <Shelf title="Podium finishes">
        {podium ? <PodiumCard podium={podium} /> : <Note text="Your podium finishes couldn't load. Refresh to try again." />}
      </Shelf>

      <Shelf title={total ? `Badges · ${total}` : 'Badges'}>
        {badges === null ? (
          <Note text="Your badges couldn't load. Refresh to try again." />
        ) : badges.length === 0 ? (
          <Note text="No badges yet. You earn them by making great predictions in your pools." />
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {badges.map((badge) => (
              <button
                key={badge.id}
                type="button"
                onClick={() => setOpenId(badge.id)}
                aria-haspopup="dialog"
                aria-label={`${formatBadgeName(badge.id)}, earned ${badge.count} times`}
                className="relative flex flex-col items-center gap-0.5 rounded-control bg-surface px-2 py-4 transition-colors hover:bg-mist/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
              >
                <BadgeMedallion id={badge.id} emoji={DEFINITIONS.get(badge.id)?.emoji ?? '🏅'} size={44} />
                <span className="mt-1 max-w-full truncate text-12 font-bold text-ink">{formatBadgeName(badge.id)}</span>
                <span className="max-w-full truncate text-11 font-medium text-muted">{badgeSource(badge)}</span>
                <span className="absolute top-1 right-1 rounded-pill bg-primary-fill px-1.5 text-10 font-bold text-on-primary">
                  {badge.count}×
                </span>
              </button>
            ))}
          </div>
        )}
      </Shelf>

      {open ? <BadgeSheet badge={open} onClose={() => setOpenId(null)} /> : null}
    </div>
  )
}
