'use client'

// Profile → Notifications (the hub's settings door). The Email Notifications card, moved out of the
// old Account tab (app/profile/ProfilePage.tsx, retired 2026-12-19) to be its own page, as the app's
// is (mobile/app/settings/notifications.tsx). The website sends email only — the app's push half has
// no counterpart here.
//
// ⭐ Old emails reach this page: their "Notification Settings" link is the Profile's old ?tab=settings
// (lib/profile/doors.ts LEGACY_TABS).

import { useState, useEffect, useCallback } from 'react'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import type { MemberNotice } from '@/lib/notifications/registry'

/**
 * What one notification switch sends, in the registry's own words (N2): each
 * notice's title over its sentence, as the app lists them. With no list it
 * shows the switch's old one-line summary; with an empty one it says so,
 * because a switch that controls nothing should not look like it does.
 */
function SwitchNotices({ notices, fallback }: { notices: MemberNotice[] | null; fallback: string }) {
  if (notices === null) return <p className="text-xs text-muted">{fallback}</p>
  if (notices.length === 0) return <p className="text-xs text-muted">Nothing is sent under this switch at the moment.</p>
  return (
    <ul className="mt-1 space-y-2">
      {notices.map((n) => (
        <li key={n.key} className="text-xs text-muted leading-snug">
          {n.title ? <span className="block font-semibold text-ink">{n.title}</span> : null}
          {n.sentence}
        </li>
      ))}
    </ul>
  )
}

export function NotificationSettings() {
  // Notification preferences
  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>({
    POOL_ACTIVITY: true,
    PREDICTIONS: true,
    MATCH_RESULTS: true,
    LEADERBOARD: true,
    ADMIN: true,
    COMMUNITY: true,
    NEWS: true,
  })
  const [notifLoading, setNotifLoading] = useState(true)
  const [notifUpdating, setNotifUpdating] = useState<string | null>(null)
  // What each switch actually sends, in the registry's own words (N2). Null
  // until it loads, and if it can't: then each row keeps its one-line summary.
  const [notices, setNotices] = useState<MemberNotice[] | null>(null)

  const NOTIF_OPTIONS = [
    { key: 'POOL_ACTIVITY', label: 'Pool Activity', desc: 'Join/leave pool, invitations' },
    { key: 'PREDICTIONS', label: 'Predictions', desc: 'Deadline reminders, submission confirmations' },
    { key: 'MATCH_RESULTS', label: 'Match Results', desc: 'Match results and points earned' },
    { key: 'LEADERBOARD', label: 'Leaderboard Updates', desc: 'Rank changes, weekly standings' },
    { key: 'ADMIN', label: 'Admin Notifications', desc: 'Settings changed, member removed, predictions unlocked' },
    { key: 'COMMUNITY', label: 'Community & Mentions', desc: 'When someone @mentions you in a pool chat' },
    { key: 'NEWS', label: 'News from SportPool', desc: 'What\'s new, short surveys, starting a pool of your own' },
  ]

  useEffect(() => {
    fetch('/api/notifications/preferences')
      .then((res) => res.json())
      .then((data) => {
        if (data.preferences) setNotifPrefs(data.preferences)
        if (Array.isArray(data.notices)) setNotices(data.notices)
      })
      .catch(() => {})
      .finally(() => setNotifLoading(false))
  }, [])

  const handleToggleNotif = useCallback(async (key: string) => {
    const newValue = !notifPrefs[key]
    setNotifUpdating(key)
    setNotifPrefs((prev) => ({ ...prev, [key]: newValue }))

    try {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topicKey: key, enabled: newValue }),
      })
      // A refusal is a failure too. Until 2026-10-05 only a network error
      // reverted, so a change the server turned down stayed on screen as saved.
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    } catch {
      // Revert on failure
      setNotifPrefs((prev) => ({ ...prev, [key]: !newValue }))
    } finally {
      setNotifUpdating(null)
    }
  }, [notifPrefs])

  return (
      <Card>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-control bg-warning-50 flex items-center justify-center">
            <Icon name="bell.fill" size={16} weight="semibold" className="text-amber-text" />
          </div>
          <h4 className="text-base font-semibold text-ink">Email Notifications</h4>
        </div>
        <p className="text-sm text-muted mb-4">
          Choose which email notifications you&apos;d like to receive.
          {notices && ' Under each switch is exactly what it sends you.'}
        </p>
        <div className="space-y-3">
          {notifLoading ? (
            <div className="bg-snow rounded-control p-4 text-center">
              <p className="text-sm text-muted">Loading preferences...</p>
            </div>
          ) : (
            NOTIF_OPTIONS.map((opt) => (
              <label
                key={opt.key}
                className="flex items-center justify-between gap-3 p-3 bg-snow rounded-control cursor-pointer hover:bg-mist dark:hover:bg-silver transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink">{opt.label}</p>
                  <SwitchNotices
                    notices={notices?.filter((n) => n.category === opt.key && n.channels.includes('email')) ?? null}
                    fallback={opt.desc}
                  />
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notifPrefs[opt.key]}
                  disabled={notifUpdating === opt.key}
                  onClick={() => handleToggleNotif(opt.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-pill border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 ${
                    notifPrefs[opt.key] ? 'bg-primary-600' : 'bg-silver'
                  } ${notifUpdating === opt.key ? 'opacity-50' : ''}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-pill bg-white shadow-sm transform transition duration-200 ease-in-out ${
                      notifPrefs[opt.key] ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </label>
            ))
          )}
        </div>
      </Card>

  )
}
