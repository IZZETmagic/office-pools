// =============================================================
// THE APP'S POOL CARDS, FROM THE WEBSITE'S CARD READ
// =============================================================
// Item 9, step 5. The app's Home built its cards with its own ~600 lines of
// reads (mobile/lib/useHomeData.ts): the memberships, a roll-up per pool, a
// roll-up per competition, every pick row, the three bracket tables, the
// rounds, an unread count per pool, and the home-scoring route on top. It
// agreed with the website on points and rank, and differed on bracket
// progress, level, league form dots and the matchweek being played.
//
// Now `GET /api/me/pool-cards` returns this, built on `readPoolCards` — the
// read the website's Home and Pools already share — with the app's extras
// switched on (avatars, picks on finished pools, accuracy and streak) and the
// unread counts added here, since only the app shows them on the card.
//
// ⚠ THE WIRE SHAPE IS THE APP'S `PoolSummary`, nearly field for field, so the
// phone maps it without deciding anything. Two things stay on the phone:
//   - the initials, from `fullName` (the phone already has `initialsOf`);
//   - "needs predictions", which is the app's own rule (lib/needsPredictions
//     in mobile/) — this sends its inputs, not an answer.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { readPoolCards, type CardAccuracy, type CardMembership, type CardPoolRow, type PoolCardFields } from '@/lib/pools/cardRead'
import { isSingleDecision } from '@/lib/pools/card'
import { getLevelName } from '@/lib/levelNames'
import type { createAdminClient } from '@/lib/supabase/server'

type AdminClient = ReturnType<typeof createAdminClient>

/** The pool columns the app's card prints, on top of what the card read needs. */
export type AppPoolRow = CardPoolRow & {
  pool_name: string
  pool_code: string
  brand_name: string | null
  brand_emoji: string | null
  brand_color: string | null
  brand_accent?: string | null
  brand_logo_url: string | null
  is_private: boolean | null
}

type AppMembership = CardMembership<AppPoolRow> & { last_read_at: string | null }

/** Only what a stat block prints — the same narrowing the home-scoring route did. */
export type AppLeagueFacts = {
  leagueMode: string | null
  openMatchweek: number | null
  /** The matchweek being played; NULL between rounds. The tile prefers it. */
  inPlayMatchweek: number | null
  matchweekCount: number | null
  showdown: {
    duelPoints: number
    won: number
    tied: number
    lost: number
    /** won | tied | lost | bye, oldest first — NOT the accuracy tiers. */
    recentDuels: string[]
  } | null
  lms: {
    roundsWon: number
    roundNumber: number | null
    clubsUsed: number
    clubPool: number
    survivorsLeft: number
    roundEntrants: number
    isEliminated: boolean
    /** The matchweek that knocked them out of the open round; null while they are in. */
    eliminatedMatchweek: number | null
    /** False for a member who joined after the round started: they enter the next one. */
    inRound: boolean
    /**
     * The club they are backing, shortened ("Man Utd"): the one in the matchweek being PLAYED, else
     * the open week's. Null when they have not picked. The card shows its crest (Ryan, 2026-12-23).
     */
    clubName: string | null
    clubCrest: string | null
  } | null
  table: {
    spotOn: number
    clubCount: number
    averageOff: number | null
    hasTable: boolean
    isFinal: boolean
  } | null
}

export type AppPoolCard = {
  poolId: string
  poolName: string
  poolCode: string
  predictionMode: string | null
  leagueMode: string | null
  brandName: string | null
  brandEmoji: string | null
  brandColor: string | null
  /** The design's accent (the picks ring and status on the full-colour card). Added for Customize Design step 2. */
  brandAccent: string | null
  brandLogoUrl: string | null
  status: string
  /** A league pool's is the open matchweek's lock, not the season end. */
  predictionDeadline: string | null
  tournamentId: string
  externalLeagueId: number | null
  isPrivate: boolean
  role: string
  joinedAt: string
  memberCount: number
  /** The first three members by join date. */
  members: Array<{ userId: string; fullName: string | null; avatarBuild: unknown; avatarColour: string | null }>
  currentRank: number | null
  /** The pool leaderboard's total (`seasonTotalPoints`). */
  totalPoints: number
  /** NULL for a league pool: XP is World Cup machinery. */
  level: { number: number; name: string } | null
  totalEntries: number
  hasScoringStarted: boolean
  /** The card's own answer, the website's: used by the app to sort. */
  hasSubmittedPredictions: boolean
  // --- the inputs to the app's `poolNeedsPredictions`, its rule unchanged ---
  entryCount: number
  bestEntrySubmitted: boolean
  openRoundUnsubmitted: boolean
  /** A league pool's answer for the open matchweek; NULL for a World Cup pool. */
  leagueHasSubmitted: boolean | null
  picksDue: boolean
  predictionsCompleted: number
  predictionsTotal: number
  isSingleDecision: boolean
  league: AppLeagueFacts | null
  /** Newest FIRST, at most 5 — the order the app's dots render. */
  formResults: string[]
  accuracyStats: CardAccuracy | null
  unreadBanterCount: number
  /** When this member pinned the pool (migration 221), or null. Pinned pools lead every list. */
  pinnedAt: string | null
}

export type AppPoolCards = {
  profile: {
    appUserId: string
    fullName: string | null
    username: string | null
    email: string | null
    memberSince: string | null
  }
  /** Every pool not archived, newest membership first. The phone sorts. */
  cards: AppPoolCard[]
  /** The longest current scoring run across every entry. */
  bestStreak: number
}

/** One card, as the app reads it. Pure, so the mapping is tested on its own. */
export function toAppPoolCard(
  card: AppPoolRow & PoolCardFields,
  extras: { entryCount: number; unreadBanterCount: number },
): AppPoolCard {
  const isLeague = card.prediction_mode === 'league_pickem'
  return {
    poolId: card.pool_id,
    poolName: card.pool_name,
    poolCode: card.pool_code,
    predictionMode: card.prediction_mode,
    leagueMode: card.league_mode,
    brandName: card.brand_name,
    brandEmoji: card.brand_emoji,
    brandColor: card.brand_color,
    brandAccent: card.brand_accent ?? null,
    brandLogoUrl: card.brand_logo_url,
    status: card.status,
    predictionDeadline: card.prediction_deadline,
    tournamentId: card.tournament_id,
    externalLeagueId: card.externalLeagueId,
    isPrivate: !!card.is_private,
    role: card.role,
    joinedAt: card.joined_at,
    pinnedAt: card.pinned_at ?? null,
    memberCount: card.memberCount,
    members: card.members.map((m) => ({
      userId: m.user_id,
      fullName: m.full_name,
      avatarBuild: m.avatar_build ?? null,
      avatarColour: m.avatar_colour ?? null,
    })),
    currentRank: card.current_rank,
    totalPoints: card.total_points,
    level: card.highest_level == null ? null : { number: card.highest_level, name: getLevelName(card.highest_level) },
    totalEntries: card.totalEntries,
    hasScoringStarted: card.hasScoringStarted,
    hasSubmittedPredictions: card.has_submitted_predictions,
    entryCount: extras.entryCount,
    bestEntrySubmitted: card.best_entry_submitted,
    openRoundUnsubmitted: card.open_round_unsubmitted,
    leagueHasSubmitted: isLeague ? card.has_submitted_predictions : null,
    picksDue: card.picks_due,
    predictionsCompleted: card.predictedMatches,
    predictionsTotal: card.totalMatches,
    isSingleDecision: isLeague ? isSingleDecision({ league_mode: card.league_mode }) : false,
    league: isLeague
      ? {
          leagueMode: card.league_mode,
          openMatchweek: card.openMatchweekNumber,
          inPlayMatchweek: card.inPlayMatchweekNumber,
          matchweekCount: card.matchweekCount,
          showdown: card.showdown
            ? {
                duelPoints: card.showdown.duelPoints,
                won: card.showdown.won,
                tied: card.showdown.tied,
                lost: card.showdown.lost,
                recentDuels: card.showdown.recentDuels,
              }
            : null,
          lms: card.lms
            ? {
                roundsWon: card.lms.roundsWon,
                roundNumber: card.lms.roundNumber,
                clubsUsed: card.lms.clubsUsed,
                clubPool: card.lms.clubPool,
                survivorsLeft: card.lms.survivorsLeft,
                roundEntrants: card.lms.roundEntrants,
                isEliminated: card.lms.isEliminated,
                eliminatedMatchweek: card.lms.eliminatedMatchweek,
                inRound: card.lms.inRound,
                // In play wins: from Friday's kickoff the open week is the NEXT one, and the club the
                // member is watching is this week's.
                clubName: card.lms.inPlayClubName ?? card.lms.openClubName,
                clubCrest: card.lms.inPlayClubName ? card.lms.inPlayClubCrest : card.lms.openClubCrest,
              }
            : null,
          table: card.table
            ? {
                spotOn: card.table.spotOn,
                clubCount: card.table.clubCount,
                averageOff: card.table.averageOff,
                hasTable: card.table.hasTable,
                isFinal: card.table.isFinal,
              }
            : null,
        }
      : null,
    // The card read's form is oldest first; the app's dots render newest first.
    formResults: [...card.form].reverse(),
    accuracyStats: card.accuracy ?? null,
    unreadBanterCount: extras.unreadBanterCount,
  }
}

/**
 * Banter messages from others since this member last read the pool.
 *
 * Read with the member's own client, so the access rules decide what counts —
 * the same query the app ran per pool. A deleted message is not an unread one
 * (148). An error counts 0 and is logged.
 */
async function countUnread(
  supabase: SupabaseClient,
  poolId: string,
  appUserId: string,
  lastReadAt: string | null,
): Promise<number> {
  let query = supabase
    .from('pool_messages')
    .select('message_id', { count: 'exact', head: true })
    .eq('pool_id', poolId)
    .neq('user_id', appUserId)
    .is('deleted_at', null)
  if (lastReadAt) query = query.gt('created_at', lastReadAt)
  const { count, error } = await query
  if (error) console.error(`[app-cards] unread ${poolId} — ${error.code || 'no-code'}: ${error.message}`)
  return count ?? 0
}

/**
 * Everything the app's Home and Pools tabs draw, for one member.
 *
 * @param supabase  the member's own client (their Bearer token).
 * @param admin     the service role, passed to the card read for the scoring
 *                  tables that are deny-all to members — see `readPoolCards`.
 * @param appUserId `users.user_id` of the signed-in member, resolved by the
 *                  route from the token — never taken from the request.
 */
export async function readAppPoolCards(
  supabase: SupabaseClient,
  admin: AdminClient,
  appUserId: string,
): Promise<AppPoolCards> {
  const [profileRes, membershipRes] = await Promise.all([
    // Emails are read with the server's client, their own included
    admin
      .from('users')
      .select('user_id, full_name, username, email, created_at')
      .eq('user_id', appUserId)
      .single(),
    supabase
      .from('pool_members')
      .select(`
        role,
        joined_at,
        last_read_at,
        pools!inner(
          pool_id, pool_name, pool_code, status, archived_at, is_private,
          prediction_deadline, prediction_mode, tournament_id,
          league_mode, league_season_id, league_table_lock_at, league_start_matchweek,
          brand_name, brand_emoji, brand_color, brand_accent, brand_logo_url
        ),
        pool_entries(entry_id, has_submitted_predictions, current_rank, scored_total_points)
      `)
      .eq('user_id', appUserId)
      // ⚠ Archive is its own axis (migration 040): an archived pool is still
      // `status = 'open'`. `!inner` makes this drop the membership row.
      .is('pools.archived_at', null)
      .order('joined_at', { ascending: false }),
  ])
  if (profileRes.error || !profileRes.data) {
    throw new Error(`profile — ${profileRes.error?.message ?? 'not found'}`)
  }
  if (membershipRes.error) throw new Error(`memberships — ${membershipRes.error.message}`)

  const memberships = (membershipRes.data ?? []) as unknown as AppMembership[]

  const [cards, unread] = await Promise.all([
    readPoolCards(supabase, admin, memberships, 'app-cards', {
      faceAvatars: true,
      countFinishedPicks: true,
      accuracy: true,
      pinsOf: appUserId,
    }),
    Promise.all(
      memberships.map((m) => countUnread(supabase, m.pools.pool_id, appUserId, m.last_read_at)),
    ),
  ])

  const profile = profileRes.data as {
    user_id: string
    full_name: string | null
    username: string | null
    email: string | null
    created_at: string | null
  }
  return {
    profile: {
      appUserId: profile.user_id,
      fullName: profile.full_name,
      username: profile.username,
      email: profile.email,
      memberSince: profile.created_at,
    },
    // `readPoolCards` returns one card per membership, in order.
    cards: cards.map((card, i) =>
      toAppPoolCard(card, {
        entryCount: (memberships[i].pool_entries ?? []).length,
        unreadBanterCount: unread[i],
      }),
    ),
    bestStreak: Math.max(0, ...cards.map((c) => c.streak ?? 0)),
  }
}
