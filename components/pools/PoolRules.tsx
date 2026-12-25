// What a pool asks of you and what it pays, for someone deciding whether to join: Discover's preview
// (PoolPreviewModal) and the invite page (/join/CODE). One copy, so the two cannot explain the same
// game differently. The words and prices are lib/pools/poolPreview.ts, held to the app's by a test.

import type { ReactNode } from 'react'
import type { DiscoverPool } from '@/lib/pools/discoverPool'
import { previewLines } from '@/lib/pools/poolPreview'

export function PoolRules({ pool, now }: { pool: DiscoverPool; now: Date }) {
  const steps = previewLines(pool, pool, now)
  return (
    <>
      {steps.length > 0 && (
        <Section label="How it works">
          <ol className="flex flex-col gap-3 rounded-control bg-surface px-4 py-3">
            {steps.map((line, i) => (
              <li key={line} className="flex gap-3">
                <span aria-hidden="true" className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-pill bg-primary-600/12 text-12 font-black text-primary-text">
                  {i + 1}
                </span>
                <span className="t-body min-w-0 flex-1 text-ink">{line}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {pool.points.map((card) => (
        <Section key={card.title} label={card.title}>
          <dl className="rounded-control bg-surface pl-4">
            {card.rows.map((row, i) => (
              <div key={row.label} className={`flex min-h-[46px] items-center justify-between gap-3 pr-4 ${i ? 'border-t border-silver/40' : ''}`}>
                <dt className="text-[15px] font-bold text-ink">{row.label}</dt>
                <dd className="t-num text-[15px] text-primary-text">{row.points}</dd>
              </div>
            ))}
          </dl>
          {card.footnote && <p className="px-1 text-12 font-medium text-muted">{card.footnote}</p>}
        </Section>
      ))}
    </>
  )
}

export function SectionLabel({ children }: { children: string }) {
  return <p className="px-1 text-12 font-bold uppercase tracking-[1.4px] text-muted">{children}</p>
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex shrink-0 flex-col gap-2">
      <SectionLabel>{label}</SectionLabel>
      {children}
    </section>
  )
}
