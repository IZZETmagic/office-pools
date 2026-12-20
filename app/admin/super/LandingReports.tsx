'use client'

import { useCallback, useEffect, useState } from 'react'
import { useToast } from '@/components/ui/Toast'

// =============================================================
// Super Admin → Customize Design → Reports (Customize Design step 9 — migration 220)
// =============================================================
// One row per pool with open "Report this page" reports, or taken down. Open page ↗ · Turn page
// off (visitors see "This page isn't available"; the pool carries on) · Dismiss; a page that's off
// has Turn back on. Mockup: Customize Design canvas → More screens → Super Admin reports. Hidden
// when there's nothing to act on.
// =============================================================

type Row = {
  poolId: string
  poolName: string
  slug: string | null
  open: number
  reason: string | null
  details: string[]
  firstAt: string | null
  takenDownAt: string | null
}

function ago(iso: string | null): string {
  if (!iso) return '—'
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3_600_000)
  if (h < 1) return 'Just now'
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`
  const d = Math.floor(h / 24)
  return d < 7 ? `${d} day${d === 1 ? '' : 's'} ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

const BTN = 'h-[34px] rounded-pill px-3 text-xs font-bold whitespace-nowrap disabled:opacity-50'

export function LandingReports() {
  const { showToast } = useToast()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/landing-reports', { cache: 'no-store' })
    const json = (await res.json().catch(() => ({}))) as { rows?: Row[] }
    setRows(res.ok ? (json.rows ?? []) : [])
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const act = async (poolId: string, action: 'take_down' | 'restore' | 'dismiss') => {
    setBusy(`${poolId}:${action}`)
    try {
      const res = await fetch('/api/admin/landing-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ poolId, action }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) showToast(json.error ?? 'That didn’t work. Try again.', 'error')
      else showToast(action === 'take_down' ? 'Page turned off.' : action === 'restore' ? 'Page turned back on.' : 'Reports dismissed.', 'success')
      await load()
    } finally {
      setBusy(null)
    }
  }

  if (!rows?.length) return null
  const openCount = rows.filter((r) => r.open > 0 && !r.takenDownAt).length

  const actions = (r: Row) =>
    r.takenDownAt ? (
      <>
        <span className="rounded-pill bg-danger-500/15 px-2.5 py-1 text-xs font-extrabold text-red-text">TURNED OFF</span>
        <button type="button" disabled={busy !== null} onClick={() => act(r.poolId, 'restore')} className={`${BTN} border border-border-default bg-surface text-ink`}>
          Turn back on
        </button>
      </>
    ) : (
      <>
        {r.slug ? (
          <a href={`/play/${r.slug}`} target="_blank" rel="noopener noreferrer" className={`${BTN} inline-flex items-center border border-border-default bg-surface text-ink`}>
            Open page ↗
          </a>
        ) : null}
        <button type="button" disabled={busy !== null} onClick={() => act(r.poolId, 'take_down')} className={`${BTN} bg-danger-fill text-on-danger`}>
          Turn page off
        </button>
        <button type="button" disabled={busy !== null} onClick={() => act(r.poolId, 'dismiss')} className={`${BTN} text-muted hover:text-ink`}>
          Dismiss
        </button>
      </>
    )

  return (
    <section className="mb-8">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold sp-heading sp-text-ink">Reports</h3>
          <p className="mt-0.5 text-sm sp-body sp-text-slate">From “Report this page” on landing pages.</p>
        </div>
        {openCount ? <span className="rounded-pill bg-primary-600/10 px-2.5 py-1 text-xs font-extrabold text-primary-text">{openCount} OPEN</span> : null}
      </div>

      {/* Phones: cards */}
      <div className="space-y-3 sm:hidden">
        {rows.map((r) => (
          <div key={r.poolId} className="sp-card sp-bg-surface flex flex-col gap-2 border border-border-default p-4">
            <div>
              <p className="font-extrabold sp-text-ink">{r.poolName}</p>
              {r.slug ? <p className="truncate font-mono text-xs sp-text-slate">sportpool.io/play/{r.slug}</p> : null}
            </div>
            {r.reason ? (
              <p className="text-sm sp-text-ink">
                {r.reason} · {r.open} report{r.open === 1 ? '' : 's'} · {ago(r.firstAt)}
              </p>
            ) : null}
            {r.details.map((d, i) => (
              <p key={i} className="text-xs italic sp-text-slate">“{d}”</p>
            ))}
            <div className="flex flex-wrap items-center gap-1.5">{actions(r)}</div>
          </div>
        ))}
      </div>

      {/* Desktop: the table */}
      <div className="hidden overflow-hidden rounded-card border border-border-default bg-surface sm:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-snow">
              {[
                ['Pool', 'text-left'],
                ['Reason', 'text-left'],
                ['Reports', 'text-center'],
                ['First report', 'text-left'],
                ['', 'text-right'],
              ].map(([t, a], i) => (
                <th key={i} scope="col" className={`whitespace-nowrap px-4 py-3 t-caption sp-text-slate ${a}`}>
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.poolId} className="border-t border-border-subtle align-top">
                <td className="px-4 py-3.5">
                  <span className="block font-extrabold sp-text-ink">{r.poolName}</span>
                  {r.slug ? <span className="font-mono text-xs sp-text-slate">sportpool.io/play/{r.slug}</span> : null}
                </td>
                <td className="px-4 py-3.5">
                  <span className="sp-text-ink">{r.reason ?? '—'}</span>
                  {r.details.map((d, i) => (
                    <span key={i} className="mt-1 block text-xs italic sp-text-slate">“{d}”</span>
                  ))}
                </td>
                <td className="px-4 py-3.5 text-center t-num sp-text-ink">{r.open || '—'}</td>
                <td className="px-4 py-3.5 sp-text-slate">{ago(r.firstAt)}</td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center justify-end gap-1.5">{actions(r)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
