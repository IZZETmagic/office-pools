'use client'

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'

import { BrandMark } from '@/components/pools/cardParts'
import { Icon } from '@/components/ui/Icon'
import { getModeLongName } from '@/lib/design/poolMode'
import { designHeaderGradient, designHeaderVars, designLook, type ResolvedDesign } from '@/lib/pools/design'

// =============================================================
// A DESIGNED POOL'S HEADER — big at the top, folds as you scroll
// =============================================================
// Option A (Ryan, 2026-12-20), with the app's DesignedPoolHeader: the pool's mark and name large,
// the mode and members under them; scrolling folds it to the header designed pools had before —
// mark, banner name and pool name in the top row, the tabs and "Powered by SportPool" under it.
//
// ⚠ TWO STICKY LAYERS, AND NO SCRIPT MOVES EITHER. The top row sticks at 0. Under it, the big block
// and the tabs are ONE sticky layer whose `top` is the top row's height minus the block's: it scrolls
// up with the page until the block has gone behind the top row, then sticks with only the tabs
// showing. The page scrolls it, so it stays welded to the content at every step (the Showdown band
// needed a fixed layer and a spacer for that — see ShowdownBand). The only script measures the two
// heights and writes `--p`, which fades the big block out and the small mark and name in.
//
// ⚠ THE COLOUR RUNS LEFT TO RIGHT. The two layers meet in a straight line; a sideways sweep is the
// same colour at every height, so the join cannot show.
//
// ⚠ ITS WORDS COME FROM THE DESIGN'S LOOK (light designs, step 3, 2026-12-23). White on every
// design that carries it, dark on a light one — set here as CSS variables (`designHeaderVars`) so the
// links, menu and tabs PoolDetail hands in (`nav`, `below`) read the same colours.
//
// ⚠ ON BANTER IT STAYS FOLDED (`folded`). The chat pins the page to fill the screen, which stops
// the scroll that folds this — so there it is simply the small header, as before.
// =============================================================

export function DesignedPoolHeader({
  design,
  poolName,
  league,
  predictionMode,
  leagueMode,
  memberCount,
  isAdmin,
  folded,
  nav,
  below,
}: {
  design: ResolvedDesign
  poolName: string
  league: number | null
  predictionMode: string
  leagueMode: string | null
  memberCount: number
  isAdmin: boolean
  /** Hold the header folded — Banter, where the page cannot scroll. */
  folded: boolean
  /** The top row's right-hand side: the desktop links, the phone menu. */
  nav: ReactNode
  /** Under the big block: the notices (super admin, archived) and the tab row. */
  below: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const blockRef = useRef<HTMLDivElement>(null)
  const [topH, setTopH] = useState(0)
  const [blockH, setBlockH] = useState(0)
  const travel = folded ? 0 : blockH

  // The two heights, at mount and whenever either changes size (a rotation, a wrapped name).
  useEffect(() => {
    const top = topRef.current
    const block = blockRef.current
    const ro = new ResizeObserver(() => {
      if (top) setTopH(Math.round(top.getBoundingClientRect().height))
      setBlockH(block ? Math.round(block.getBoundingClientRect().height) : 0)
    })
    if (top) ro.observe(top)
    if (block) ro.observe(block)
    return () => ro.disconnect()
  }, [folded])

  // `--p`: 0 open, 1 folded. One write per frame, and never a layout read on the scroll path.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (travel === 0) {
      root.style.setProperty('--p', '1')
      return
    }
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const p = Math.min(1, Math.max(0, window.scrollY / travel))
        root.style.setProperty('--p', p.toFixed(3))
      })
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [travel])

  const look = designLook(design.color, design.accent)
  const background = designHeaderGradient(design.color, design.accent)
  const modeLabel = getModeLongName(predictionMode, leagueMode)
  const SmallName = folded ? 'h1' : 'p'

  return (
    <div ref={rootRef} className="contents" style={{ '--p': folded ? 1 : 0, ...designHeaderVars(look) } as CSSProperties}>
      {/* THE TOP ROW — pinned, and over the layer below so the big block goes behind it. */}
      <div
        ref={topRef}
        className="sticky top-0 z-[41] [transform:translateZ(0)]"
        style={{ background }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3.5 sm:pt-[18px] pb-1 sm:pb-0 flex justify-between items-center gap-3">
          {/* The small mark and names — a copy of the big ones, so hidden from screen readers until
              the big ones have gone. */}
          <div
            className="flex items-center gap-3 sm:gap-3.5 min-w-0"
            aria-hidden={folded ? undefined : true}
            style={{
              opacity: 'clamp(0, calc((var(--p) - 0.55) / 0.45), 1)',
              transform: 'translateY(calc((1 - clamp(0, calc((var(--p) - 0.55) / 0.45), 1)) * 6px))',
            }}
          >
            <span className="sm:hidden"><BrandMark brand={design} size={36} pad={4} fallback={poolName} league={league} /></span>
            <span className="hidden sm:inline-flex"><BrandMark brand={design} size={44} pad={4} fallback={poolName} league={league} /></span>
            <div className="min-w-0">
              {design.name && (
                <p className="truncate text-[10px] sm:text-[11px] leading-[14px] font-extrabold uppercase tracking-[1px] sm:tracking-[1.2px] text-[color:var(--dh-80)]">{design.name}</p>
              )}
              {/* The page's heading only while folded; open, the big name below is. */}
              <SmallName className="truncate mt-0.5 text-lg sm:text-[22px] leading-6 sm:leading-7 font-black text-[color:var(--dh-text)]">{poolName}</SmallName>
            </div>
          </div>
          {nav}
        </div>
      </div>

      {/* THE BIG BLOCK AND THE TABS — one layer, sticking once the block is behind the top row. */}
      <div
        className="sticky z-40 shadow-md [transform:translateZ(0)]"
        style={{ top: topH - travel, background }}
      >
        {!folded && (
          <div
            ref={blockRef}
            className="max-w-6xl mx-auto px-5 sm:px-6 pt-2 pb-3 sm:pt-3 sm:pb-4 flex flex-col gap-4"
            style={{ opacity: 'clamp(0, calc(1 - var(--p) / 0.6), 1)' }}
          >
            <div className="flex items-center gap-4 sm:gap-[22px] min-w-0">
              <span className="sm:hidden"><BrandMark brand={design} size={64} pad={6} fallback={poolName} league={league} /></span>
              <span className="hidden sm:inline-flex"><BrandMark brand={design} size={84} pad={6} fallback={poolName} league={league} /></span>
              <div className="min-w-0 flex flex-col gap-1 sm:gap-1.5">
                {design.name && <p className="t-caption truncate text-[color:var(--dh-85)]">{design.name}</p>}
                <h1 className="text-3xl leading-[33px] sm:text-5xl sm:leading-[52px] font-black text-[color:var(--dh-text)] line-clamp-2 break-words">{poolName}</h1>
                <div className="hidden sm:flex mt-0.5">
                  <Chips modeLabel={modeLabel} memberCount={memberCount} isAdmin={isAdmin} />
                </div>
              </div>
            </div>
            {/* "Powered by" ends the chips' row on a phone, dropping to a line of its own only when
                there is no room (desktop has it at the end of the tab row). */}
            <div className="sm:hidden">
              <Chips modeLabel={modeLabel} memberCount={memberCount} isAdmin={isAdmin}>
                <p className="t-detail ml-auto font-bold text-[color:var(--dh-55)]">Powered by SportPool</p>
              </Chips>
            </div>
          </div>
        )}
        {below}
      </div>
    </div>
  )
}

function Chips({
  modeLabel,
  memberCount,
  isAdmin,
  children,
}: {
  modeLabel: string
  memberCount: number
  isAdmin: boolean
  children?: ReactNode
}) {
  return (
    <div className="flex items-center gap-x-2 gap-y-1.5 flex-wrap">
      {isAdmin && (
        <span className="t-detail px-2 py-[3px] rounded-pill bg-[color:var(--dh-chip)] font-bold uppercase tracking-[0.4px] text-[color:var(--dh-text)]">Admin</span>
      )}
      <span className="text-xs px-2.5 py-[3px] rounded-pill bg-[color:var(--dh-chip)] font-bold text-[color:var(--dh-text)]">{modeLabel}</span>
      {/* The number alone beside the people icon (Ryan, 2026-12-23): "members" stays for screen readers. */}
      <span
        className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--dh-85)]"
        title={`${memberCount} ${memberCount === 1 ? 'member' : 'members'}`}
      >
        <Icon name="person.2.fill" size={12} weight="semibold" />
        {memberCount}
        <span className="sr-only"> {memberCount === 1 ? 'member' : 'members'}</span>
      </span>
      {children}
    </div>
  )
}
