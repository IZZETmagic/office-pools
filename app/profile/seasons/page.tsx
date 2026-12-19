// Profile → Seasons (Profile hub step 2, 2026-12-19). Every competition you've played, live ones
// first; inside each, one card per game, every pool a row with the same two figures its card shows.
// The app's twin is mobile/app/profile/seasons.tsx; the rules are lib/profile/seasons.ts, held to
// the app's by lib/profile/__tests__/seasons.parity.test.ts.
//
// ⚠ ONE CARD PER GAME, not one card per competition with hairlines between the games — a hairline
// was too faint to tell the groups apart (Ryan, 2026-09-28).

import Link from 'next/link'

import { Icon } from '@/components/ui/Icon'
import { getModeChip, getModeName } from '@/lib/design/poolMode'
import type { AppPoolCard } from '@/lib/pools/appCards'
import { doorById } from '@/lib/profile/doors'
import { groupByMode, seasonRowCells, type SeasonCell, type SeasonSection } from '@/lib/profile/seasons'
import { readSeasons } from '@/lib/profile/seasonsRead'
import { createAdminClient } from '@/lib/supabase/server'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'

/**
 * Column widths — every row in every group uses the same two, so the figures line up down the page.
 * ⚠ Narrower on a phone, with tighter gaps: at 390 the wider pair left a pool name ~90px and cut
 * "Prem 2026/27 Showdown" to "Prem 2026/27…". B still holds "provisional" under a figure.
 */
const COL_A = 'w-14 sm:w-16'
const COL_B = 'w-20 sm:w-24'

export default async function SeasonsPage() {
  const { supabase, me } = await readMe()
  const sections = await readSeasons(supabase, createAdminClient(), me.user_id)

  return (
    <DoorPage door={doorById('seasons')} isSuperAdmin={me.is_super_admin} subtitle="Every competition you’ve played">
      {sections.length === 0 ? (
        <p className="rounded-card bg-surface p-6 text-center text-13 font-medium text-muted">
          Join a pool and your seasons collect here, one competition at a time.
        </p>
      ) : (
        <div className="flex flex-col gap-8">
          {sections.map((s) => (
            <Section key={s.tournamentId} section={s} />
          ))}
        </div>
      )}
    </DoorPage>
  )
}

function Section({ section }: { section: SeasonSection<AppPoolCard> }) {
  return (
    <section className="flex flex-col gap-2.5" aria-labelledby={`season-${section.tournamentId}`}>
      <div className="flex items-center gap-2">
        <h2 id={`season-${section.tournamentId}`} className="flex-1 min-w-0 truncate text-18 font-black text-ink">
          {section.name}
        </h2>
        <span
          className={`shrink-0 rounded-pill px-2 py-0.5 text-10 font-black tracking-[0.06em] ${
            section.live ? 'bg-success-600/15 text-green-text' : 'bg-mist text-muted'
          }`}
        >
          {section.live ? 'IN PROGRESS' : 'FINISHED'}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {groupByMode(section.pools).map((g) => (
          <div key={g.key} className="rounded-card bg-surface border border-border-subtle overflow-hidden">
            <div className="flex items-center gap-3 sm:gap-4 px-4 pt-4 pb-1.5 text-10 font-black tracking-[0.06em] text-muted">
              <span
                className="mode-ink flex-1 min-w-0 flex items-center gap-1.5 truncate"
                style={getModeChip(g.predictionMode ?? '', g.leagueMode) as React.CSSProperties}
              >
                <span aria-hidden className="w-2 h-2 shrink-0 rounded-pill bg-current" />
                {getModeName(g.predictionMode ?? '', g.leagueMode).toUpperCase()}
              </span>
              <span className={`${COL_A} text-right`}>{g.headers[0].toUpperCase()}</span>
              <span className={`${COL_B} text-right`}>{g.headers[1].toUpperCase()}</span>
              <span className="w-3" aria-hidden />
            </div>
            <ul className="divide-y divide-border-subtle">
              {g.pools.map((p) => (
                <PoolRow key={p.poolId} pool={p} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

function PoolRow({ pool }: { pool: AppPoolCard }) {
  const { cells } = seasonRowCells(pool)
  return (
    <li>
      <Link href={`/pools/${pool.poolId}`} className="flex items-center gap-3 sm:gap-4 px-4 py-3 hover:bg-mist/40 transition-colors">
        <span className="flex-1 min-w-0">
          {/* Two lines before an ellipsis: a phone row has ~140px for the name, and "Football Daddies
              (Prem)" cut to one line read as a different pool. */}
          <span className="block line-clamp-2 text-14 font-bold leading-snug text-ink">{pool.poolName}</span>
          <span className="block text-12 font-medium text-muted">
            {pool.memberCount} {pool.memberCount === 1 ? 'member' : 'members'}
          </span>
        </span>
        <Cell cell={cells[0]} width={COL_A} />
        <Cell cell={cells[1]} width={COL_B} />
        <Icon name="chevron.right" size={12} weight="semibold" className="text-muted shrink-0" />
      </Link>
    </li>
  )
}

function Cell({ cell, width }: { cell: SeasonCell; width: string }) {
  return (
    <span className={`${width} shrink-0 text-right`}>
      <span className={`block truncate font-mono text-14 font-bold ${cell.muted ? 'text-muted' : 'text-ink'}`}>{cell.value}</span>
      {/* Always drawn, so a row with no sub-line keeps the same height as its neighbours. */}
      <span className="block truncate text-11 font-medium text-muted">{cell.sub ?? ' '}</span>
    </span>
  )
}
