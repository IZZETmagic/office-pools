// =============================================================
// A PUBLIC POOL, AS SOMEONE DECIDING WHETHER TO JOIN SEES IT
// =============================================================
// The app's Discover card (mobile/components/pools/DiscoverPoolCard.tsx, "card A") on the website, at
// every width (Ryan, 2026-12-24: "the app and web views need to align"). It is the Pools-tab card's
// family — the competition down the side or the pool's own colour, the game as a pill, a stats strip, a
// footer — answering what a joiner needs: how many are in it, where the season is, and how long until
// picks lock. The rules are lib/pools/discoverCard.ts, held to the app's by a test.
//
// `hero` is the same card at the top of the pool preview: not a button, no chevron, a bigger name.
//
// Spans, not divs, because the list card is a <button>.
// =============================================================

import { Fragment, type CSSProperties } from 'react'
import { CompetitionRail } from '@/components/competitions/CompetitionRail'
import { Icon } from '@/components/ui/Icon'
import { getModeChip, getModeName } from '@/lib/design/poolMode'
import { designGradient, designLook, type DesignLook } from '@/lib/pools/design'
import {
  discoverCardFacts,
  formatCountdown,
  formatSince,
  predictionStyleOf,
  PREDICTION_STYLE_LABEL,
} from '@/lib/pools/discoverCard'
import type { DiscoverPool } from '@/lib/pools/discoverPool'
import { BrandMark, lookScope } from './cardParts'

type Props = {
  pool: DiscoverPool
  /** When the list was read: the countdown is worked out against it. */
  now: Date
} & ({ variant?: 'list'; onOpen: () => void; index?: number } | { variant: 'hero'; titleId: string })

export function DiscoverPoolCard(props: Props) {
  const { pool, now } = props
  const isHero = props.variant === 'hero'
  const look = pool.brand ? designLook(pool.brand.color, pool.brand.accent) : null
  const shell = `flex w-full overflow-hidden rounded-card text-left shadow-card ${
    look ? `${lookScope(look)} p-3.5` : 'bg-surface dark:border dark:border-border-subtle dark:shadow-none'
  }`
  const background = pool.brand ? { background: designGradient(pool.brand.color, pool.brand.accent) } : undefined

  const content = (
    <>
      {/* One identity per card: the league down the side, or the pool's own colour. */}
      {!look && <CompetitionRail externalLeagueId={pool.externalLeagueId} size="default" />}
      <CardBody pool={pool} now={now} look={look} titleId={isHero ? props.titleId : null} />
    </>
  )

  if (props.variant === 'hero') return <div className={shell} style={background}>{content}</div>
  return (
    <button
      type="button"
      onClick={props.onOpen}
      className={`${shell} h-full cursor-pointer transition-all duration-200 animate-fade-up hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40`}
      style={{ ...background, animationDelay: `${(props.index ?? 0) * 0.06}s` }}
    >
      {content}
    </button>
  )
}

function CardBody({ pool, now, look, titleId }: { pool: DiscoverPool; now: Date; look: DesignLook | null; titleId: string | null }) {
  const isHero = titleId !== null
  const mode = pool.predictionMode ?? ''
  const style = predictionStyleOf(pool)
  const facts = discoverCardFacts(pool, pool.seasonClock, now)
  const countdown = formatCountdown(facts.lockAt, now)
  const since = formatSince(pool.createdAt)
  const name = {
    className: isHero
      ? `line-clamp-2 text-[22px] leading-7 font-black ${look ? '' : 'text-ink'}`
      : `block truncate t-card-title ${look ? '' : 'text-ink'}`,
    style: look ? { color: look.text } : undefined,
  }

  const cells: { value: string; label: string; soon?: boolean }[] = [
    { value: String(pool.memberCount), label: pool.memberCount === 1 ? 'Player' : 'Players' },
  ]
  if (facts.matchweek) {
    // A pool that starts later than the open week says so, rather than implying you would be picking now.
    const { current, startsAt, total } = facts.matchweek
    cells.push({ value: `${startsAt ?? current}/${total}`, label: startsAt != null ? 'Starts' : 'Matchweek' })
  }
  if (countdown) {
    cells.push({ value: countdown.text, label: pool.leagueMode === 'table' ? 'Table locks' : 'Picks lock', soon: countdown.soon })
  }

  return (
    <span className={`flex min-w-0 flex-1 flex-col gap-2 ${look ? '' : 'p-3'}`}>
      <span className="flex items-center gap-2">
        {pool.brand && <BrandMark brand={pool.brand} size={34} pad={3} fallback={pool.poolName} league={pool.externalLeagueId} />}
        <span className="block min-w-0 flex-1">
          {look && pool.brand?.name && (
            <span className="block truncate text-10 leading-[13px] font-extrabold uppercase tracking-[1px]" style={{ color: look.soft }}>
              {pool.brand.name}
            </span>
          )}
          {isHero ? <h2 id={titleId} {...name}>{pool.poolName}</h2> : <span {...name}>{pool.poolName}</span>}
        </span>
        {!isHero && (
          <span aria-hidden="true" className={look ? 'inline-flex' : 'inline-flex text-muted'} style={look ? { color: look.soft } : undefined}>
            <Icon name="chevron.right" size={14} weight="semibold" />
          </span>
        )}
      </span>

      <span className="flex flex-wrap items-center gap-2">
        <Pill look={look} className="mode-pill" style={getModeChip(mode, pool.leagueMode) as CSSProperties}>
          {getModeName(mode, pool.leagueMode)}
        </Pill>
        {style && <Pill look={look} className="bg-surface-tertiary text-muted">{PREDICTION_STYLE_LABEL[style]}</Pill>}
      </span>

      {pool.description && (
        <span className={`line-clamp-2 t-body ${look ? '' : 'text-muted'}`} style={look ? { color: look.quiet } : undefined}>
          {pool.description}
        </span>
      )}

      {/* The Pools-tab card's strip */}
      <span className={`flex items-center gap-1 rounded-control px-2 py-3 ${look ? '' : 'bg-snow'}`} style={look ? { backgroundColor: look.strip } : undefined}>
        {cells.map((cell, i) => (
          <Fragment key={cell.label}>
            {i > 0 && (
              <span aria-hidden="true" className={`w-px self-stretch ${look ? '' : 'bg-silver/25'}`} style={look ? { backgroundColor: look.divider } : undefined} />
            )}
            <span className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span
                className={`max-w-full truncate t-num text-13 leading-4 ${
                  // Under a day: the card's readable amber. A light design keeps its own words, which always read there.
                  cell.soon && !look?.light ? 'text-warning-700 dark:text-warning-500' : look ? '' : 'text-ink'
                }`}
                style={look && !(cell.soon && !look.light) ? { color: look.text } : undefined}
              >
                {cell.value}
              </span>
              <span className={`max-w-full truncate t-detail ${look ? '' : 'text-muted'}`} style={look ? { color: look.caption } : undefined}>
                {cell.label}
              </span>
            </span>
          </Fragment>
        ))}
      </span>

      {/* mt-auto: on a card stretched to its row's height, the spare room goes above the footer. */}
      <span className={`mt-auto block truncate t-caption ${look ? '' : 'text-muted'}`} style={look ? { color: look.soft } : undefined}>
        {pool.adminName ? `Run by ${pool.adminName} · since ${since}` : `Since ${since}`}
      </span>
    </span>
  )
}

/** The Pools-tab card's chip. On a design's colour, every chip is in the design's words. */
function Pill({ look, className, style, children }: { look: DesignLook | null; className: string; style?: CSSProperties; children: string }) {
  return (
    <span
      className={`rounded-pill px-2 py-0.5 text-10 font-bold tracking-[0.5px] ${look ? '' : className}`}
      style={look ? { backgroundColor: look.chip, color: look.text } : style}
    >
      {children}
    </span>
  )
}
