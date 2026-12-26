'use client'

// Dev harness: the league Form tab, from sample pools. ?v=showdown | pickem | season, &theme=dark, &open=16
// opens a week, &live=1 leaves the last week in play, &phone=1 holds the page at a phone's width. The tab strip above it is a picture of the pool page's, so the cards are seen in place.
// Production never serves /dev-harness (see ../layout.tsx). Sample people and results only.

import { useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'

import { LeagueFormTab } from '@/components/pools/form/LeagueFormTab'
import { makeSample, midweek } from './sample'

/** The pool page's own order (USER_TABS_DEFAULT, with the league's Table after Results). */
const TABS = ['Banter', 'Leaderboard', 'Form', 'Predictions', 'Results', 'Table', 'Scoring Rules', 'Pool Info']

const VIEWS = {
  showdown: { name: 'Monday Grief', tabs: ['Duel', ...TABS], ...makeSample({ mode: 'showdown', depth: 'results', from: 6, to: 16, seed: 288 }) },
  pickem: { name: 'Pub Table', tabs: TABS, ...makeSample({ mode: 'pickem', depth: 'scores', from: 1, to: 16, seed: 302 }) },
  season: { name: 'Full season', tabs: ['Duel', ...TABS], ...makeSample({ mode: 'showdown', depth: 'scores', from: 1, to: 38, seed: 5 }) },
}

function View() {
  const q = useSearchParams()
  const full = VIEWS[(q.get('v') as keyof typeof VIEWS) ?? 'showdown'] ?? VIEWS.showdown
  const view = q.get('live') ? { ...full, ...midweek(full) } : full
  const [open, setOpen] = useState<number | null>(Number(q.get('open')) || null)
  return (
    <div className={q.get('theme') === 'dark' ? 'dark dark-scope' : ''}>
      <main className="min-h-screen bg-snow text-ink" style={q.get('phone') ? { width: 390, margin: '0 auto' } : undefined}>
        <div className="border-b border-border-subtle bg-surface">
          <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
            <p className="t-section-header text-ink">{view.name}</p>
            <div className="scrollbar-hide flex gap-2 overflow-x-auto py-3">
              {view.tabs.map((t) => (
                <span key={t} className={`shrink-0 rounded-pill px-4 py-2.5 text-13 font-bold ${t === 'Form' ? 'bg-primary-fill text-on-primary' : 'bg-surface-tertiary text-muted'}`}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <LeagueFormTab
            form={view.form}
            open={{ matchweek: open, fixtures: (open && view.fixtures.get(open)) || [], failed: false, onOpen: setOpen, onRetry: () => {} }}
            trophies={view.trophies}
            topDog={view.topDog}
          />
        </div>
      </main>
    </div>
  )
}

export default function LeagueFormHarness() {
  return (
    <Suspense>
      <View />
    </Suspense>
  )
}
