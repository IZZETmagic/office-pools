import type { Metadata } from 'next'

/**
 * Pool landing pages are hidden from search engines by default (Ryan, 2026-12-20:
 * "hide landing pages from search engines by default").
 *
 * A landing page shows members' names to anyone with its link. The link is for
 * sharing with people the admin invites, not for being found in a search, so
 * every page under /play carries `noindex, nofollow`: noindex keeps it out of
 * results, nofollow stops a crawler walking on from it to the join page and the
 * TV board.
 *
 * ⚠ robots.txt must keep ALLOWING /play/. A crawler that is disallowed never
 * fetches the page, so it never reads this tag, and the address can still be
 * listed from a link elsewhere. The tag is the thing that hides it.
 */
export const LANDING_PAGE_ROBOTS = { index: false, follow: false } satisfies Metadata['robots']
