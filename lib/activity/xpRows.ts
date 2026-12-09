// =============================================================
// The Activity feed's XP rows, served from what is stored.
// =============================================================
// The app built these on the phone (mobile/lib/useActivity.ts, appendXPEvents)
// from one `/analytics` call per World Cup entry, at every Activity load — the
// busiest app route. Here they are built from stored data instead:
//   · per-match and bonus XP from `entry_xp_state.xp_events` (migration 201);
//   · badges that pay XP from the stored set (`earned_badge_ids`) plus every
//     badge ever unlocked (`badge_unlocks`) — the rule the Form tab, the app's
//     analytics and Banter use; Top Dog only while it is held;
//   · dates from when each match completed (`lib/fixtures`).
// Same ids, titles, icons and metadata as the phone's, so the feed, its cache
// and its keys are unchanged. Recommendation 5, step 2
// (drafts/2026-12-09_activity_without_per_entry_calls_plan.md).
//
// ⚠ ALL OR NOTHING. If any of the member's World Cup entries that has a stored
// row has no `xp_events` yet (not yet backfilled or re-scored), `readXpItems`
// returns null and the app builds the rows itself, as before — a feed with
// some entries' XP missing would read as XP lost.
// An entry whose stored total XP is 0 has no XP events by definition, so a
// missing `xp_events` there means "none", not "not yet". The scoring path
// never writes events for an entry without picks (computePoolEntryAnalytics
// skips it), nor for bracket entries, so without this rule those entries
// would hold their owners on the old path for ever.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { BADGE_DEFINITIONS } from '@/app/pools/[pool_id]/analytics/xpSystem'
import { readCompletedMatchTimes } from '@/lib/fixtures/completedMatchTimes'
import type { XpEvents } from './xpEvents'

/** The raw feed-item shape `/activity` returns (the route's `ActivityItem`). */
export type XpFeedItem = {
  activity_id: string
  pool_id: string
  activity_type: 'xp_gain'
  title: string
  body: string
  icon: string
  color_key: 'success' | 'accent'
  metadata: Record<string, unknown>
  is_read: true
  created_at: string
  link: { pathname: '/pool/[id]'; params: { id: string } }
}

export type XpRowEntry = {
  entryId: string
  entryName: string
  poolId: string
  poolName: string
  tournamentId: string | null
  predictionsSubmittedAt: string | null
  entryCreatedAt: string
  joinedAt: string
  events: XpEvents | null
  /** The badges shown for this entry, with when each was unlocked if known. */
  badges: { id: string; unlockedAt: string | null }[]
}

/**
 * Unlock times written by the 12 July 2026 backfill are one shared timestamp,
 * not the moment a badge was earned. Such a row is dated the way the phone
 * always dated a badge (the tournament's last completed match), not to it.
 */
const BACKFILL_MINUTE = '2026-07-12T23:33'
const isRealUnlockTime = (t: string | null): t is string =>
  !!t && !new Date(t).toISOString().startsWith(BACKFILL_MINUTE)

const BADGE_BY_ID = new Map(BADGE_DEFINITIONS.map((b) => [b.id, b]))

export function buildXpRows(entries: XpRowEntry[], matchTimes: Map<string, string>): XpFeedItem[] {
  const out: XpFeedItem[] = []
  for (const e of entries) {
    const body = `${e.entryName} · ${e.poolName}`
    const row = (id: string, title: string, icon: string, color: 'success' | 'accent', createdAt: string, meta: Record<string, unknown>): XpFeedItem => ({
      activity_id: id,
      pool_id: e.poolId,
      activity_type: 'xp_gain',
      title,
      body,
      icon,
      color_key: color,
      metadata: { pool_name: e.poolName, entry_name: e.entryName, ...meta },
      is_read: true,
      created_at: createdAt,
      link: { pathname: '/pool/[id]', params: { id: e.poolId } },
    })
    const timeOf = (n: number | null) =>
      e.tournamentId && n ? matchTimes.get(`${e.tournamentId}:${n}`) : undefined

    for (const m of e.events?.match ?? []) {
      if (!(m.xp > 0)) continue
      const ts = timeOf(m.n)
      if (!ts) continue
      out.push(row(`xp_gain-${e.entryId}-match-${m.n}`, `+${m.xp} XP — Match ${m.n}`,
        'chart.line.uptrend.xyaxis', 'success', ts,
        { xp_delta: m.xp, source: 'match', label: `Match ${m.n} · ${m.tier}`, match_number: m.n }))
    }

    for (const b of e.events?.bonus ?? []) {
      if (!(b.xp > 0)) continue
      const ts = timeOf(b.n)
      if (!ts) continue
      out.push(row(`xp_gain-${e.entryId}-bonus-${b.type}-${b.n ?? 'na'}`, `+${b.xp} XP bonus — ${b.label}`,
        'sparkles', 'accent', ts,
        { xp_delta: b.xp, source: 'bonus', label: b.label, ...(b.n ? { match_number: b.n } : {}) }))
    }

    // A badge's fallback date: the tournament's last completed match, then the
    // entry's own dates — the phone's chain, so no badge is ever dated ahead.
    let latest: string | null = null
    if (e.tournamentId) {
      for (const [k, v] of matchTimes) {
        if (k.startsWith(`${e.tournamentId}:`) && (!latest || v > latest)) latest = v
      }
    }
    const fallback = latest ?? e.predictionsSubmittedAt ?? e.entryCreatedAt ?? e.joinedAt
    for (const b of e.badges) {
      const def = BADGE_BY_ID.get(b.id)
      if (!def || !(def.xpBonus > 0)) continue
      const ts = isRealUnlockTime(b.unlockedAt) ? b.unlockedAt : fallback
      if (!ts) continue
      out.push(row(`xp_gain-${e.entryId}-badge-${b.id}`, `${def.name} badge — +${def.xpBonus} XP`,
        'rosette', 'accent', ts,
        { xp_delta: def.xpBonus, source: 'badge', label: def.name }))
    }
  }
  return out
}

/** One membership's slice, as `/activity` reads it. */
export type XpMembership = {
  joined_at: string
  pools: { pool_id: string; pool_name: string; tournament_id: string | null; league_season_id: string | null } | null
  pool_entries: { entry_id: string; entry_name: string; predictions_submitted_at: string | null; created_at: string }[]
}

/**
 * Every XP row for a member, from stored data — or null when any World Cup
 * entry with a stored row has no `xp_events` yet (the app then builds them).
 */
export async function readXpItems(admin: SupabaseClient, memberships: XpMembership[]): Promise<XpFeedItem[] | null> {
  const anchors = memberships.flatMap((m) =>
    !m.pools || m.pools.league_season_id
      ? []
      : (m.pool_entries ?? []).map((e) => ({ m, pool: m.pools!, e })),
  )
  if (anchors.length === 0) return []
  const ids = anchors.map((a) => a.e.entry_id)

  const stored = new Map<string, { xp_events: XpEvents | null; earned_badge_ids: string[] | null; total_xp: number | null }>()
  const unlocked = new Map<string, Map<string, string>>()
  for (let i = 0; i < ids.length; i += 200) {
    const slice = ids.slice(i, i + 200)
    const { data: xs, error: xErr } = await admin
      .from('entry_xp_state').select('entry_id, xp_events, earned_badge_ids, total_xp').in('entry_id', slice)
    if (xErr) throw new Error(`entry_xp_state: ${xErr.message}`)
    for (const x of (xs ?? []) as Array<{ entry_id: string; xp_events: XpEvents | null; earned_badge_ids: string[] | null; total_xp: number | null }>) {
      stored.set(x.entry_id, x)
    }
    for (let from = 0; ; from += 1000) {
      const { data: us, error: uErr } = await admin
        .from('badge_unlocks').select('entry_id, badge_id, unlocked_at').in('entry_id', slice)
        .order('entry_id').order('badge_id').range(from, from + 999)
      if (uErr) throw new Error(`badge_unlocks: ${uErr.message}`)
      for (const u of (us ?? []) as Array<{ entry_id: string; badge_id: string; unlocked_at: string }>) {
        if (!unlocked.has(u.entry_id)) unlocked.set(u.entry_id, new Map())
        unlocked.get(u.entry_id)!.set(u.badge_id, u.unlocked_at)
      }
      if (!us || us.length < 1000) break
    }
  }

  // All or nothing — see the header. Zero stored XP = no events.
  for (const id of ids) {
    const s = stored.get(id)
    if (s && s.xp_events == null && (s.total_xp ?? 0) > 0) return null
  }

  const tournamentIds = [...new Set(anchors.map((a) => a.pool.tournament_id).filter((t): t is string => !!t))]
  const { times, error } = await readCompletedMatchTimes(admin, tournamentIds)
  if (error) throw new Error(error)

  const entries: XpRowEntry[] = anchors.map(({ m, pool, e }) => {
    const s = stored.get(e.entry_id)
    const current = s?.earned_badge_ids ?? []
    const ever = unlocked.get(e.entry_id) ?? new Map<string, string>()
    const shown = [...new Set([...current, ...[...ever.keys()].filter((id) => id !== 'top_dog')])]
    return {
      entryId: e.entry_id,
      entryName: e.entry_name,
      poolId: pool.pool_id,
      poolName: pool.pool_name,
      tournamentId: pool.tournament_id,
      predictionsSubmittedAt: e.predictions_submitted_at,
      entryCreatedAt: e.created_at,
      joinedAt: m.joined_at,
      events: s?.xp_events ?? null,
      badges: shown.map((id) => ({ id, unlockedAt: ever.get(id) ?? null })),
    }
  })
  return buildXpRows(entries, times)
}
