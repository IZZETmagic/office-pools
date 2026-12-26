'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'

import { Icon } from '@/components/ui/Icon'
import { Modal } from '@/components/ui/Modal'
import { METAL_COLOR } from '@/lib/design/badges'
import type { TrophyMetal } from '@/lib/league/trophies'

/** One line of the list: a pool it was won in, or a week. */
export type AwardRow = {
  key: string
  lead?: ReactNode
  title: string
  detail?: string | null
  aside?: string
  /** Opens this when set. */
  href?: string
}

/** Bronze, silver, gold or platinum. The colour is a dot, so the word reads on any ground. */
export function MetalTag({ metal }: { metal: TrophyMetal }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-pill bg-mist px-2 py-0.5 text-10 font-bold tracking-[0.04em] text-ink">
      <span aria-hidden className="h-2 w-2 rounded-pill" style={{ background: METAL_COLOR[metal] }} />
      {metal.toUpperCase()}
    </span>
  )
}

const ROW = 'flex items-center gap-2.5 py-3'

function RowBody({ row }: { row: AwardRow }) {
  return (
    <>
      {row.lead}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-14 font-bold text-ink">{row.title}</span>
        {row.detail ? <span className="text-12 font-medium text-muted">{row.detail}</span> : null}
      </span>
      {row.aside ? <span className="shrink-0 text-12 font-medium text-muted">{row.aside}</span> : null}
      {row.href ? <Icon name="chevron.right" size={11} weight="semibold" className="text-muted" /> : null}
    </>
  )
}

/**
 * What a badge or trophy is, how it is earned, and where: the app's BadgeDetailSheet. A sheet on a phone
 * and a popup on desktop, which is what the shared Modal does by itself. Ryan picked the sheet over the
 * old box under the grid, 2026-12-22.
 */
export function AwardSheet({
  art,
  name,
  tag,
  count,
  rule,
  rows,
  rowsTitle = 'Earned in',
  onClose,
}: {
  art: ReactNode
  name: string
  tag?: ReactNode
  /** How many times. Zero is not won yet. */
  count: number
  rule: string | null
  rows: AwardRow[]
  rowsTitle?: string
  onClose: () => void
}) {
  return (
    <Modal isOpen onClose={onClose} size="sm" titleId="award-sheet-title">
      <div className="relative flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pb-6 pt-2 sm:px-6 sm:pt-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-2 sm:right-6 sm:top-6 z-10 flex h-8 w-8 items-center justify-center rounded-pill bg-mist text-ink transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
        >
          <Icon name="xmark" size={12} weight="semibold" />
        </button>

        <div className="flex flex-col items-center gap-2">
          {art}
          <h2 id="award-sheet-title" className="text-center text-20 font-bold text-ink">
            {name}
          </h2>
          <div className="flex items-center gap-1">
            {tag}
            {count > 0 ? (
              <span className="rounded-pill bg-primary-fill px-2 py-0.5 text-11 font-bold text-on-primary">{count}×</span>
            ) : null}
          </div>
        </div>

        {rule ? (
          <div className="flex flex-col gap-1 rounded-control border border-primary-600/15 bg-primary-600/[0.06] p-3">
            <span className="text-11 font-semibold uppercase tracking-[0.05em] text-primary-700">
              {count > 0 ? 'How you earned it' : 'How to earn it'}
            </span>
            <p className="text-14 leading-5 text-ink">{rule}</p>
          </div>
        ) : null}

        {rows.length > 0 ? (
          <div className="flex flex-col">
            <span className="pb-1 text-11 font-semibold uppercase tracking-[0.05em] text-muted">{rowsTitle}</span>
            <ul className="flex flex-col">
              {rows.map((row, i) => (
                <li key={row.key} className={i === 0 ? '' : 'border-t border-border-subtle'}>
                  {row.href ? (
                    <Link
                      href={row.href}
                      className={`${ROW} rounded-inset transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40`}
                    >
                      <RowBody row={row} />
                    </Link>
                  ) : (
                    <div className={ROW}>
                      <RowBody row={row} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
