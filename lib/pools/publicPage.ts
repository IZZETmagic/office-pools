// =============================================================
// Members' names on public pages (Customize Design step 7, piece 4 — migration 218)
// =============================================================
// Decided 2026-12-20 (Ryan): a landing page and its TV board show the name a member plays under in
// the pool, never an email; members are told once when a page turns on; each can hide theirs on
// public pages, which shows their initials.
//
//   publicName           a member's name as a public page shows it (initials if they hide it)
//   queuePublicPageOn    the one push, queued by the design route when a page turns on
//   composePublicPageOn  composes it at send time — skipped if the page is off again, or they hide
//   readPublicPageNeeds  the Activity → Needs you card: "This pool has a public page", with
//                        Show my initials / Keep my name; it goes when answered
//
// Disclosure gate: "When one of your pools gets a public page, we tell you once, because your name
// shows on it, and you can show your initials instead."
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import type { NeedItem } from '@/lib/activity/needsYou'
import { landingState } from '@/lib/pools/landing'
import { enqueue, type Composed, type OutboxRow } from '@/lib/notifications/outbox'

/**
 * A member's name on a public page: as they play under it, or their initials ("Tommy O" → "T. O.",
 * "IZZETmagic" → "I.") when they've chosen to hide it.
 */
export function publicName(name: string, hide: boolean): string {
  const clean = name.trim()
  if (!hide) return clean || 'Player'
  const words = clean.split(/[\s._-]+/).filter(Boolean)
  const letters = words.slice(0, 2).map((w) => `${[...w][0]!.toUpperCase()}.`)
  return letters.length ? letters.join(' ') : 'P.'
}

/** Which of these members hide their name on public pages. One read. */
export async function hiddenNames(admin: SupabaseClient, userIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(userIds)].filter(Boolean)
  if (!ids.length) return new Set()
  const { data, error } = await admin.from('users').select('user_id').in('user_id', ids).eq('hide_name_on_public_pages', true)
  // A failed read hides everyone: a public page must not show a name it couldn't check.
  if (error) return new Set(ids)
  return new Set(((data ?? []) as { user_id: string }[]).map((u) => u.user_id))
}

// ── The push ───────────────────────────────────────────────────────────────────────────────

/** Queue "this pool has a public page" for every member but the one who turned it on. Once each. */
export async function queuePublicPageOn(admin: SupabaseClient, a: { poolId: string; actorId: string }): Promise<number[]> {
  const { data, error } = await admin.from('pool_members').select('user_id').eq('pool_id', a.poolId).neq('user_id', a.actorId)
  if (error) throw new Error(`pool_members: ${error.message}`)
  const members = ((data ?? []) as { user_id: string }[]).map((m) => m.user_id)
  return enqueue(
    admin,
    members.map((userId) => ({
      type: 'public_page_on' as const,
      userId,
      poolId: a.poolId,
      // Once per pool per member, however often the page is turned off and on.
      dedupKey: `public_page_on:${a.poolId}:${userId}`,
      payload: { actorId: a.actorId },
    })),
  )
}

export async function composePublicPageOn(admin: SupabaseClient, rows: OutboxRow[]): Promise<Map<number, Composed>> {
  const poolIds = [...new Set(rows.map((r) => r.pool_id).filter((p): p is string => !!p))]
  const userIds = [...new Set(rows.map((r) => r.user_id).filter((u): u is string => !!u))]
  const [pools, members, hidden] = await Promise.all([
    admin.from('pools').select('pool_id, pool_name, brand_slug, brand_landing_on, status, archived_at, landing_takedowns(taken_down_at)').in('pool_id', poolIds),
    admin.from('pool_members').select('pool_id, user_id, public_page_seen_at').in('pool_id', poolIds),
    hiddenNames(admin, userIds),
  ])
  for (const r of [pools, members]) if (r.error) throw new Error(r.error.message)
  const poolById = new Map(((pools.data ?? []) as Array<{ pool_id: string; pool_name: string } & Parameters<typeof landingState>[0]>).map((p) => [p.pool_id, p]))
  const membership = new Map(
    ((members.data ?? []) as Array<{ pool_id: string; user_id: string; public_page_seen_at: string | null }>).map((m) => [`${m.pool_id}:${m.user_id}`, m]),
  )
  const out = new Map<number, Composed>()
  for (const row of rows) {
    const pool = row.pool_id ? poolById.get(row.pool_id) : undefined
    if (!pool || !row.user_id) { out.set(row.outbox_id, { skip: 'not_found' }); continue }
    const m = membership.get(`${row.pool_id}:${row.user_id}`)
    // Off again, left the pool, already answered, or already hiding their name: nothing to tell.
    if (landingState(pool) !== 'live' || !m || m.public_page_seen_at || hidden.has(row.user_id)) {
      out.set(row.outbox_id, { skip: 'no_longer_true' }); continue
    }
    out.set(row.outbox_id, {
      emails: [],
      push: {
        title: 'Your pool has a public page',
        body: `${pool.pool_name} now has a public page, and your name shows on it. You can show your initials instead.`,
        data: { type: 'public_page', pool_id: row.pool_id as string },
      },
    })
  }
  return out
}

// ── The Activity card ──────────────────────────────────────────────────────────────────────

type MemberRow = {
  public_page_seen_at: string | null
  pools: {
    pool_id: string
    pool_name: string
    brand_slug: string | null
    brand_landing_on: boolean | null
    status: string | null
    archived_at: string | null
    landing_takedowns?: { taken_down_at: string } | { taken_down_at: string }[] | null
  } | null
}

/** Pure: one card per pool whose public page is live and that this member hasn't answered. */
export function buildPublicPageNeeds(rows: MemberRow[], hides: boolean): NeedItem[] {
  if (hides) return []
  return rows
    .filter((r) => r.pools && !r.public_page_seen_at && landingState(r.pools) === 'live')
    .map((r) => ({
      id: `need-public-page-${r.pools!.pool_id}`,
      kind: 'public_page' as const,
      pool_id: r.pools!.pool_id,
      pool_name: r.pools!.pool_name,
      entry_id: '',
      title: `${r.pools!.pool_name} has a public page`,
      subtitle: 'Your name shows on it. You can show your initials instead.',
      deadline_at: null,
      made: 0,
      total: 1,
      cta: 'Show my initials',
      link: null,
      actions: [
        { id: 'keep_name' as const, label: 'Keep my name', style: 'secondary' as const },
        { id: 'hide_name' as const, label: 'Show my initials', style: 'primary' as const },
      ],
      page: { slug: r.pools!.brand_slug! },
    }))
}

export async function readPublicPageNeeds(admin: SupabaseClient, userId: string): Promise<NeedItem[]> {
  const [rows, me] = await Promise.all([
    admin
      .from('pool_members')
      .select('public_page_seen_at, pools!inner(pool_id, pool_name, brand_slug, brand_landing_on, status, archived_at, landing_takedowns(taken_down_at))')
      .eq('user_id', userId)
      .is('public_page_seen_at', null)
      .not('pools.brand_slug', 'is', null)
      .eq('pools.brand_landing_on', true),
    admin.from('users').select('hide_name_on_public_pages').eq('user_id', userId).maybeSingle(),
  ])
  if (rows.error) throw new Error(`pool_members: ${rows.error.message}`)
  return buildPublicPageNeeds((rows.data ?? []) as unknown as MemberRow[], !!(me.data as { hide_name_on_public_pages?: boolean } | null)?.hide_name_on_public_pages)
}
