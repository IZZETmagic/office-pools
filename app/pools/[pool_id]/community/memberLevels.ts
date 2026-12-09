// =============================================================
// Each member's level, XP and badges, for Banter.
// =============================================================
// Two ways to the same pills:
//
// · `storedMemberLevels` — a World Cup pool (full tournament or progressive).
//   Reads what the scoring path already stored per entry (`entry_xp_state`:
//   total XP, level, its high-water mark, earned badges), which is what the
//   leaderboard and the app show. Since 2026-12-08 (recommendation 4, step 3)
//   Banter no longer downloads every pick in the pool to work it out again.
//
// · `computeMemberLevels` — worked out in the browser, as Banter always did.
//   Still used for a LEAGUE pool, which has no stored XP (`entry_xp_state` is
//   empty for league entries), and for a Bracket pool, whose picks the page
//   already holds. Moved here verbatim from CommunityTab so a script can run it
//   (scripts/verify-banter-levels.ts compares the two on production pools).
// =============================================================

import type { MemberData, MatchData, TeamData, PredictionData, MatchScoreNarrow, EntryStatsData, BPGroupRanking, BPThirdPlaceRanking, BPKnockoutPick } from '../types'
import type { MemberWithLevel } from './types'
import { computeFullXPBreakdown, BADGE_DEFINITIONS, type EarnedBadge } from '../analytics/xpSystem'
import { computeFullBPXPBreakdown } from '../analytics/bracketPickerXpSystem'
import { matchScoresToPredictionResults, computeCrowdConsensus, applyCrowdOverlay, computeStreaks } from '../analytics/analyticsHelpers'
import { calculateGroupStandings, rankThirdPlaceTeams, GROUP_LETTERS } from '@/lib/tournament'
import type { GroupStanding, Team, MatchConductData } from '@/lib/tournament'
import type { MatchWithResult } from '@/lib/bracketPickerScoring'
import { getLevelName } from '@/lib/levelNames'

export type ComputeMemberLevelsInput = {
  members: MemberData[]
  matches: MatchData[]
  teams: TeamData[]
  conductData: MatchConductData[]
  predictionMode: string
  allPredictions: PredictionData[]
  matchScores: MatchScoreNarrow[]
  entryStats: EntryStatsData[]
  allBPGroupRankings: BPGroupRanking[]
  allBPThirdPlaceRankings: BPThirdPlaceRanking[]
  allBPKnockoutPicks: BPKnockoutPick[]
  poolCreatedAt: string
}

/** Worked out in the browser from every pick and score row in the pool. */
export function computeMemberLevels({
  members, matches, teams, conductData, predictionMode, allPredictions, matchScores,
  entryStats, allBPGroupRankings, allBPThirdPlaceRankings, allBPKnockoutPicks, poolCreatedAt,
}: ComputeMemberLevelsInput): Map<string, MemberWithLevel> {
  const map = new Map<string, MemberWithLevel>()
  const isBP = predictionMode === 'bracket_picker'

  // Pre-compute bracket picker tournament data once (shared across all members)
  let bpActualGroupStandings: Map<string, GroupStanding[]> | null = null
  let bpActualThirdPlaceQualifierTeamIds: Set<string> | null = null
  let bpCompletedMatches: MatchWithResult[] = []

  if (isBP) {
    // Actual scores for group standings
    const actualScores = new Map<string, { home: number; away: number }>()
    for (const m of matches) {
      if (m.stage === 'group' && (m.is_completed || m.status === 'live') && m.home_score_ft !== null && m.away_score_ft !== null) {
        actualScores.set(m.match_id, { home: m.home_score_ft, away: m.away_score_ft })
      }
    }

    const tournamentTeams: Team[] = teams.map(t => ({
      team_id: t.team_id, country_name: t.country_name, country_code: t.country_code,
      group_letter: t.group_letter, fifa_ranking_points: t.fifa_ranking_points, flag_url: t.flag_url,
    }))
    const tournamentMatches = matches.map(m => ({
      match_id: m.match_id, match_number: m.match_number, stage: m.stage, group_letter: m.group_letter,
      match_date: m.match_date, venue: m.venue, status: m.status, home_team_id: m.home_team_id,
      away_team_id: m.away_team_id, home_team_placeholder: m.home_team_placeholder,
      away_team_placeholder: m.away_team_placeholder,
      home_team: m.home_team ? { country_name: m.home_team.country_name, flag_url: null } : null,
      away_team: m.away_team ? { country_name: m.away_team.country_name, flag_url: null } : null,
    }))
    const groupMatches = tournamentMatches.filter(m => m.stage === 'group')

    bpActualGroupStandings = new Map<string, GroupStanding[]>()
    for (const letter of GROUP_LETTERS) {
      const gMatches = groupMatches.filter(m => m.group_letter === letter)
      bpActualGroupStandings.set(letter, calculateGroupStandings(letter, gMatches, actualScores, tournamentTeams, conductData))
    }

    const rankedThirds = rankThirdPlaceTeams(bpActualGroupStandings)
    bpActualThirdPlaceQualifierTeamIds = new Set(rankedThirds.slice(0, 8).map(t => t.team_id))

    bpCompletedMatches = matches
      .filter(m => m.stage !== 'group' && m.is_completed)
      .map(m => ({
        match_id: m.match_id, match_number: m.match_number, stage: m.stage,
        group_letter: m.group_letter, match_date: m.match_date, venue: m.venue,
        status: m.status, home_team_id: m.home_team_id, away_team_id: m.away_team_id,
        home_team_placeholder: m.home_team_placeholder, away_team_placeholder: m.away_team_placeholder,
        home_team: m.home_team ? { country_name: m.home_team.country_name, flag_url: null } : null,
        away_team: m.away_team ? { country_name: m.away_team.country_name, flag_url: null } : null,
        is_completed: m.is_completed, home_score_ft: m.home_score_ft, away_score_ft: m.away_score_ft,
        home_score_pso: m.home_score_pso, away_score_pso: m.away_score_pso, winner_team_id: m.winner_team_id,
      }))
  }

  const defaultLevel = (userId: string, username: string, fullName: string, rank: number | null): MemberWithLevel => ({
    user_id: userId, username, full_name: fullName, level: 1, level_name: 'Rookie', total_xp: 0, current_rank: rank, badges: [],
  })

  // Pool-wide, identical for every member — computed once instead of being
  // rebuilt (a full scan of every prediction in the pool) on each iteration.
  const crowdConsensus = computeCrowdConsensus(matches, allPredictions, members)

  // Same max(highest, current) the leaderboard API uses to floor a live level.
  const everReachedByEntry = new Map(
    entryStats.map(e => [e.entry_id, Math.max(e.highest_level_reached ?? 1, e.current_level ?? 1)]),
  )

  // FORM = post-match only: exclude live/in-progress matches so badge-flex /
  // form cards freeze during a live game (computed once for all members).
  const completedMatchIds = new Set(matches.filter(m => m.is_completed).map(m => m.match_id))

  for (const member of members) {
    const entries = member.entries ?? []
    const bestEntry = entries.length > 0
      ? entries.reduce((best, e) => (e.total_points > best.total_points ? e : best), entries[0])
      : null

    if (!bestEntry) {
      map.set(member.user_id, defaultLevel(member.user_id, member.users.username, member.users.full_name, null))
      continue
    }

    try {
      if (isBP && bpActualGroupStandings && bpActualThirdPlaceQualifierTeamIds) {
        // Bracket picker mode: use BP XP system
        const entryGroupRankings = allBPGroupRankings.filter(r => r.entry_id === bestEntry.entry_id)
        const entryThirdPlaceRankings = allBPThirdPlaceRankings.filter(r => r.entry_id === bestEntry.entry_id)
        const entryKnockoutPicks = allBPKnockoutPicks.filter(r => r.entry_id === bestEntry.entry_id)

        if (entryGroupRankings.length === 0 && entryKnockoutPicks.length === 0) {
          map.set(member.user_id, defaultLevel(member.user_id, member.users.username, member.users.full_name, bestEntry.current_rank ?? null))
          continue
        }

        const bpBreakdown = computeFullBPXPBreakdown({
          groupRankings: entryGroupRankings,
          thirdPlaceRankings: entryThirdPlaceRankings,
          knockoutPicks: entryKnockoutPicks,
          actualGroupStandings: bpActualGroupStandings,
          actualThirdPlaceQualifierTeamIds: bpActualThirdPlaceQualifierTeamIds,
          completedMatches: bpCompletedMatches,
          matches,
          teams,
          submittedAt: bestEntry.predictions_submitted_at ?? null,
          poolCreatedAt,
        })

        map.set(member.user_id, {
          user_id: member.user_id,
          username: member.users.username,
          full_name: member.users.full_name,
          level: bpBreakdown.currentLevel.level,
          level_name: bpBreakdown.currentLevel.name,
          total_xp: bpBreakdown.totalXP,
          current_rank: bestEntry.current_rank ?? null,
          badges: bpBreakdown.earnedBadges,
        })
      } else {
        // Standard mode: use regular XP system
        const entryPreds = allPredictions.filter(p => p.entry_id === bestEntry.entry_id)
        const entryMatchScores = matchScores.filter(ms => ms.entry_id === bestEntry.entry_id)

        if (entryPreds.length === 0 && entryMatchScores.length === 0) {
          map.set(member.user_id, defaultLevel(member.user_id, member.users.username, member.users.full_name, bestEntry.current_rank ?? null))
          continue
        }

        const predResults = matchScoresToPredictionResults(entryMatchScores, completedMatchIds)
        const streakData = computeStreaks(predResults)
        const crowdData = applyCrowdOverlay(crowdConsensus, entryPreds)

        const xpBreakdown = computeFullXPBreakdown({
          predictionResults: predResults,
          matches,
          crowdData,
          streaks: streakData,
          entryPredictions: entryPreds,
          entryRank: bestEntry.current_rank,
          totalMatches: matches.length,
          // Level ratchet (migration 026) — same floor the leaderboard reads
          // and the mobile API applies. Without it the pill beside a name here
          // disagreed with that member's own leaderboard row.
          everReachedLevel: everReachedByEntry.get(bestEntry.entry_id),
        })

        map.set(member.user_id, {
          user_id: member.user_id,
          username: member.users.username,
          full_name: member.users.full_name,
          level: xpBreakdown.currentLevel.level,
          level_name: xpBreakdown.currentLevel.name,
          total_xp: xpBreakdown.totalXP,
          current_rank: bestEntry.current_rank ?? null,
          badges: xpBreakdown.earnedBadges,
        })
      }
    } catch {
      map.set(member.user_id, defaultLevel(member.user_id, member.users.username, member.users.full_name, bestEntry.current_rank ?? null))
    }
  }

  return map
}

/** The member's entry Banter speaks for: the one with the most points. */
function bestEntryOf(member: MemberData) {
  const entries = member.entries ?? []
  return entries.length > 0
    ? entries.reduce((best, e) => (e.total_points > best.total_points ? e : best), entries[0])
    : null
}

const BADGE_BY_ID = new Map(BADGE_DEFINITIONS.map((b) => [b.id, b]))

/**
 * From what the scoring path stored for each entry — the leaderboard's numbers.
 *
 * · Level is `max(highest_level_reached, current_level)`, the floor the
 *   leaderboard and the app apply (migration 026), named the way they name it.
 * · Badges are the entry's current set (`earned_badge_ids` — the FULL set since
 *   2026-12-09, Dark Horse included) plus every badge it ever unlocked
 *   (`badge_unlocks`): the rule the Form tab and the app use, so a badge earned
 *   once never vanishes from Banter either. Top Dog is the exception — it means
 *   "#1 now", so it shows only while it is in the current set.
 * · Newest unlock first, each with its unlock time, for Banter's "unlocked a
 *   badge" and "hot streak" lines. ⚠ Unlock times written before 12 July 2026
 *   are a backfill (one timestamp for nearly all of them).
 * · An entry with no stored row is a Rookie on 0, as before.
 */
export function storedMemberLevels(
  members: MemberData[],
  entryStats: EntryStatsData[],
  unlockedAt: Map<string, Map<string, string>>,
): Map<string, MemberWithLevel> {
  const statsByEntry = new Map(entryStats.map((s) => [s.entry_id, s]))
  const map = new Map<string, MemberWithLevel>()
  for (const member of members) {
    const best = bestEntryOf(member)
    const stats = best ? statsByEntry.get(best.entry_id) : undefined
    if (!best || !stats) {
      map.set(member.user_id, {
        user_id: member.user_id, username: member.users.username, full_name: member.users.full_name,
        level: 1, level_name: 'Rookie', total_xp: 0, current_rank: best?.current_rank ?? null, badges: [],
      })
      continue
    }
    const level = Math.max(stats.highest_level_reached ?? 1, stats.current_level ?? 1)
    const times = unlockedAt.get(best.entry_id) ?? new Map<string, string>()
    const current = stats.earned_badge_ids ?? []
    const ever = [...times.keys()].filter((id) => id !== 'top_dog')
    const badges: EarnedBadge[] = [...new Set([...current, ...ever])]
      .map((id) => BADGE_BY_ID.get(id))
      .filter((b): b is NonNullable<typeof b> => b !== undefined)
      .map((b) => ({ ...b }))
      .sort((a, b) => (times.get(b.id) ?? '').localeCompare(times.get(a.id) ?? ''))
    map.set(member.user_id, {
      user_id: member.user_id,
      username: member.users.username,
      full_name: member.users.full_name,
      level,
      level_name: getLevelName(level),
      total_xp: stats.total_xp ?? 0,
      current_rank: best.current_rank ?? null,
      badges,
      badgeUnlockedAt: Object.fromEntries(times),
    })
  }
  return map
}
