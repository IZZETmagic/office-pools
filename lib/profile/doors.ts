// =============================================================
// THE PROFILE HUB'S DOORS — the website's copy of the app's
// =============================================================
// Ryan, 2026-12-19: "align the web app to the mobile app Profile page … and then make the mobile
// web view the same as what's on the mobile app". The app's Profile tab is a hub of eight doors
// (mobile/app/(tabs)/profile.tsx), four features then four settings, each opening its own page.
// This is that list for the website, in the app's order and the app's words, with two exceptions
// the website earns: Notifications says email (the website sends no push), and Account leaves out
// "sign out" (the website's Sign Out is in its own top menu).
//
// ⭐ A door with no `href` is a page not built yet. It draws with the app's "SOON" chip and opens
// nothing — the app's rule (mobile/components/profile/HubTile.tsx): "visibly part of the plan,
// never a door into an empty screen". Every door is built now (Seasons in step 2, Scouting Report
// in step 3 of drafts/2026-12-19_profile_web_hub_plan.md); the rule stays for the next one.
//
// PURE — no React, no Supabase — so the tests and the server pages share it.
// =============================================================

export type DoorId =
  | 'seasons'
  | 'trophies'
  | 'scouting'
  | 'crews'
  | 'account'
  | 'notifications'
  | 'archived'
  | 'help'

/** The app's tile tints: features in colour, settings in slate so they read as settings. */
export type DoorTint = 'primary' | 'amber' | 'green' | 'red' | 'slate'

export type Door = {
  id: DoorId
  title: string
  /** The page it opens. Null: not built yet, drawn with "SOON". */
  href: string | null
  icon: string
  tint: DoorTint
  kind: 'feature' | 'setting'
  /** What the tile says when there is nothing of the member's own to say. */
  teaser: string
}

export const DOORS: readonly Door[] = [
  { id: 'seasons', title: 'Seasons', href: '/profile/seasons', icon: 'calendar', tint: 'primary', kind: 'feature',
    teaser: 'Every competition you’ve played' },
  { id: 'trophies', title: 'Trophy Room', href: '/profile/trophies', icon: 'trophy.fill', tint: 'amber', kind: 'feature',
    teaser: 'Your trophies' },
  { id: 'scouting', title: 'Scouting Report', href: '/profile/scouting', icon: 'binoculars', tint: 'green', kind: 'feature',
    teaser: 'How you pick, across every league pool' },
  { id: 'crews', title: 'My Crews', href: '/profile/crews', icon: 'person.3.fill', tint: 'red', kind: 'feature',
    teaser: 'The people you keep playing with' },
  { id: 'account', title: 'Account', href: '/profile/account', icon: 'person.crop.circle.fill', tint: 'slate', kind: 'setting',
    teaser: 'Name, password and appearance' },
  { id: 'notifications', title: 'Notifications', href: '/profile/notifications', icon: 'bell.fill', tint: 'slate', kind: 'setting',
    teaser: 'Email alerts and news' },
  { id: 'archived', title: 'Archived Pools', href: '/profile/archived', icon: 'archivebox.fill', tint: 'slate', kind: 'setting',
    teaser: 'Pools an admin has archived' },
  { id: 'help', title: 'Help & Legal', href: '/profile/help', icon: 'questionmark.circle.fill', tint: 'slate', kind: 'setting',
    teaser: 'FAQs, privacy, terms and contact' },
]

export const doorById = (id: DoorId): Door => DOORS.find((d) => d.id === id) as Door

/**
 * Where an old Profile link (?tab=…) goes now.
 *
 * ⚠⚠ THESE LINKS LIVE IN INBOXES FOR GOOD. Every notification email's "Notification Settings" and
 * default unsubscribe link is `?tab=settings` (lib/email/templates.ts) — a tab that never existed,
 * so until this change it landed on Statistics. Admin notices link `?tab=archived`; crew pages
 * `?tab=crews`; the avatar studio `?tab=account`. None of them may ever 404 or land somewhere wrong.
 *
 * Null: no tab, or one we do not know — stay on the hub, no redirect (and so no loop).
 */
export const LEGACY_TABS: Readonly<Record<string, string>> = {
  settings: '/profile/notifications',
  account: '/profile/account',
  crews: '/profile/crews',
  archived: '/profile/archived',
  achievements: '/profile/trophies',
  // The two the website no longer has (Ryan, 2026-12-19: "Remove both, like the app").
  statistics: '/profile',
  predictions: '/profile',
}

export function legacyTabTarget(tab: string | null | undefined): string | null {
  if (!tab) return null
  return Object.prototype.hasOwnProperty.call(LEGACY_TABS, tab) ? LEGACY_TABS[tab] : '/profile'
}

// ---------------------------------------------------------------- the teasers, as the app words them

/** mobile/lib/profileHub.ts `trophyTeaser`, word for word: titles (podium 1sts), and trophies and badges as one number. */
export function trophyTeaser(won: number | null, titles: number | null = 0): string | null {
  if (won === null || titles === null) return null
  const parts: string[] = []
  if (titles > 0) parts.push(titles === 1 ? '1 title' : `${titles} titles`)
  if (won > 0) parts.push(won === 1 ? '1 trophy' : `${won.toLocaleString()} trophies`)
  if (parts.length === 0) return 'Your first trophy is waiting'
  return parts.join(' · ')
}

/** mobile/lib/crews.ts `crewsTeaser`, word for word: the first crew's name and how many more. */
export function crewsTeaser(names: readonly string[] | null): string {
  if (!names || names.length === 0) return 'The people you keep playing with'
  if (names.length === 1) return names[0]
  return `${names[0]} and ${names.length - 1} more`
}

/** The app's Archived Pools tile: a count, or that there are none. */
export function archivedTeaser(count: number | null): string {
  if (count === null) return doorById('archived').teaser
  return count > 0 ? `${count} archived` : 'None archived'
}

/**
 * Pools · Predictions · Trophies: the app's three (2026-09-28: Total Points summed games that do not add
 * up). The third was "Badges" until league trophies arrived (2026-12-26): it counts both now.
 */
export function hubStats(p: { pools: number; predictions: number; trophies: number | null }) {
  return [
    { label: 'Pools', value: p.pools },
    { label: 'Predictions', value: p.predictions },
    { label: 'Trophies', value: p.trophies ?? 0 },
  ]
}
