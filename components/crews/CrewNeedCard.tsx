'use client'

// A crew decision card — "Your spot's saved", "Dave added you to …", "Keep this group together?" —
// as the web Activity page's Needs you shows it (app/activity), from the same builder the app uses
// (lib/crews/needs.ts).
//
// ⚠ RENAMED from CrewNeedsStrip.tsx 2026-12-14 (design review Decision 19). The strip that put these
// cards on the Dashboard is gone: crew decisions live in Activity's Needs you on both platforms, and
// the header's Activity dot points there. What's left here is the card and its deadline pill.
//
// Disclosure gate: "This lists the crew decisions waiting on you, and each goes away when you answer
// it." Nothing here names anyone who hasn't taken a spot.

import Link from 'next/link'
import { useSyncExternalStore } from 'react'

import { Icon } from '@/components/ui/Icon'
import type { NeedAction, NeedItem } from '@/lib/activity/needsYou'
import { deadlineLabel } from '@/lib/crews/words'

/** One crew card. The web Activity page (app/activity) answers it. */
export function CrewNeedCard({
  item,
  busy,
  onAction,
}: {
  item: NeedItem
  busy: string | null
  onAction: (item: NeedItem, action: NeedAction) => void
}) {
  // The eyebrow names the GROUP — except on Keep this group together?, where there is no crew yet
  // and the pool is the thing being asked about.
  // The public-page card (Customize Design, 218) shares this card: its eyebrow opens the page.
  const isPage = item.kind === 'public_page'
  const eyebrow = item.kind === 'crew_save' ? item.pool_name || 'Your pool' : isPage ? 'Public page' : item.crew?.name ?? 'Crew'
  const eyebrowHref =
    item.kind === 'crew_save'
      ? `/pools/${encodeURIComponent(item.pool_id)}`
      : isPage && item.page?.slug
        ? `/play/${encodeURIComponent(item.page.slug)}`
        : item.kind === 'crew_seat' && item.crew?.crew_id
          ? `/crews/${encodeURIComponent(item.crew.crew_id)}`
          : null
  const footnote =
    item.kind === 'crew_seat'
      ? `${item.made} of ${item.total} in`
      : item.kind === 'crew_save'
        ? 'Only you see this'
        : isPage
          ? 'Anyone with the link'
          : 'Join once'

  return (
    <div className="bg-surface rounded-card border-[1.5px] border-primary-600 p-4 flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-primary-text">
            <Icon name={isPage ? 'eye' : 'person.3.fill'} size={12} />
            {eyebrowHref ? (
              <Link href={eyebrowHref} className="truncate text-[10px] font-black tracking-[0.6px] uppercase hover:underline">
                {eyebrow}
              </Link>
            ) : (
              <span className="truncate text-[10px] font-black tracking-[0.6px] uppercase">{eyebrow}</span>
            )}
          </div>
          <p className="mt-0.5 text-[15px] font-bold text-ink">{item.title}</p>
          <p className="text-xs font-medium text-muted truncate">{item.subtitle}</p>
        </div>
        {item.deadline_at !== null ? <DeadlinePill iso={item.deadline_at} /> : null}
      </div>

      <div className="flex items-center gap-2">
        <span className="flex-1 text-xs font-medium text-muted">{footnote}</span>
        {(item.actions ?? []).map((a) => {
          const key = `${item.id}:${a.id}`
          const primary = a.style === 'primary'
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onAction(item, a)}
              disabled={busy !== null}
              className={`min-w-16 h-8 px-3 rounded-pill text-xs font-bold transition-opacity disabled:cursor-default ${
                primary ? 'bg-primary-fill text-on-primary hover:bg-primary-fill-pressed' : 'bg-mist text-ink hover:bg-silver'
              } ${busy !== null && busy !== key ? 'opacity-50' : ''}`}
            >
              {busy === key ? '…' : a.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * "5h left" / "Sat 7:30 pm", red inside the last day.
 *
 * ⚠ The clock is SUBSCRIBED, not read during render: the label depends on the viewer's timezone and
 * on now, neither of which the server has. The server snapshot is null, so the server (and the first
 * client pass) draw a neutral "Before picks lock"; after hydration the pill tells the truth, and it
 * keeps telling it — the minute ticks, so "40m left" counts down while the dashboard is open.
 */
export function DeadlinePill({ iso }: { iso: string }) {
  const now = useSyncExternalStore(subscribeMinute, currentMinute, () => null)
  const urgent = now !== null && Date.parse(iso) - now < 86_400_000
  return (
    <span
      className={`shrink-0 px-2 py-0.5 rounded-pill text-[11px] font-bold ${
        urgent ? 'bg-danger-100 text-danger-700' : 'bg-warning-100 text-warning-700'
      }`}
    >
      {now === null ? 'Before picks lock' : deadlineLabel(iso, now)}
    </span>
  )
}

const MINUTE = 60_000
/** Stable within a minute — useSyncExternalStore needs the same snapshot until something changes. */
const currentMinute = () => Math.floor(Date.now() / MINUTE) * MINUTE
function subscribeMinute(notify: () => void) {
  const id = window.setInterval(notify, MINUTE / 4)
  return () => window.clearInterval(id)
}
