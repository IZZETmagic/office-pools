// =============================================================
// THE APP'S WORLD CUP LEADERBOARD, BUILT FROM THE SHARED POOL READ
// =============================================================
// Item 9, step 7. `GET /api/pools/:id/leaderboard` answers the app's pool
// screen. For a World Cup pool it used to make its own reads (fixtures,
// members, entries, scoring rows, stats rows, one match's scores) and work the
// awards out again on every request. It now takes the website page's pool read
// (`getPoolData`, cached until the pool changes, migration 209) and turns it
// into the response the app has always received, field for field.
//
// Pure, and apart from the route, so it can be checked against real pools
// without a signed-in request. A league pool never reaches it: the route
// answers those from the league engine's own read. One read per game.
// =============================================================

import type { PoolSharedData } from '@/lib/poolData'
import { getLevelName } from '@/lib/levelNames'
import { computePoolAwards, poolHasAwards, type PoolAwardType, type PoolSuperlativeType } from '@/lib/pools/awards'

/**
 * The emoji shipped app builds declare on an award and a superlative. The app
 * draws its own icon by `type`; these stay so the response keeps its shape.
 */
const AWARD_EMOJI: Record<PoolAwardType | PoolSuperlativeType, string> = {
  mvp: '🏆',
  contrarian: '🎲',
  crowd: '👥',
  hot: '🔥',
  cold: '❄️',
  sharpshooter: '🎯',
  climber: '📈',
  faller: '📉',
}

export type LeaderboardEntryResponse = {
  entry_id: string
  entry_name: string
  entry_number: number
  member_id: string
  user_id: string
  full_name: string
  username: string
  /** The colour this member picked — `users.avatar_colour`, migration 146. Null falls back to the hash of their id. */
  avatar_colour: string | null
  /**
   * The member's stored avatar — `users.avatar_build`, migration 147.
   *
   * ⚠ Raw JSONB. It is only trustworthy once `readStoredAvatarBuild` has checked it against the
   * asset bundle the CLIENT shipped with; the server cannot vouch for a config a newer bundle
   * wrote. A row this build cannot draw falls back to initials, which is correct, not a failure.
   */
  avatar_build: unknown
  match_points: number
  bonus_points: number
  point_adjustment: number
  total_points: number
  current_rank: number | null
  previous_rank: number | null
  has_submitted_predictions: boolean
  last_five: ('exact' | 'winner_gd' | 'winner' | 'miss' | 'no_pick')[]
  current_streak: { type: 'hot' | 'cold' | 'none'; length: number }
  hit_rate: number
  exact_count: number
  level: number
  level_name: string
  total_xp: number
  contrarian_wins: number
  crowd_agreement_pct: number
  total_completed: number
}

export type WorldCupLeaderboardBody = ReturnType<typeof buildWorldCupLeaderboard>

/**
 * The response body after `pool_id`, `prediction_mode` and `league`.
 *
 * `shared` must be the pool read for THIS pool (`getPoolData`): its members
 * carry only non-retired entries, with stored scoring laid over them.
 */
export function buildWorldCupLeaderboard(
  pool: { prediction_mode: string | null; league_season_id: string | null },
  shared: Pick<PoolSharedData, 'members' | 'entryStats' | 'matches' | 'matchdayMVP'>,
) {
  // The precomputed analytics row per entry (entry_xp_state), written by the
  // scoring path on every recalc: form, streak, hit rate, exact count, crowd
  // stats, XP and the ratcheted level (`current_level` is already floored,
  // migration 026).
  const statsByEntry = new Map(shared.entryStats.map((s) => [s.entry_id, s]))

  // Each entry's row, from stored values.
  const leaderboard: LeaderboardEntryResponse[] = []

  for (const member of shared.members) {
    const userInfo = member.users as
      | { full_name: string | null; username: string | null; avatar_colour: string | null; avatar_build?: unknown }
      | undefined
    for (const entry of member.entries ?? []) {
      const stats = statsByEntry.get(entry.entry_id)

      // An entry with no stored analytics row gets zeros — the same shape this
      // route has always returned for an entry with no predictions, which is
      // what bracket_picker entries are (their picks live in bracket_picker_*
      // tables, not `predictions`). Preserved deliberately rather than
      // "improved": mobile renders these today and a silent change would move
      // numbers members see.
      const matchPoints = stats ? entry.match_points ?? 0 : 0
      const bonusPoints = stats ? entry.bonus_points ?? 0 : 0
      const adjustment = entry.point_adjustment ?? 0

      const last_five: ('exact' | 'winner_gd' | 'winner' | 'miss' | 'no_pick')[] = stats
        ? [...(stats.last_five ?? [])]
        : []
      while (stats && last_five.length < 5) last_five.unshift('no_pick')

      const level = stats?.current_level ?? 1

      leaderboard.push({
        entry_id: entry.entry_id,
        entry_name: entry.entry_name,
        entry_number: entry.entry_number,
        member_id: entry.member_id,
        user_id: member.user_id,
        full_name: userInfo?.full_name ?? 'Unknown',
        username: userInfo?.username ?? '',
        avatar_colour: userInfo?.avatar_colour ?? null,
        avatar_build: userInfo?.avatar_build ?? null,
        match_points: matchPoints,
        bonus_points: bonusPoints,
        point_adjustment: adjustment,
        total_points: (entry.scored_total_points ?? 0) || (matchPoints + bonusPoints + adjustment),
        current_rank: entry.current_rank,
        previous_rank: entry.previous_rank,
        has_submitted_predictions: entry.has_submitted_predictions,
        last_five,
        current_streak: stats?.current_streak ?? { type: 'none', length: 0 },
        hit_rate: stats?.hit_rate ?? 0,
        exact_count: stats?.exact_count ?? 0,
        level,
        level_name: getLevelName(level),
        total_xp: stats?.total_xp ?? 0,
        contrarian_wins: stats?.contrarian_wins ?? 0,
        crowd_agreement_pct: stats?.crowd_agreement_pct ?? 0,
        total_completed: stats?.total_completed ?? 0,
      })
    }
  }

  // Sort by server-computed current_rank (includes all tiebreakers),
  // falling back to total_points if ranks are not yet computed
  leaderboard.sort((a, b) => {
    if (a.current_rank != null && b.current_rank != null) {
      if (a.current_rank !== b.current_rank) return a.current_rank - b.current_rank
    }
    return b.total_points - a.total_points
  })

  // Awards and superlatives: the ONE set of rules the website also runs
  // (lib/pools/awards.ts, Ryan's choice of 2026-12-12). Rows go in leaderboard
  // order, which is what decides MVP and every tie. The emoji stay in the
  // response because shipped app builds declare them; the app draws icons.
  const awardRules = poolHasAwards({
    predictionMode: pool.prediction_mode,
    // Always false here: a league pool returned above. Stated so the rule reads
    // the same in both callers.
    isLeague: pool.league_season_id != null,
  })
    ? computePoolAwards(
        leaderboard.map((e) => {
          const s = statsByEntry.get(e.entry_id)
          return {
            entry_id: e.entry_id,
            current_rank: e.current_rank,
            previous_rank: e.previous_rank,
            stats: s
              ? {
                  contrarian_wins: s.contrarian_wins ?? 0,
                  crowd_agreement_pct: s.crowd_agreement_pct ?? 0,
                  total_completed: s.total_completed ?? 0,
                  exact_count: s.exact_count ?? 0,
                  current_streak: s.current_streak ?? { type: 'none' as const, length: 0 },
                }
              : null,
          }
        }),
      )
    : { awards: [], superlatives: [] }

  const rowById = new Map(leaderboard.map((e) => [e.entry_id, e]))
  // The app names an entry the way its own rows do: the entry name, else the
  // member's name.
  const nameOf = (entryId: string) => {
    const e = rowById.get(entryId)
    return e ? e.entry_name || e.full_name : 'Unknown'
  }

  const awards = awardRules.awards.map((a) => ({
    type: a.type,
    emoji: AWARD_EMOJI[a.type],
    label: a.label,
    entry_id: a.entry_id,
  }))
  const superlatives = awardRules.superlatives.map((s) => ({
    type: s.type,
    emoji: AWARD_EMOJI[s.type],
    title: s.title,
    entry_id: s.entry_id,
    name: nameOf(s.entry_id),
    detail: s.detail,
  }))

  // --- Matchday MVP ---
  // Resolved inside the pool read, from that ONE match's score rows: the same
  // answer the website's banner shows.
  let matchday_mvp: { entry_id: string; entry_name: string; full_name: string; match_points: number; match_number: number } | null = null
  if (shared.matchdayMVP) {
    const bestEntry = rowById.get(shared.matchdayMVP.entry_id)
    if (bestEntry) {
      matchday_mvp = {
        entry_id: bestEntry.entry_id,
        entry_name: bestEntry.entry_name,
        full_name: bestEntry.full_name,
        match_points: shared.matchdayMVP.match_points,
        match_number: shared.matchdayMVP.match_number,
      }
    }
  }

  // --- Matchday Info ---
  // `shared.matches` is in match_number order.
  const completed = shared.matches.filter((m) => m.is_completed)
  const lastCompleted = completed.length > 0 ? completed[completed.length - 1] : null
  const upcomingMatches = shared.matches
    .filter((m) => !m.is_completed && m.status !== 'live')
    .sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime())
  const matchday_info = {
    last_match_number: lastCompleted?.match_number ?? null,
    next_match_date: upcomingMatches.length > 0 ? upcomingMatches[0].match_date : null,
    completed_count: completed.length,
    total_count: shared.matches.length,
  }

  return {
    entries: leaderboard,
    awards,
    superlatives,
    matchday_mvp,
    matchday_info,
  }
}
