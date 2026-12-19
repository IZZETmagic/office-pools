'use client'

// Profile → Trophy Room (the hub's door). Moved as it was from the old Trophy Case tab
// (app/profile/ProfilePage.tsx, retired 2026-12-19). The app's Trophy Room also has a podium shelf
// and a per-badge list — step 4 of drafts/2026-12-19_profile_web_hub_plan.md.

import { useState, useMemo, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/Card'
import { BADGE_DEFINITIONS, type BadgeDefinition } from '@/app/pools/[pool_id]/analytics/xpSystem'
import { BP_BADGE_DEFINITIONS } from '@/app/pools/[pool_id]/analytics/bracketPickerXpSystem'
import { BadgeMedallion } from '@/components/BadgeMedallion'

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

// Trophy Case — lifetime cumulative badge counts from the append-only
// badge_unlocks ledger (read directly; RLS lets a member read their own pools'
// unlocks). Top Dog is excluded — it's a transient "held while #1" trophy.
const TRANSIENT_BADGE_IDS = new Set(['top_dog'])
const ALL_BADGE_DEFS: Record<string, BadgeDefinition> = Object.fromEntries(
  [...BADGE_DEFINITIONS, ...BP_BADGE_DEFINITIONS].map(b => [b.id, b]),
)
type BadgeUnlockRow = { badge_id: string; unlocked_at: string; pool_name: string | null }

export function TrophyCase({ userId }: { userId: string }) {
  const [rows, setRows] = useState<BadgeUnlockRow[] | null>(null)
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      // One row per unlock, newest first, with the pool name resolved via the
      // badge_unlocks -> pools FK. RLS: a member can read their own pools' unlocks.
      //
      // Archived pools are excluded (migration 040): an archived pool stops
      // counting toward trophies until it is restored. `!inner` makes the
      // embedded pools row a join rather than a left-join, so `.is()` on it
      // actually filters the outer rows — without `!inner` the badge_unlocks
      // row survives with a null pool and the count stays wrong.
      //
      // The ledger itself stays append-only; this filters at READ, which is
      // what makes restore exact rather than approximate.
      const { data } = await createClient()
        .from('badge_unlocks')
        .select('badge_id, unlocked_at, pool:pools!inner(pool_name, archived_at)')
        .eq('user_id', userId)
        .is('pool.archived_at', null)
        .order('unlocked_at', { ascending: false })
      if (cancelled) return
      type Raw = { badge_id: string; unlocked_at: string; pool: { pool_name: string | null } | { pool_name: string | null }[] | null }
      const mapped: BadgeUnlockRow[] = ((data ?? []) as Raw[]).map((r) => ({
        badge_id: r.badge_id,
        unlocked_at: r.unlocked_at,
        pool_name: Array.isArray(r.pool) ? (r.pool[0]?.pool_name ?? null) : (r.pool?.pool_name ?? null),
      }))
      setRows(mapped)
    })()
    return () => {
      cancelled = true
    }
  }, [userId])

  const { earned, totalTrophies } = useMemo(() => {
    if (!rows) return { earned: [] as { id: string; count: number; def: BadgeDefinition }[], totalTrophies: 0 }
    const counts = new Map<string, number>()
    for (const r of rows) {
      if (TRANSIENT_BADGE_IDS.has(r.badge_id)) continue
      counts.set(r.badge_id, (counts.get(r.badge_id) ?? 0) + 1)
    }
    const list = [...counts.entries()]
      .map(([id, count]) => ({ id, count, def: ALL_BADGE_DEFS[id] }))
      .filter((x): x is { id: string; count: number; def: BadgeDefinition } => Boolean(x.def))
      .sort((a, b) => b.count - a.count || a.def.name.localeCompare(b.def.name))
    return { earned: list, totalTrophies: list.reduce((s, e) => s + e.count, 0) }
  }, [rows])

  const selectedDef = selectedBadgeId ? ALL_BADGE_DEFS[selectedBadgeId] : null
  const selectedUnlocks = useMemo(
    () => (selectedBadgeId && rows ? rows.filter(r => r.badge_id === selectedBadgeId) : []),
    [selectedBadgeId, rows],
  )
  // Group by pool — a multi-entry pool otherwise repeats its name once per entry.
  const groupedUnlocks = useMemo(() => {
    const m = new Map<string, { count: number; latest: string }>()
    for (const u of selectedUnlocks) {
      const key = u.pool_name ?? 'A pool'
      const cur = m.get(key)
      if (cur) {
        cur.count += 1
        if (u.unlocked_at > cur.latest) cur.latest = u.unlocked_at
      } else {
        m.set(key, { count: 1, latest: u.unlocked_at })
      }
    }
    return [...m.entries()]
      .map(([pool, v]) => ({ pool, count: v.count, latest: v.latest }))
      .sort((a, b) => b.count - a.count || a.pool.localeCompare(b.pool))
  }, [selectedUnlocks])

  return (
    <div className="space-y-6" style={{ animation: 'fadeUp 0.3s ease both' }}>
      {/* The page's own title is the door's ("Trophy Room", DoorPage). This line is what it holds. */}
      <p className="text-muted text-sm">
        {rows && earned.length > 0
          ? `${earned.length} badge${earned.length === 1 ? '' : 's'} · ${totalTrophies} earned across all your pools`
          : "Every badge you've earned, across all your pools"}
      </p>
      {rows === null ? (
        <Card>
          <p className="text-sm text-muted py-3 text-center">Loading achievements…</p>
        </Card>
      ) : earned.length === 0 ? (
        <Card>
          <p className="text-sm text-muted py-4 text-center">
            No trophies yet — earn badges by making great predictions.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3">
          {earned.map(({ id, count, def }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedBadgeId(id)}
              title={`${def.condition} — tap for details`}
              className="relative rounded-control border border-border-default bg-surface p-2.5 sm:p-3 text-center transition-transform hover:scale-[1.03] focus:outline-none focus:ring-2 focus:ring-primary-400"
            >
              <BadgeMedallion id={id} emoji={def.emoji} size={46} className="mx-auto" />
              <p className="text-[10px] sm:text-xs font-semibold mt-1.5 leading-tight text-ink">{def.name}</p>
              <p className="text-[9px] sm:text-[10px] text-muted mt-0.5">{def.rarity}</p>
              {/* count last-in-DOM + z-10 so the medallion can never paint over it;
                  solid primary bg (no alpha modifier) so it's always visible in both themes */}
              <span
                /* The number of times a badge was earned is the one thing on
                   this card that is not the same for everybody, so it should
                   not be the smallest thing on it. Pulled off the corner too —
                   top-1 right-1 tucked it into the card's own radius, which is
                   what made it read as a decoration rather than a count.

                   Equal height and min-width make it a circle at one or two
                   digits and let it stretch only past that, so it never clips.
                   The × is gone: two glyphs could not sit in a circle without
                   shrinking the number, and a pill on a badge already reads as
                   a count. */
                className="absolute top-2 right-2 z-10 inline-flex items-center justify-center h-6 min-w-6 sm:h-7 sm:min-w-7 px-1 text-xs sm:text-sm font-bold rounded-pill bg-primary-fill text-on-primary leading-none shadow-sm"
              >
                {count}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Per-badge timeline — which pool + when each unlock happened.
          Portalled to <body>. `fixed inset-0` was dimming only the Trophy Case
          section, because this tab's wrapper carries
          `animation: fadeUp ... both` — fadeUp animates a transform, `both`
          makes the final frame stick, and a transformed ancestor becomes the
          containing block for `position: fixed`. So the overlay was fixed to
          the panel rather than the viewport. Escaping the subtree fixes it at
          the source; four panels use that animation, so any modal rendered
          inside one has the same problem. */}
      {selectedDef && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4"
          onClick={() => setSelectedBadgeId(null)}
        >
          <div className="w-full sm:max-w-md" onClick={e => e.stopPropagation()}>
            <Card className="max-h-[80vh] overflow-y-auto rounded-t-2xl sm:rounded-card">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <BadgeMedallion id={selectedBadgeId ?? ''} emoji={selectedDef.emoji} size={40} />
                  <div className="min-w-0">
                    <p className="font-bold text-ink truncate">{selectedDef.name}</p>
                    <p className="text-xs text-muted">{selectedDef.condition}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBadgeId(null)}
                  className="text-muted hover:text-muted shrink-0 text-lg leading-none"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
              <p className="text-[11px] font-semibold text-muted uppercase tracking-wide mb-2">
                Earned {selectedUnlocks.length}× across {groupedUnlocks.length} pool{groupedUnlocks.length === 1 ? '' : 's'}
              </p>
              <ul className="space-y-0">
                {groupedUnlocks.map(g => (
                  <li
                    key={g.pool}
                    className="flex items-center justify-between gap-2 text-sm py-2 border-b border-border-default last:border-0"
                  >
                    <span className="font-medium text-ink truncate flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{g.pool}</span>
                      {g.count > 1 && (
                        <span className="text-[10px] font-bold text-muted shrink-0">×{g.count}</span>
                      )}
                    </span>
                    <span className="text-xs text-muted shrink-0">{formatDate(g.latest)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
