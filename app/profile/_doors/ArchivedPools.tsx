'use client'

// Profile → Archived Pools (the hub's settings door). Moved as it was from the old Archived Pools tab
// (app/profile/ProfilePage.tsx, retired 2026-12-19); the app's twin is mobile/app/settings/archived-pools.tsx.

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

// Archived pools (migration 040) are read-only and excluded from every
// cross-pool stat and from the Trophy Case until restored. They live here
// rather than anywhere prominent — an archived pool is the exception.
//
// Every member sees this list, not just admins: a pool vanishing for fourteen
// people with no explanation is the thing the archive replaced. Only an admin
// gets the Restore button (Ryan's call 2026-07-30).
type ArchivedPoolRow = {
  pool_id: string
  pool_name: string
  archived_at: string
  role: string
  archived_by_name: string | null
}

export function ArchivedPools({ userId }: { userId: string }) {
  const [rows, setRows] = useState<ArchivedPoolRow[] | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    // `!inner` + `.not(...)` so the filter applies to the outer rows; a
    // left-join would return every membership with a null pool.
    const { data } = await createClient()
      .from('pool_members')
      .select('role, pool:pools!inner(pool_id, pool_name, archived_at, archived_by)')
      .eq('user_id', userId)
      .not('pool.archived_at', 'is', null)

    // PostgREST types an embedded row as either the object or a one-element
    // array depending on how it infers the relationship, so normalise both.
    type EmbeddedPool = {
      pool_id: string
      pool_name: string
      archived_at: string
      archived_by: string | null
    }
    type MembershipRow = { role: string; pool: EmbeddedPool | EmbeddedPool[] }

    const list = ((data ?? []) as unknown as MembershipRow[]).map(r => {
      const p = Array.isArray(r.pool) ? r.pool[0] : r.pool
      return {
        pool_id: p.pool_id,
        pool_name: p.pool_name,
        archived_at: p.archived_at,
        role: r.role,
        archived_by: p.archived_by,
      }
    })

    // Resolve the archiver's display name in one query rather than per row.
    const actorIds = [...new Set(list.map(l => l.archived_by).filter((v): v is string => Boolean(v)))]
    const names = new Map<string, string>()
    if (actorIds.length > 0) {
      const { data: users } = await createClient()
        .from('users')
        .select('user_id, username, full_name')
        .in('user_id', actorIds)
      for (const u of (users ?? []) as { user_id: string; username: string | null; full_name: string | null }[]) {
        names.set(u.user_id, u.full_name || u.username || 'an admin')
      }
    }

    setRows(
      list
        .map(l => ({ ...l, archived_by_name: l.archived_by ? names.get(l.archived_by) ?? null : null }))
        .sort((a, b) => b.archived_at.localeCompare(a.archived_at)),
    )
  }, [userId])

  useEffect(() => {
    // load() sets state asynchronously (after awaits), not synchronously
    // during the effect, so this does not cascade renders.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  async function handleRestore(poolId: string) {
    setRestoringId(poolId)
    setError(null)
    const res = await fetch(`/api/pools/${poolId}/restore`, { method: 'POST' })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(body?.error || 'Could not restore that pool.')
      setRestoringId(null)
      return
    }
    await load()
    setRestoringId(null)
  }

  if (rows === null) {
    return <p className="text-sm text-muted">Loading…</p>
  }

  if (rows.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-sm text-muted">
          No archived pools. When an admin archives a pool you&apos;re in, it moves here — nothing
          gets deleted.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        These pools are archived. Everything in them is kept, but they&apos;re read-only and
        don&apos;t count toward your trophies or stats until an admin restores them.
      </p>

      {error && (
        <div className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800">
          {error}
        </div>
      )}

      <ul className="space-y-3">
        {rows.map(row => (
          <li
            key={row.pool_id}
            /* bg-surface, not the page's snow. The row had a border and no fill,
               so it sat at exactly the page colour and a stack of them read as
               one block with hairlines through it. Separation in this design
               system comes from the snow/surface value step — the shadow is
               almost invisible by design — so the fill is what does the work. */
            className="relative flex items-center justify-between gap-4 rounded-control border border-border-default bg-surface shadow-card dark:shadow-none p-4 transition-colors hover:bg-mist focus-within:bg-mist"
          >
            {/* Stretched link: the anchor's ::after covers the card, so the whole
                card is the target and highlights as one — rather than only the
                name reacting, which read as the sole clickable thing. An <a>
                cannot wrap the Restore <button> (invalid, and it swallows the
                click), and this gets the same hit area without nesting. Restore
                sits above it on z-10 so it still receives its own clicks. */}
            <div className="min-w-0">
              <Link
                href={`/pools/${row.pool_id}`}
                className="font-semibold text-ink truncate block after:absolute after:inset-0 after:rounded-control focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40 rounded-control"
              >
                {row.pool_name}
              </Link>
              <p className="text-sm text-muted">
                Archived
                {row.archived_by_name ? ` by ${row.archived_by_name}` : ''} on{' '}
                {new Date(row.archived_at).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
            {row.role === 'admin' ? (
              <button
                onClick={() => handleRestore(row.pool_id)}
                disabled={restoringId === row.pool_id}
                className="relative z-10 shrink-0 rounded-chip bg-primary-fill px-3 py-1.5 text-sm font-semibold text-on-primary disabled:opacity-50"
              >
                {restoringId === row.pool_id ? 'Restoring…' : 'Restore'}
              </button>
            ) : (
              <span className="relative z-10 shrink-0 text-xs text-muted">Admin can restore</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
