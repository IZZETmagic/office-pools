'use client'

import { useState, useEffect } from 'react'
import { Icon } from '@/components/ui/Icon'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Wordmark } from './Wordmark'
import { ActivityDot } from './ActivityDot'
import { useActivityDot } from '@/lib/activity/useActivityDot'
import { ACTIVITY_DOT_LABEL } from '@/lib/activity/dotRule'

type AppHeaderProps = {
  /** Optional breadcrumb items to display between brand and nav links */
  breadcrumbs?: { label: string; href?: string }[]
  /** Optional badges to display after breadcrumbs (e.g. pool status, role) */
  badges?: React.ReactNode
  /** Whether the current user is a super admin */
  isSuperAdmin?: boolean
  /** Whether the header should be sticky (default: true) */
  sticky?: boolean
  /**
   * The Showdown header's own top row (ShowdownBand), drawn on its colour: the app's, with the pool's
   * name in the middle and Back, Share and the menu as round buttons. From 1024px the links are
   * spelled out as they are everywhere else. Its `--band-*` colours come from the band around it.
   */
  band?: {
    title: string
    /** Absent when the pool has no code to share. */
    onShare?: () => void
    /** Beside the name. */
    extra?: React.ReactNode
  }
}

/** A round button on the band, the app's `RoundButton`. */
const ROUND = 'grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-[color:var(--band-mist)] '
  + 'text-[color:var(--band-slate)] transition-colors hover:text-[color:var(--band-ink)]'

export function AppHeader({ breadcrumbs, badges, isSuperAdmin, sticky = true, band }: AppHeaderProps) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  // Decision 19: a dot on Activity when something there needs you (lib/activity/dotRule.ts).
  const activityDot = useActivityDot()
  // ⚠ NO COLOUR-MODE BUTTON (Decision 24, 2026-12-15): the choice lives only
  // under Profile → Account → Appearance, the same place as the app's.

  // Close menu on route change
  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  const navLinks = [
    // "Home", as in the app (Decision 20); the address stays /dashboard. The website keeps this top
    // menu (and the hamburger on phones) — no app-style bottom tab bar (Ryan, 2026-12-14).
    { href: '/dashboard', label: 'Home' },
    { href: '/pools', label: 'Pools' },
    // The web Activity page (2026-10-07) — the app's Activity tab, on the web.
    { href: '/activity', label: 'Activity' },
    { href: '/profile', label: 'Profile' },
    ...(isSuperAdmin ? [{ href: '/admin/super', label: 'Admin' }] : []),
  ]

  const isActive = (href: string) => {
    if (href === '/dashboard') {
      return pathname === '/dashboard'
    }
    if (href === '/pools') {
      // A pool's own page counts as Pools: you got there from the Pools list.
      return pathname === '/pools' || pathname.startsWith('/pools/')
    }
    if (href === '/admin/super') {
      return pathname.startsWith('/admin')
    }
    return pathname.startsWith(href)
  }

  /** The links and Sign Out, spelled out wherever there is room for them. */
  const links = (
    <>
      {navLinks.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          title={link.href === '/activity' ? ACTIVITY_DOT_LABEL : undefined}
          className={`relative text-sm font-medium transition ${
            isActive(link.href)
              ? (band ? 'text-[color:var(--band-primary)]' : 'text-primary-text')
              : band ? 'text-white/70 hover:text-white' : 'text-muted hover:text-ink'
          }`}
        >
          {link.label}
          {link.href === '/activity' && activityDot && (
            <>
              <ActivityDot className="absolute -top-1 -right-2" />
              <span className="sr-only"> — {ACTIVITY_DOT_LABEL}</span>
            </>
          )}
        </Link>
      ))}
      <form action="/auth/signout" method="post">
        <button
          type="submit"
          className={`t-body font-semibold ${
            band ? 'text-white/70 hover:text-white' : 'text-muted hover:text-ink'}`}
        >
          Sign Out
        </button>
      </form>
    </>
  )
  const menuButton = {
    onClick: () => setMenuOpen(!menuOpen),
    'aria-label': menuOpen ? 'Close menu' : activityDot ? `Open menu. ${ACTIVITY_DOT_LABEL}` : 'Open menu',
  }
  const menuIcon = (size: number) => (
    <span className="relative inline-flex">
      <Icon name={menuOpen ? 'xmark' : 'line.3.horizontal'} size={size} />
      {/* On phones the Activity link lives in this menu, so its dot shows on the button too —
          a dot inside a closed menu would point at nothing. */}
      {!menuOpen && activityDot && <ActivityDot className={band ? 'absolute -top-2.5 -right-2.5' : 'absolute -top-0.5 -right-0.5'} />}
    </span>
  )
  /** Below this width the links live in the menu. The band keeps the app's layout up to a desktop. */
  const menuOnly = band ? 'lg:hidden' : 'sm:hidden'

  return (
    <>
    {band ? (
      <nav className="relative flex h-[46px] items-center justify-between px-4 sm:px-6 lg:h-[60px]">
        <Link href="/pools" aria-label="Back to Pools" className={`${ROUND} lg:hidden`}>
          <Icon name="chevron.left" size={16} weight="semibold" />
        </Link>
        <Link href="/dashboard" aria-label="SportPool home" className="hidden lg:block">
          <Wordmark size={24} compact onDark />
        </Link>
        {/* On the middle of the screen, over the score, whatever stands either side. The width it may
            take is the screen less the wider side twice. */}
        <div className="absolute left-1/2 flex max-w-[calc(100%-200px)] -translate-x-1/2 items-center gap-1 lg:max-w-[calc(100%-860px)]">
          <span className="truncate text-15 font-bold text-[color:var(--band-ink)] lg:text-17">{band.title}</span>
          {band.extra}
        </div>
        <div className="flex items-center gap-2 lg:gap-4">
          <div className="hidden items-center gap-4 lg:flex">{links}</div>
          {band.onShare && (
            <button type="button" onClick={band.onShare} aria-label="Share this pool" className={ROUND}>
              <Icon name="square.and.arrow.up" size={15} weight="semibold" />
            </button>
          )}
          <button type="button" {...menuButton} className={`${ROUND} lg:hidden`}>{menuIcon(16)}</button>
        </div>
      </nav>
    ) : (
    <nav className={`${sticky ? 'sticky top-0 shadow-sm dark:shadow-none dark:border-b dark:border-border-default' : ''} z-50 bg-surface`}>
      <div className="px-4 sm:px-6 py-3 sm:py-4 flex justify-between items-center">
        {/* Left: Brand + breadcrumbs */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <Link href="/dashboard" className="shrink-0" aria-label="SportPool home">
            {/* Sized down a little on mobile so it does not crowd the breadcrumbs
                that sit immediately to its right. */}
            <Wordmark size={26} className="hidden sm:inline" />
            <Wordmark size={22} className="sm:hidden" />
          </Link>
          {breadcrumbs && breadcrumbs.length > 0 && (
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 text-sm">
              {breadcrumbs.map((crumb, idx) => (
                <span key={idx} className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                  <span className="shrink-0 text-muted">/</span>
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="truncate transition text-muted hover:text-ink"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="t-body font-semibold truncate text-ink">{crumb.label}</span>
                  )}
                </span>
              ))}
              {badges && (
                <span className="flex items-center gap-1.5 shrink-0 ml-1">{badges}</span>
              )}
            </div>
          )}
        </div>

        {/* Right: Desktop nav links (hidden on mobile) */}
        <div className="hidden sm:flex items-center gap-3 sm:gap-4 shrink-0">
          {links}
        </div>

        {/* Hamburger button (mobile only) */}
        <button
          {...menuButton}
          className="sm:hidden p-1.5 -mr-1.5 rounded-control transition text-muted hover:text-ink hover:bg-mist"
        >
          {menuIcon(24)}
        </button>
      </div>

    </nav>
    )}
    {menuOpen && createPortal(
    <>
      {/* Backdrop */}
      <div
        className={`${menuOnly} fixed inset-0 bg-black/40 backdrop-blur-sm z-[9998] animate-[fadeIn_150ms_ease-out]`}
        onClick={() => setMenuOpen(false)}
      />
      {/* Menu */}
      <div className={`${menuOnly} fixed left-3 right-3 sm:left-auto sm:w-80 top-[60px] bg-surface rounded-card shadow-card-elevated dark:shadow-none border border-border-default z-[9999] overflow-hidden animate-[slideDown_200ms_ease-out]`}>
        <div className="p-2 flex flex-col gap-0.5">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className={`flex items-center gap-3 px-3 py-3 rounded-control t-body font-semibold transition ${
                isActive(link.href)
                  ? 'bg-primary-600/12 text-primary-800'
                  : 'text-ink hover:bg-mist'
              }`}
            >
              {link.href === '/dashboard' && (
                <Icon name="house.fill" size={20} />
              )}
              {link.href === '/pools' && (
                <Icon name="trophy" size={20} />
              )}
              {link.href === '/activity' && (
                <Icon name="bell.fill" size={20} />
              )}
              {link.href === '/profile' && (
                <Icon name="person.crop.circle" size={20} />
              )}
              {link.href === '/admin/super' && (
                <Icon name="gear" size={20} />
              )}
              {link.label}
              {link.href === '/activity' && activityDot && (
                <>
                  <ActivityDot className="ml-auto" />
                  <span className="sr-only"> — {ACTIVITY_DOT_LABEL}</span>
                </>
              )}
            </Link>
          ))}
        </div>
        <div className="border-t border-border-subtle p-2 flex flex-col gap-0.5">
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="w-full flex items-center gap-3 px-3 py-3 rounded-control t-body font-semibold text-ink hover:bg-mist transition"
            >
              <Icon name="rectangle.portrait.and.arrow.right" size={20} />
              Sign Out
            </button>
          </form>
        </div>
        <div className="border-t border-border-subtle px-5 py-2.5 flex items-center gap-2">
          <Link href="/pricing" onClick={() => setMenuOpen(false)} className="t-detail text-muted hover:text-ink transition">Pricing</Link>
          <span className="text-muted">&middot;</span>
          <Link href="/faq" onClick={() => setMenuOpen(false)} className="t-detail text-muted hover:text-ink transition">FAQ</Link>
          <span className="text-muted">&middot;</span>
          <Link href="/contact" onClick={() => setMenuOpen(false)} className="t-detail text-muted hover:text-ink transition">Contact</Link>
          <span className="text-muted">&middot;</span>
          <Link href="/privacy" onClick={() => setMenuOpen(false)} className="t-detail text-muted hover:text-ink transition">Privacy</Link>
          <span className="text-muted">&middot;</span>
          <Link href="/terms" onClick={() => setMenuOpen(false)} className="t-detail text-muted hover:text-ink transition">Terms</Link>
          <span className="text-muted">&middot;</span>
          <Link href="/refund-policy" onClick={() => setMenuOpen(false)} className="t-detail text-muted hover:text-ink transition">Refunds</Link>
        </div>
      </div>
    </>,
    document.body
  )}
    </>
  )
}
