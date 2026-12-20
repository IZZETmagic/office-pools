// The Activity dot's server read — yes or no, nothing else (Decision 19).
//
// ⚠ THE SAME READERS AS THE ACTIVITY PAGE, NOT A SECOND IMPLEMENTATION. Needs you is
// `readLeagueNeeds` + `readCrewNeeds`, and the mention rule is `isMentionOf` — exactly what
// app/api/users/[user_id]/activity/route.ts uses — so the dot and the page can't disagree about what
// "needs you" means.
//
// Cheapest first, and it stops at the first yes:
//   1. crew needs and an unread @mention (a few small reads);
//   2. only then the league Needs-you read, which is the expensive half of the Activity page.
// The answer is the same either way; only the cost changes.

import type { createAdminClient } from '@/lib/supabase/server'
import { readLeagueNeeds, type LeagueActivityPool } from './readLeagueActivity'
import { readCrewNeeds } from '@/lib/crews/needs'
import { readPublicPageNeeds } from '@/lib/pools/publicPage'
import { activityDotOn, isMentionOf, mentionMatcher } from './dotRule'

type Admin = ReturnType<typeof createAdminClient>

type MembershipRow = {
  pools: {
    pool_id: string
    pool_name: string
    league_season_id: string | null
    league_mode: string | null
    league_table_lock_at: string | null
    league_start_matchweek: number | null
    archived_at: string | null
  } | null
  pool_entries: Array<{ entry_id: string; entry_name: string; entry_number: number }> | null
}

export async function readActivityDot(admin: Admin, userId: string, now: number): Promise<boolean> {
  const [membershipRes, seenRes, meRes, blockRes, crewNeeds] = await Promise.all([
    // The page's membership read, cut to the columns Needs you uses.
    admin
      .from('pool_members')
      .select(
        `pools(pool_id, pool_name, league_season_id, league_mode, league_table_lock_at,
               league_start_matchweek, archived_at),
         pool_entries(entry_id, entry_name, entry_number)`,
      )
      .eq('user_id', userId),
    admin.from('user_activity_seen').select('seen_at').eq('user_id', userId).maybeSingle(),
    admin.from('users').select('username').eq('user_id', userId).maybeSingle(),
    admin.from('user_blocks').select('blocked_id').eq('blocker_id', userId),
    readCrewNeeds(admin, userId, now).catch((err) => {
      console.error('[activity-dot] crew needs failed', err)
      return []
    }),
  ])
  // The public-page card (218) lights the dot too. This route is the website's, which has the card.
  const publicPage = await readPublicPageNeeds(admin, userId).catch(() => [])
  if (publicPage.length > 0) return true
  if (membershipRes.error) throw new Error(`memberships: ${membershipRes.error.message}`)
  if (crewNeeds.length > 0) return true

  const memberships = (membershipRes.data ?? []) as unknown as MembershipRow[]
  const poolIds = memberships.map((m) => m.pools?.pool_id).filter((x): x is string => !!x)

  // ── An unread @mention ──
  // No seen row yet: everything counts as read (the feed's rule — see unreadMentionCount).
  const seenAt = (seenRes.data as { seen_at?: string } | null)?.seen_at ?? null
  const username = (meRes.data as { username?: string | null } | null)?.username
  if (seenAt && username && poolIds.length > 0) {
    const { data: msgs, error } = await admin
      .from('pool_messages')
      .select('user_id, content')
      .in('pool_id', poolIds)
      .ilike('content', `%@${username}%`)
      .gt('created_at', seenAt)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) console.error('[activity-dot] mentions failed', error.message)
    const blocked = new Set(((blockRes.data ?? []) as Array<{ blocked_id: string }>).map((b) => b.blocked_id))
    const matcher = mentionMatcher(username)
    const unread = ((msgs ?? []) as Array<{ user_id: string; content: string }>).filter((m) =>
      isMentionOf(m, userId, blocked, matcher),
    ).length
    if (unread > 0) return true
  }

  // ── League Needs you — last, because it is the expensive read ──
  const leaguePools: LeagueActivityPool[] = memberships
    .filter((m) => m.pools?.league_mode)
    .map((m) => {
      const pool = m.pools!
      return {
        poolId: pool.pool_id,
        poolName: pool.pool_name,
        seasonId: pool.league_season_id,
        mode: pool.league_mode,
        tableLockAt: pool.league_table_lock_at,
        startMatchweek: pool.league_start_matchweek,
        archivedAt: pool.archived_at,
        entries: [...(m.pool_entries ?? [])]
          .sort((a, b) => a.entry_number - b.entry_number)
          .map((e) => ({ entryId: e.entry_id, entryName: e.entry_name })),
        // Stories only — Needs you never reads it.
        entrantCount: null,
      }
    })
  const leagueNeeds = await readLeagueNeeds(admin, leaguePools, now)
  return activityDotOn(leagueNeeds.length, 0)
}
