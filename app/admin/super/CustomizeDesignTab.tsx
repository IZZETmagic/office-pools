'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Icon } from '@/components/ui/Icon'
import { Badge, getStatusVariant, poolStatusLabel } from '@/components/ui/Badge'
import { BrandMark } from '@/components/pools/cardParts'
import { hasCustomDesign, resolveDesign } from '@/lib/pools/design'
import type { SuperPoolData } from './page'
import { SpTable, type SpColumn } from './SpTable'
import { LandingReports } from './LandingReports'

// =============================================================
// Super Admin → Customize Design (build plan step 6; was "Branded")
// =============================================================
// Every pool with a design, by the one rule (`hasCustomDesign`: any part saved), and a search over
// every pool. A row opens the pool's Customize Design pages — the same editor, rules and previews a
// pool admin gets; a super admin also gets the Landing page part (`canEditLanding`). The tab's own
// forms and its /api/admin/branded-pools routes are gone: they wrote the design with none of the
// rules (no contrast check, no accent rule) and could only create World Cup pools.
// =============================================================

/** Where a row goes. `from=admin` sends the editor's back link to this tab. */
export function customizeHref(poolId: string): string {
  return `/pools/${poolId}/customize?from=admin`
}

const SEARCH = 'w-full px-3 py-2 border sp-border-silver sp-radius-sm text-sm sp-text-ink sp-bg-surface sp-body focus:ring-2 focus:ring-primary-500'

type Row = SuperPoolData & { design: ReturnType<typeof resolveDesign>; league: number | null }

function toRow(p: SuperPoolData): Row {
  const league = p.tournaments?.external_league_id ?? null
  return { ...p, design: resolveDesign(p, league), league }
}

/** The pool's mark: its design's tile on its main colour, or a plain letter for a pool without one. */
function Mark({ row }: { row: Row }) {
  if (!row.design) {
    return (
      <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-mist font-black sp-text-slate">
        {row.pool_name.trim().charAt(0).toUpperCase()}
      </span>
    )
  }
  return (
    <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px]" style={{ background: row.design.color }}>
      <BrandMark brand={row.design} size={24} pad={3} fallback={row.pool_name} league={row.league} />
    </span>
  )
}

function Swatches({ row }: { row: Row }) {
  if (!row.design) return null
  return (
    <span className="flex shrink-0 items-center gap-1">
      <span className="inline-block h-3 w-3 rounded-pill border border-border-default" style={{ background: row.design.color }} />
      {row.design.accent ? (
        <span className="inline-block h-3 w-3 rounded-pill border border-border-default" style={{ background: row.design.accent }} />
      ) : null}
    </span>
  )
}

/** The landing page's address when it's on; "Off" when an address is kept but the page is off. */
function landingLabel(p: SuperPoolData): string {
  if (!p.brand_slug) return '—'
  return p.brand_landing_on ? `/play/${p.brand_slug}` : 'Off'
}

export function CustomizeDesignTab({ pools }: { pools: SuperPoolData[] }) {
  const router = useRouter()
  const [search, setSearch] = useState('')

  // Archived pools can't be customized (the design route refuses them), so they aren't listed.
  const rows = useMemo(() => pools.filter((p) => !p.archived_at).map(toRow), [pools])
  const designed = useMemo(() => rows.filter((r) => hasCustomDesign(r)), [rows])

  const q = search.trim().toLowerCase()
  // No search: the pools with a design. A search: every pool that matches, designed ones first.
  const shown = q
    ? rows
        .filter((r) =>
          [r.pool_name, r.pool_code, r.brand_name, r.brand_slug].some((v) => v?.toLowerCase().includes(q)),
        )
        .sort((a, b) => Number(!!b.design) - Number(!!a.design))
    : designed

  const columns: SpColumn<Row>[] = [
    {
      key: 'pool',
      header: 'Pool',
      render: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          <Mark row={r} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold sp-text-ink">{r.pool_name}</span>
              <Swatches row={r} />
            </div>
            <div className="truncate text-xs sp-text-slate">
              {r.design?.name ? `${r.design.name} · ` : ''}
              <span className="font-mono">{r.pool_code}</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'competition',
      header: 'Competition',
      render: (r) => <span className="text-sm sp-text-slate">{r.tournaments?.name ?? '—'}</span>,
    },
    {
      key: 'landing',
      header: 'Landing page',
      render: (r) => <span className="font-mono text-xs sp-text-slate">{landingLabel(r)}</span>,
    },
    {
      key: 'members',
      header: 'Members',
      align: 'center',
      render: (r) => <span className="text-sm tabular-nums sp-text-ink">{r.pool_members?.[0]?.count ?? 0}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge variant={getStatusVariant(r.status)}>{poolStatusLabel(r.status)}</Badge>,
    },
    {
      key: 'open',
      header: '',
      align: 'right',
      render: () => <Icon name="chevron.right" size={16} className="sp-text-slate" />,
    },
  ]

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold sp-heading sp-text-ink">Customize Design</h2>
        <p className="mt-0.5 text-sm sp-body sp-text-slate">
          {designed.length} pool{designed.length === 1 ? '' : 's'} with a design
        </p>
      </div>

      {/* Step 9: "Report this page" reports, and pages taken down. Hidden when there are none. */}
      <LandingReports />

      <div className="mb-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search all pools"
          aria-label="Search all pools"
          className={`${SEARCH} sm:!w-80`}
        />
      </div>

      {/* Phones: cards */}
      <div className="mb-4 space-y-3 sm:hidden">
        {shown.length === 0 ? (
          <div className="sp-card sp-bg-surface p-8 text-center">
            <p className="text-sm sp-body sp-text-slate">No pools found</p>
          </div>
        ) : (
          shown.map((r) => (
            <Link
              key={r.pool_id}
              href={customizeHref(r.pool_id)}
              className="sp-card sp-bg-surface flex items-center gap-3 border border-border-default p-4"
            >
              <Mark row={r} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold sp-text-ink">{r.pool_name}</span>
                  <Swatches row={r} />
                </div>
                <div className="truncate text-xs sp-text-slate">
                  {r.design?.name ? `${r.design.name} · ` : ''}
                  {r.tournaments?.name ?? ''}
                </div>
                <div className="mt-1.5 flex min-w-0 items-center gap-2">
                  <Badge variant={getStatusVariant(r.status)}>{poolStatusLabel(r.status)}</Badge>
                  <span className="shrink-0 whitespace-nowrap text-xs sp-text-slate">{r.pool_members?.[0]?.count ?? 0} members</span>
                  {r.brand_slug ? <span className="min-w-0 truncate font-mono text-xs sp-text-slate">{landingLabel(r)}</span> : null}
                </div>
              </div>
              <Icon name="chevron.right" size={16} className="shrink-0 sp-text-slate" />
            </Link>
          ))
        )}
      </div>

      {/* Desktop: the table */}
      <div className="hidden sm:block">
        <SpTable
          columns={columns}
          data={shown}
          keyFn={(r) => r.pool_id}
          emptyMessage="No pools found"
          onRowClick={(r) => router.push(customizeHref(r.pool_id))}
        />
      </div>
    </div>
  )
}
