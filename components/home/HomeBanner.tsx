'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Icon } from '@/components/ui/Icon'
import type { HomeBannerData } from '@/lib/banner/page'
import { cn } from '@/lib/utils/cn'

/** The look: the kit's Alert, with a title, a button and a ×. Laid out by its own width, so /staff previews this same piece. */
export function HomeBannerLook({ title, body, link, tone, onClose, preview }: Pick<HomeBannerData, 'title' | 'body' | 'link' | 'tone'> & { onClose?: () => void; preview?: boolean }) {
  const button = 'inline-flex min-h-8 items-center rounded-control font-bold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current'
  return (
    <section
      aria-label="Message from SportPool"
      className={cn('@container flex items-start gap-2.5 rounded-control px-4 py-3.5 text-sm', tone === 'problem' ? 'bg-warning-500/12 text-warning-800' : 'bg-primary-600/12 text-primary-800')}
    >
      <Icon name={tone === 'problem' ? 'exclamationmark.triangle.fill' : 'info.circle.fill'} size={18} solid className="mt-px shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-x-6 gap-y-1 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <p className="min-w-0 [overflow-wrap:anywhere]"><strong className="block font-bold">{title}</strong>{body}</p>
        {link && (preview ? <span className={cn(button, 'shrink-0')}>{link.label}</span> : <Link href={link.path} className={cn(button, 'shrink-0')}>{link.label}</Link>)}
      </div>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        tabIndex={preview ? -1 : undefined}
        className="-my-3 -mr-3 grid size-11 shrink-0 place-items-center rounded-control transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
      >
        <Icon name="xmark" size={16} />
      </button>
    </section>
  )
}

const tell = (id: string, closed: boolean) =>
  fetch('/api/me/banner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, closed }), keepalive: true })
    .catch((e) => console.error('[banner] not saved', e))

// Going back can bring the page back as it was, banner and all. Closed in this tab stays closed.
const closedHere = new Set<string>()

/** The message at the top of Home. Closing it hides it for this member everywhere, for good. */
export function HomeBanner({ banner, userId }: { banner: HomeBannerData; userId: string }) {
  const { id, until, seen } = banner
  const key = `${userId} ${id}`
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const closed = closedHere.has(key)
    if (!closed && !seen) void tell(id, false)
    // A page left open: it goes at its time. (Timers can't wait longer than about 24 days.)
    const left = closed ? 0 : Date.parse(until) - Date.now()
    if (left > 2 ** 31 - 1) return
    const timer = setTimeout(() => setGone(true), Math.max(0, left))
    return () => clearTimeout(timer)
  }, [id, key, seen, until])

  if (gone) return null
  return (
    <div className="mb-6">
      <HomeBannerLook
        {...banner}
        onClose={() => {
          closedHere.add(key)
          setGone(true)
          void tell(id, true)
        }}
      />
    </div>
  )
}
