'use client'

// =============================================================
// A pool card with the pin menu (pool order step 4, Ryan 2026-12-20: option A)
// =============================================================
// - Phone: hold the card (350ms, as in Banter and the app) and the menu opens. A tap still opens the
//   pool ("on the web app mobile view the tap on the card is supposed to take the user to the pool
//   not show a menu icon"), and a hold never also opens it.
// - Desktop: ⋯ at the card's top right on hover, or right-click anywhere on the card.
// - The menu is Banter's (MessageRow): "Pin to top" or "Unpin".
//
// ⚠ The card is a link, and a phone has its own long-press on links: iOS's link preview
// (`-webkit-touch-callout: none` stops it) and Android's link menu (`contextmenu`, prevented here).
// ⚠ The menu is drawn in a portal at fixed coordinates: the Home phone row scrolls sideways, which
// clips anything that hangs outside a card.
// =============================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import type { DesignLook } from '@/lib/pools/design'
import { createPortal } from 'react-dom'
import { Icon } from '@/components/ui/Icon'

const HOLD_MS = 350
/** A finger that moves this far is scrolling the row, not holding a card. */
const SLOP_PX = 10

type Anchor = { top: number; left?: number; right?: number }

export function PinnableCard({
  canPin,
  pinned,
  onPinChange,
  look = null,
  buttonAt = 'top-2 right-[5px]',
  className = '',
  children,
}: {
  /** Offer the menu (an open pool, and the member has two or more). */
  canPin: boolean
  pinned: boolean
  onPinChange: (pin: boolean) => void
  /** The ⋯ sits on a design's colour, written in its words (null on a plain card). */
  look?: DesignLook | null
  /** Where the ⋯ sits on this card: centred on the pin's corner (12px padding, 20px name line). */
  buttonAt?: string
  className?: string
  children: React.ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  // The click a phone sends after a hold must not open the pool.
  const swallowClick = useRef(false)
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const open = anchor !== null

  const close = useCallback(() => setAnchor(null), [])

  const cancelHold = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current)
      timer.current = null
    }
    start.current = null
  }

  useEffect(() => cancelHold, [])

  /** Inside the card's top right — where the pin and the ⋯ live. */
  const anchorToCard = (): Anchor => {
    const r = rootRef.current!.getBoundingClientRect()
    return { top: Math.max(8, r.top + 8), right: Math.max(8, document.documentElement.clientWidth - r.right + 8) }
  }

  // ⚠ React sends the portal's events up through this card too: the menu's own presses are not
  // presses on the card.
  const inMenu = (e: React.SyntheticEvent) => !!menuRef.current?.contains(e.target as Node)

  const onTouchStart = (e: React.TouchEvent) => {
    if (inMenu(e)) return
    swallowClick.current = false
    const t = e.touches[0]
    start.current = { x: t.clientX, y: t.clientY }
    timer.current = window.setTimeout(() => {
      timer.current = null
      swallowClick.current = true
      setAnchor(anchorToCard())
    }, HOLD_MS)
  }

  const onTouchMove = (e: React.TouchEvent) => {
    const s = start.current
    const t = e.touches[0]
    if (s && Math.hypot(t.clientX - s.x, t.clientY - s.y) > SLOP_PX) cancelHold()
  }

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    if (inMenu(e)) return
    // Android sends this after a hold that has already opened the menu: leave it where it is.
    if (open || swallowClick.current) return
    const w = document.documentElement.clientWidth
    setAnchor({ top: e.clientY, ...(e.clientX > w - 200 ? { right: w - e.clientX } : { left: e.clientX }) })
  }

  const onClickCapture = (e: React.MouseEvent) => {
    if (inMenu(e)) return
    if (swallowClick.current || open) {
      e.preventDefault()
      e.stopPropagation()
      // The click right after a hold leaves the menu up; any later one closes it.
      if (swallowClick.current) swallowClick.current = false
      else close()
    }
  }

  const toggleFromButton = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (open) return close()
    const r = buttonRef.current!.getBoundingClientRect()
    setAnchor({ top: r.bottom + 4, right: Math.max(8, document.documentElement.clientWidth - r.right) })
  }

  // Close on a press outside, Escape, a scroll or a resize: the menu sits where the card was.
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      const t = e.target as Node
      if (menuRef.current?.contains(t) || rootRef.current?.contains(t)) return
      close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open, close])

  // Keep a menu opened by right-click on the screen.
  useEffect(() => {
    if (!anchor || !menuRef.current) return
    const r = menuRef.current.getBoundingClientRect()
    const h = window.innerHeight
    if (r.bottom > h - 8) setAnchor({ ...anchor, top: Math.max(8, h - 8 - r.height) })
  }, [anchor])

  if (!canPin) return <div className={className}>{children}</div>

  return (
    <div
      ref={rootRef}
      className={`group/pin relative select-none [-webkit-touch-callout:none] ${className}`}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={cancelHold}
      onTouchCancel={cancelHold}
      onContextMenu={onContextMenu}
      onClickCapture={onClickCapture}
    >
      {children}

      <button
        ref={buttonRef}
        type="button"
        aria-label="Pool options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggleFromButton}
        // `[a:hover~&]`: the card (the link just before this) lifts 2px on hover; the ⋯ rides with it.
        className={`absolute ${buttonAt} z-10 hidden md:pointer-fine:flex h-7 w-7 items-center justify-center rounded-pill transition-[opacity,translate] duration-200 [a:hover~&]:-translate-y-0.5 ${
          open ? 'opacity-100' : 'opacity-0 group-hover/pin:opacity-100 focus-visible:opacity-100'
        } ${look ? 'hover:bg-[var(--pin-hover)]' : 'text-muted hover:bg-mist hover:text-ink'}`}
        style={look ? ({ color: look.text, '--pin-hover': look.button } as React.CSSProperties) : undefined}
      >
        <Icon name="ellipsis" size={18} weight="semibold" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ position: 'fixed', top: anchor.top, left: anchor.left, right: anchor.right }}
            className="z-50 rounded-control bg-surface border border-border-default shadow-card-elevated overflow-hidden"
          >
            <button
              type="button"
              role="menuitem"
              autoFocus
              onClick={() => {
                close()
                onPinChange(!pinned)
              }}
              className="w-full flex items-center gap-2 px-3 py-2 t-body text-ink hover:bg-snow focus-visible:bg-snow outline-none transition-colors whitespace-nowrap"
            >
              <Icon name={pinned ? 'pin.slash' : 'pin'} size={14} weight="semibold" />
              {pinned ? 'Unpin' : 'Pin to top'}
            </button>
          </div>,
          document.body,
        )}
    </div>
  )
}
