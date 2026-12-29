// Push notification categories — the switches. A push never names one itself:
// it names its registry kind (lib/notifications/registry.ts), and the transport
// takes the kind's category from there, so no push can skip a switch (N4).
//
// Categories mirror the email Resend topics (lib/email/topics.ts) so the UX
// can group them together in the Profile screen — except GAMIFICATION, which
// is push-only (no equivalent email blast for badges / level-ups / streaks).
//
// Stored as boolean columns in the `push_notification_preferences` table.
// Default for all but NEWS is `true` so newly-registered users receive every
// push until they explicitly opt out. NEWS (migration 230) is the other way
// round: nobody gets it until they switch it on.

export const PUSH_CATEGORIES = [
  'POOL_ACTIVITY',
  'PREDICTIONS',
  'MATCH_RESULTS',
  'LEADERBOARD',
  'ADMIN',
  'COMMUNITY',
  'GAMIFICATION',
  'NEWS',
] as const

export type PushCategory = (typeof PUSH_CATEGORIES)[number]

/** Map from API enum to the snake_case column name in push_notification_preferences. */
export const PUSH_CATEGORY_COLUMNS: Record<PushCategory, string> = {
  POOL_ACTIVITY: 'pool_activity',
  PREDICTIONS: 'predictions',
  MATCH_RESULTS: 'match_results',
  LEADERBOARD: 'leaderboard',
  ADMIN: 'admin',
  COMMUNITY: 'community',
  GAMIFICATION: 'gamification',
  NEWS: 'news',
}

/** Off until the member switches it on, so no row, or no answer, means off. Every other switch starts on. */
export const PUSH_OFF_UNTIL_ASKED: ReadonlySet<PushCategory> = new Set<PushCategory>(['NEWS'])

/** Whether a switch is on, from a member's row in push_notification_preferences (null: they have none). */
export function pushSwitchOn(row: Record<string, unknown> | null, category: PushCategory): boolean {
  const said = row?.[PUSH_CATEGORY_COLUMNS[category]]
  return typeof said === 'boolean' ? said : !PUSH_OFF_UNTIL_ASKED.has(category)
}

export const PUSH_CATEGORY_LABELS: Record<
  PushCategory,
  { name: string; description: string }
> = {
  POOL_ACTIVITY: {
    name: 'Pool Activity',
    description: 'Join/leave a pool, invitations, pool updates',
  },
  PREDICTIONS: {
    name: 'Predictions',
    description: 'Deadline reminders, submission confirmations',
  },
  MATCH_RESULTS: {
    name: 'Match Results',
    description: 'Per-match outcomes and matchday recaps',
  },
  LEADERBOARD: {
    name: 'Leaderboard',
    description: 'Rank changes and leaderboard shake-ups',
  },
  ADMIN: {
    name: 'Admin Alerts',
    description: 'Settings changed, points adjusted, member actions',
  },
  COMMUNITY: {
    name: 'Community',
    description: '@mentions and pool chat messages',
  },
  GAMIFICATION: {
    name: 'Achievements',
    description: 'Badges, level-ups, streaks, matchday MVP',
  },
  NEWS: {
    name: 'News from SportPool',
    description: 'What’s new at SportPool, now and then',
  },
}
