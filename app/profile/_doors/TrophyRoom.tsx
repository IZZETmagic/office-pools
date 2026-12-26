'use client'

// =============================================================
// Profile → Trophy Room: the app's shelves
// =============================================================
// mobile/app/profile/trophies.tsx: "Podium finishes" (1st / 2nd / 3rd across finished pools), "League
// trophies" (Pick'em and Showdown, migration 225, worded by lib/league/trophies.ts) and "World Cup
// badges" (the lifetime ledger, held to the app's rules by trophies.parity.test.ts). Tapping a trophy
// or a badge opens its sheet (AwardSheet): how it is earned, how many times, and one row per pool it
// came from, each opening that pool. The reads are lib/profile/trophyRead.ts.
//
// Desktop puts the podium beside the shelves; a phone stacks them in the app's order.
//
// ⚠ NO "STILL TO WIN" HERE. What you can still win depends on the pool, so it is on each pool's Form
// tab. A World Cup badge cannot be won by anybody any more.
//
// ⚠ THE UNLOCK DATES ARE NEVER SERVER-RENDERED. They are local dates, and a server in UTC would
// print a different day from the browser near midnight — React #418, the bug the Home greeting had.
// The sheet only exists after a click, so it is drawn in the browser alone. A league trophy's weeks
// and months are words from the server, so they have no such trap.
// =============================================================

import { useState } from 'react'

import { BP_BADGE_DEFINITIONS } from '@/app/pools/[pool_id]/analytics/bracketPickerXpSystem'
import { BADGE_DEFINITIONS } from '@/app/pools/[pool_id]/analytics/xpSystem'
import { BadgeMedallion } from '@/components/BadgeMedallion'
import { CompetitionBadge } from '@/components/competitions/CompetitionRail'
import { AwardSheet, MetalTag } from '@/components/trophies/AwardSheet'
import { TrophyArt } from '@/components/trophies/TrophyArt'
import { ordinal } from '@/lib/crews/words'
import { METAL_COLOR, rarityTint } from '@/lib/design/badges'
import type { RoomTrophy } from '@/lib/league/trophies'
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

/** The app's three podium colours. */
const medalOf = (rank: 1 | 2 | 3) => (rank === 1 ? METAL_COLOR.gold : rank === 2 ? METAL_COLOR.silver : METAL_COLOR.bronze)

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
 * A World Cup badge's sheet: the medallion, its rarity and count, how it is earned, and the pools it came
 * from. The XP bonus is left out, as in the app: XP is per pool, so a lifetime shelf has no one figure.
 */
function BadgeSheet({ badge, onClose }: { badge: BadgeTally; onClose: () => void }) {
  const def = DEFINITIONS.get(badge.id)
  return (
    <AwardSheet
      art={<BadgeMedallion id={badge.id} emoji={def?.emoji ?? '🏅'} size={128} />}
      name={formatBadgeName(badge.id)}
      tag={
        def ? (
          <span
            className="rounded-pill px-2 py-0.5 text-10 font-bold tracking-[0.04em]"
            style={{ color: RARITY_TEXT[def.rarity] ?? RARITY_TEXT.Common, background: rarityTint(def.rarity) }}
          >
            {def.rarity.toUpperCase()}
          </span>
        ) : null
      }
      count={badge.count}
      rule={def?.condition ?? null}
      rows={earnedIn(badge).map((row) => ({
        key: row.poolId,
        title: row.poolName ?? 'A pool',
        detail: row.entryNames.join(' · '),
        aside: formatUnlockDate(row.unlockedAt),
        href: `/pools/${row.poolId}`,
      }))}
      onClose={onClose}
    />
  )
}

/** A league trophy's sheet: its metal and count, the rule, and each pool with the weeks it was won in. */
function LeagueTrophySheet({ trophy, onClose }: { trophy: RoomTrophy; onClose: () => void }) {
  return (
    <AwardSheet
      art={<TrophyArt id={trophy.id} size={128} />}
      name={trophy.name}
      tag={<MetalTag metal={trophy.metal} />}
      count={trophy.count}
      rule={trophy.rule}
      rows={trophy.pools.map((p) => ({
        key: p.poolId,
        lead: <CompetitionBadge externalLeagueId={p.league} size={32} />,
        title: p.poolName,
        detail: [p.when, ...p.entryNames].join(' · '),
        aside: `${p.count}×`,
        // Its Form tab, where the same trophies are.
        href: p.canOpen ? `/pools/${p.poolId}?tab=analytics` : undefined,
      }))}
      onClose={onClose}
    />
  )
}

/** One tile on either shelf. */
function Tile({
  art,
  name,
  source,
  count,
  leagues = [],
  onOpen,
}: {
  art: React.ReactNode
  name: string
  source: string
  count: number
  leagues?: number[]
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`${name}, earned ${count} ${count === 1 ? 'time' : 'times'}`}
      className="relative flex flex-col items-center gap-0.5 rounded-control bg-surface px-2 py-4 transition-colors hover:bg-mist/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
    >
      {art}
      <span className="mt-1 max-w-full line-clamp-2 text-center text-12 font-bold leading-tight text-ink">{name}</span>
      <span className="max-w-full truncate text-11 font-medium text-muted">{source}</span>
      <span className="absolute top-1 left-1 flex flex-col gap-0.5">
        {leagues.map((league) => (
          <CompetitionBadge key={league} externalLeagueId={league} size={20} />
        ))}
      </span>
      <span className="absolute top-1 right-1 rounded-pill bg-primary-fill px-1.5 text-10 font-bold text-on-primary">{count}×</span>
    </button>
  )
}

const ART = 56
const GRID = 'grid grid-cols-3 sm:grid-cols-4 gap-2'
const total = (xs: { count: number }[] | null) => (xs ? xs.reduce((s, x) => s + x.count, 0) : 0)
const shelfTitle = (name: string, n: number) => (n > 0 ? `${name} · ${n}` : name)

export function TrophyRoom({
  trophies,
  badges,
  podium,
}: {
  trophies: RoomTrophy[] | null
  badges: BadgeTally[] | null
  podium: Podium | null
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [openTrophyId, setOpenTrophyId] = useState<string | null>(null)
  const open = badges?.find((b) => b.id === openId) ?? null
  const openTrophy = trophies?.find((t) => t.id === openTrophyId) ?? null

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start">
      <Shelf title="Podium finishes">
        {podium ? <PodiumCard podium={podium} /> : <Note text="Your podium finishes couldn't load. Refresh to try again." />}
      </Shelf>

      <div className="flex flex-col gap-6">
        <Shelf title={shelfTitle('League trophies', total(trophies))}>
          {trophies === null ? (
            <Note text="Your trophies couldn't load. Refresh to try again." />
          ) : trophies.length === 0 ? (
            <Note text="No trophies yet. You win them in Pick'em and Showdown pools." />
          ) : (
            <div className={GRID}>
              {trophies.map((t) => (
                <Tile
                  key={t.id}
                  art={<TrophyArt id={t.id} size={ART} />}
                  name={t.name}
                  source={t.pools.length === 1 ? t.pools[0].poolName : `${t.pools.length} pools`}
                  count={t.count}
                  leagues={t.leagues}
                  onOpen={() => setOpenTrophyId(t.id)}
                />
              ))}
            </div>
          )}
        </Shelf>

        {/* Every badge is a World Cup badge, and that World Cup is over: with none, there is no shelf to
            fill, so there is no shelf. */}
        {badges === null || badges.length > 0 ? (
          <Shelf title={shelfTitle('World Cup badges', total(badges))}>
            {badges === null ? (
              <Note text="Your badges couldn't load. Refresh to try again." />
            ) : (
              <div className={GRID}>
                {badges.map((badge) => (
                  <Tile
                    key={badge.id}
                    art={<BadgeMedallion id={badge.id} emoji={DEFINITIONS.get(badge.id)?.emoji ?? '🏅'} size={ART} />}
                    name={formatBadgeName(badge.id)}
                    source={badgeSource(badge)}
                    count={badge.count}
                    onOpen={() => setOpenId(badge.id)}
                  />
                ))}
              </div>
            )}
          </Shelf>
        ) : null}
      </div>

      {open ? <BadgeSheet badge={open} onClose={() => setOpenId(null)} /> : null}
      {openTrophy ? <LeagueTrophySheet trophy={openTrophy} onClose={() => setOpenTrophyId(null)} /> : null}
    </div>
  )
}
