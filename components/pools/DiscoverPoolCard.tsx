// =============================================================
// A PUBLIC POOL, AS SOMEONE DECIDING WHETHER TO JOIN SEES IT
// =============================================================
// The app's Discover card (mobile/components/pools/DiscoverPoolCard.tsx, "card A") on the website, at
// every width (Ryan, 2026-12-24: "the app and web views need to align"). It is the Pools-tab card's
// family — the competition down the side or the pool's own colour, the game as a pill, a stats strip, a
// footer — answering what a joiner needs: how many are in it, where its game has got to, and how long
// until picks lock. The numbers are per game (`discoverCells`, lib/pools/discoverCard.ts), held to the
// app's by a test.
//
// The league's logo leads the strip on a pool with its own design, which has no league rail (Ryan,
// 2026-12-24: "just the league or tournament logo in the kpi strip").
//
// `hero` is the same card at the top of the pool preview: not a button, no chevron, a bigger name.
//
// Spans, not divs, because the list card is a <button>.
// =============================================================

import { Fragment, type CSSProperties } from 'react'
import { CompetitionMark, CompetitionRail } from '@/components/competitions/CompetitionRail'
import { Icon } from '@/components/ui/Icon'
import { hasCompetitionMark } from '@/lib/design/competitionMark'
import { getModeChip, getModeName } from '@/lib/design/poolMode'
import { designGradient, designLook, type DesignLook } from '@/lib/pools/design'
import { discoverCells, formatSince, predictionStyleOf, PREDICTION_STYLE_LABEL } from '@/lib/pools/discoverCard'
import type { DiscoverPool } from '@/lib/pools/discoverPool'
import { competitionNameOf } from '@/lib/pools/poolPreview'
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
  // The rail shows the logo on a plain card, and the tile does on a design with no picture of its own.
  const logoOnCard = hasCompetitionMark(pool.externalLeagueId) && !(pool.brand?.logoUrl || pool.brand?.emoji)
  const since = formatSince(pool.createdAt)
  const name = {
    className: isHero
      ? `line-clamp-2 text-[22px] leading-7 font-black ${look ? '' : 'text-ink'}`
      : `block truncate t-card-title ${look ? '' : 'text-ink'}`,
    style: look ? { color: look.text } : undefined,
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

      <FactsStrip pool={pool} now={now} look={look} showLeague={!logoOnCard} />

      {/* mt-auto: on a card stretched to its row's height, the spare room goes above the footer. */}
      <span className={`mt-auto block truncate t-caption ${look ? '' : 'text-muted'}`} style={look ? { color: look.soft } : undefined}>
        {pool.adminName ? `Run by ${pool.adminName} · since ${since}` : `Since ${since}`}
      </span>
    </span>
  )
}

/**
 * The Pools-tab card's strip: the league's logo when nothing else on the surface shows it, then the
 * game's numbers. `large` is the invite page's, where the strip has a whole screen's width.
 */
export function FactsStrip({ pool, now, look, showLeague, large = false }: { pool: DiscoverPool; now: Date; look: DesignLook | null; showLeague: boolean; large?: boolean }) {
  const league = showLeague ? competitionNameOf(pool) : null
  return (
    <span className={`flex items-center gap-1 rounded-control px-2 py-3 ${look ? '' : 'bg-snow'}`} style={look ? { backgroundColor: look.strip } : undefined}>
      {league && <LeagueCell name={league} externalLeagueId={pool.externalLeagueId} look={look} />}
      {discoverCells(pool, now).map((cell, i) => (
        <Fragment key={cell.label}>
          {(i > 0 || league) && (
            <span aria-hidden="true" className={`w-px self-stretch ${look ? '' : 'bg-silver/25'}`} style={look ? { backgroundColor: look.divider } : undefined} />
          )}
          <span className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span
              className={`max-w-full truncate t-num ${large ? 'text-16 leading-5' : 'text-13 leading-4'} ${
                // Under a day: the card's readable amber. A light design keeps its own words, which always read there.
                cell.soon && !look?.light ? 'text-warning-700 dark:text-warning-500' : look ? '' : 'text-ink'
              }`}
              style={look && !(cell.soon && !look.light) ? { color: look.text } : undefined}
            >
              {cell.value}
            </span>
            <span className={`max-w-full truncate ${large ? 'text-12 leading-4 font-medium' : 't-detail'} ${look ? '' : 'text-muted'}`} style={look ? { color: look.caption } : undefined}>
              {cell.label}
            </span>
          </span>
        </Fragment>
      ))}
    </span>
  )
}

/**
 * Which league or cup it is: its logo in the design's words, or its name until it has one. 33px tall, the
 * height of a number and its label, so the strip does not grow.
 */
function LeagueCell({ name, externalLeagueId, look }: { name: string; externalLeagueId: number | null; look: DesignLook | null }) {
  return (
    <span className={`flex w-12 shrink-0 items-center justify-center ${look ? '' : 'text-ink'}`} style={look ? { color: look.text } : undefined}>
      {hasCompetitionMark(externalLeagueId) ? (
        <>
          <CompetitionMark externalLeagueId={externalLeagueId} width={40} height={33} ink="currentColor" />
          <span className="sr-only">{name}</span>
        </>
      ) : (
        <span className={name.length <= 4 ? 't-card-title' : 'line-clamp-2 text-center text-10 leading-[13px] font-bold'}>{name}</span>
      )}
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
