// The Activity dot — when it lights (design review Decision 19, 2026-12-14).
//
// The app's rule, exactly (mobile/app/(tabs)/_layout.tsx): a decision still open in Needs you, or an
// @mention newer than the member's last visit to Activity. Nothing else lights it. A dot, never a
// number.
//
// Tooltip test (CLAUDE.md's disclosure gate): "A dot shows when something in Activity needs you, and
// goes when you've answered." That sentence is the link's hover text and screen-reader label too —
// `ACTIVITY_DOT_LABEL` below — so the explanation ships with the mechanism.
//
// PURE — tested in __tests__/dotRule.test.ts. The server read is readActivityDot.ts; the Activity
// page publishes the same rule over its own live list (app/activity/useActivityFeed.ts).

export const ACTIVITY_DOT_LABEL = "A dot shows when something in Activity needs you, and goes when you've answered."

/** `@username` as a whole token — `@sam` must not match `@samantha`. */
export function mentionMatcher(username: string): RegExp {
  return new RegExp(`@${username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`)
}

/**
 * A banter message that mentions the viewer: not their own, not from someone they blocked (158),
 * and a real `@username` token, not a substring. The Activity feed's mention rows use this too.
 */
export function isMentionOf(
  m: { user_id: string; content: string },
  viewerId: string,
  blocked: ReadonlySet<string>,
  matcher: RegExp,
): boolean {
  return m.user_id !== viewerId && !blocked.has(m.user_id) && matcher.test(m.content)
}

/**
 * Mentions the member hasn't seen. No `seenAt` means Activity has never been opened on a v2 build:
 * everything counts as read then (the feed's own rule), or the first visit would light the dot for
 * the member's whole history.
 */
export function unreadMentionCount(
  items: ReadonlyArray<{ activity_type: string; created_at: string }>,
  seenAt: string | null,
): number {
  if (!seenAt) return 0
  return items.filter((i) => i.activity_type === 'mention' && i.created_at > seenAt).length
}

/** The rule itself. */
export function activityDotOn(openNeeds: number, unreadMentions: number): boolean {
  return openNeeds > 0 || unreadMentions > 0
}
