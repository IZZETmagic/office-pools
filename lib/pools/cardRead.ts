// =============================================================
// ONE POOL CARD READ, FOR WEBSITE HOME AND THE POOLS LIST
// =============================================================
// Item 9, step 4. Home (`app/dashboard/page.tsx`) and the Pools list
// (`app/pools/page.tsx`) each built their pool cards with their own copy of the
// same ~250 lines. The copies had drifted, and the drift was visible:
//
//   - Home's points were picks + bonuses + adjustments; Pools' were picks +
//     bonuses only. Neither added Showdown duel points, which the pool's own
//     leaderboard does. One member, one pool, three numbers.
//   - Pools counted a World Cup entry's picks only when the entry had no XP
//     snapshot, so its "6 of 10 picked" pill read 0 for everyone else.
//   - Home downloaded every match in each shown World Cup competition, every
//     team and every conduct row, and used none of it.
//
// Now both pages pass their memberships here. Each page still decides WHICH
// pools it shows (Home: open and not archived; Pools: everything not archived,
// filtered after); this decides what each card says, once.
//
// ⚠⚠ THE POINTS ARE THE LEADERBOARD'S POINTS (Ryan, 2026-12-10: "They should
// show the same number"). `seasonTotalPoints` is what the pool's leaderboard
// prints: picks + bonuses + adjustments, plus Showdown duel points. The app's
// Home card already showed that (mobile/lib/useHomeData.ts). Do not rebuild it
// from the match and bonus columns here — that is how the copies drifted.
//
// What a card SHOWS still differs by game (lib/pools/card.ts, `kpiTiles`):
// Showdown leads with duel points and a W/T/L record, Last Man Standing has no
// points or rank at all, Table shows the table score. Only the number is one.
//
// ⭐ THE APP READS THIS TOO (item 9, step 5), through `GET /api/me/pool-cards`
// (lib/pools/appCards.ts). Ryan's rules where the two cards had differed
// (2026-12-10, "Use recommended rules"):
//   - A bracket picker entry's progress is its bracket picks out of the fixed
//     92 (the app's rule). Counting `predictions` rows out of 104 matches read
//     0 for every bracket entry.
//   - Before an entry's first scored match its level is worked out from its
//     picks, as the pool's Form tab shows it (the website's rule).
//   - League form dots and the matchweek being played come from here (the
//     website's), so the app gains both.
// The app's extras are behind `CardReadOptions`, so the website does not pay
// for what it does not draw.

import type { SupabaseClient } from '@supabase/supabase-js'
import { roundLabel } from '@/lib/competitionRounds'
import {
  getShadowReadPools,
  readEntryScoring,
  readRecentForm,
  seasonTotalPoints,
  type EntryScoring,
  type ScoringSource,
} from '@/lib/scoring/readSource'
import {
  readLeagueCardFacts,
  type LmsCardFacts,
  type ShowdownCardFacts,
  type TableCardFacts,
} from '@/lib/league/poolCards'
import { readPoolEntryFacts } from '@/lib/pools/entryFacts'
import { resolveEntryLevel } from '@/lib/entryLevel'
import { pickBestEntry } from '@/lib/bestEntry'
import {
  BRACKET_PICKER_PICK_TOTAL,
  countBracketPicks,
  countWorldCupPicks,
} from '@/lib/predictions/pickCounts'
import { readScoreSummaries, type ScoreSummaryRow } from '@/lib/scoring/scoreSummary'
import { countWorldCupMatches } from '@/lib/fixtures/matchCounts'
import { readRoundProgress } from '@/lib/rounds/roundProgress'
import type { PoolCardMember } from '@/lib/pools/card'
import type { PredictionMode } from '@/lib/predictionMode'
import type { createAdminClient } from '@/lib/supabase/server'

type AdminClient = ReturnType<typeof createAdminClient>

/** The pool columns this read needs. Pages may select more; they ride along. */
export type CardPoolRow = {
  pool_id: string
  status: string
  archived_at: string | null
  prediction_mode: PredictionMode
  prediction_deadline: string | null
  tournament_id: string
  league_mode: string | null
  league_season_id: string | null
  league_table_lock_at: string | null
  /** ⬅ 143. The matchweek this pool plays from; NULL means no floor. */
  league_start_matchweek: number | null
}

/** The entry columns this read needs. */
export type CardEntryRow = {
  entry_id: string
  has_submitted_predictions: boolean | null
  current_rank: number | null
  /** World Cup prod source only: picks + bonuses + adjustments, stored. */
  scored_total_points: number | null
}

export type CardMembership<P extends CardPoolRow = CardPoolRow> = {
  role: string
  joined_at: string
  pools: P
  pool_entries: CardEntryRow[] | null
}

type ScoreType = 'exact' | 'winner_gd' | 'winner' | 'miss'

/** What a surface needs beyond the website's card. All off by default. */
export type CardReadOptions = {
  /**
   * Each face's avatar config and colour. The app's card composes avatars on
   * the phone; so, since 2026-12-16, does the website's phone Home row (the
   * app's Home card) — the dashboard asks for them too.
   */
  faceAvatars?: boolean
  /**
   * Count picks on finished pools too. The app's Pools tab keeps a picks ring
   * on a finished pool ("98 of 104"); the website's pill says "Results" there
   * whatever the count, so it skips the reads.
   */
  countFinishedPicks?: boolean
  /**
   * Accuracy counts for the card's entry and the longest current streak across
   * the member's entries (`entry_match_score_summary`). The app's Profile tab
   * shows both.
   */
  accuracy?: boolean
  /**
   * The member whose pins to read (`pool_pins`, migration 221) — the caller's own user id. Without
   * it every card reads as unpinned. Read as the service role (the table is closed to members).
   */
  pinsOf?: string
}

export type CardAccuracy = {
  totalCompleted: number
  exactCount: number
  correctCount: number
}

/** What this read adds to (or replaces on) each pool row. */
export type PoolCardFields = {
  role: string
  joined_at: string
  /** The leaderboard's total — see the header. */
  total_points: number
  current_rank: number | null
  /** NULL for a league pool: there is no league XP system. */
  highest_level: number | null
  has_submitted_predictions: boolean
  /** 185's rule: not asked while the matchweek before is being played. */
  picks_due: boolean
  memberCount: number
  members: PoolCardMember[]
  totalEntries: number
  hasScoringStarted: boolean
  /** The open matchweek for a league, the whole tournament for a World Cup pool. */
  totalMatches: number
  predictedMatches: number
  /** Oldest first. The score tables' `score_type` CHECK allows these four only. */
  form: ScoreType[]
  currentRoundLabel: string | null
  /** A league pool's clock is the open matchweek's lock, not the season end. */
  prediction_deadline: string | null
  externalLeagueId: number | null
  openMatchweekNumber: number | null
  inPlayMatchweekNumber: number | null
  matchweekCount: number | null
  showdown: ShowdownCardFacts | null
  lms: LmsCardFacts | null
  table: TableCardFacts | null
  /** The entry this card describes: lowest leaderboard rank, then points. */
  best_entry_id: string | null
  /** `pool_entries.has_submitted_predictions` on that entry. */
  best_entry_submitted: boolean
  /** A progressive pool has an open round that entry has not submitted. */
  open_round_unsubmitted: boolean
  /** When the member pinned this pool (221), or null. Pinned pools lead every list (lib/pools/poolOrder.ts). */
  pinned_at: string | null
  /**
   * Only with `accuracy`. NULL when the member has no entry here; zeros when the
   * entry has nothing scored (a league entry, a bracket entry, before kickoff) —
   * the same answer the app's Profile tab got from the older home-scoring route.
   */
  accuracy?: CardAccuracy | null
  /** Only with `accuracy`. The longest current scoring run across this member's entries. */
  streak?: number
}

/**
 * The points a card shows for the entry it describes.
 *
 * Shadow and league pools carry their scores in `scored` (read with the
 * service role); a World Cup pool on the prod source carries them on its own
 * `pool_entries` row. Either way the answer is `seasonTotalPoints` — the sum
 * the leaderboard prints.
 */
export function cardTotalPoints(
  scored: Pick<EntryScoring, 'scored_total_points' | 'duel_points'> | null | undefined,
  entry: Pick<CardEntryRow, 'scored_total_points'> | null | undefined,
): number {
  if (scored) return seasonTotalPoints(scored)
  return seasonTotalPoints({ scored_total_points: entry?.scored_total_points ?? 0 })
}

/**
 * Build the cards for these memberships.
 *
 * @param supabase  the signed-in user's client. Everything it reads is decided
 *                  by the normal access rules.
 * @param scoringAdmin the service role, used ONLY for scoring tables that are
 *                  deny-all to members (`shadow_*`, `league_entry_totals`), and
 *                  only for entry and pool ids that came out of the user's own
 *                  membership read — so it never widens what they can see.
 * @param label     names the caller in error logs.
 * @param options   what this surface needs beyond the website's card.
 */
export async function readPoolCards<P extends CardPoolRow>(
  supabase: SupabaseClient,
  scoringAdmin: AdminClient,
  memberships: CardMembership<P>[],
  label: string,
  options: CardReadOptions = {},
): Promise<Array<P & PoolCardFields>> {
  if (memberships.length === 0) return []

  const isLeague = (p: CardPoolRow) => p.prediction_mode === 'league_pickem'
  const poolIds = Array.from(new Set(memberships.map((m) => m.pools.pool_id)))

  // --- the member's pins (221) ----------------------------------------------
  // ⚠ Tolerant: a failed read lists the pools unpinned rather than failing the cards — a pin only
  // moves a card, it never decides what one says.
  const pinnedAtByPool = new Map<string, string>()
  if (options.pinsOf && poolIds.length > 0) {
    const { data: pins, error: pinsErr } = await scoringAdmin
      .from('pool_pins')
      .select('pool_id, pinned_at')
      .eq('user_id', options.pinsOf)
      .in('pool_id', poolIds)
    if (pinsErr) {
      console.error(`[pool card] pins — ${pinsErr.code || 'no-code'}: ${pinsErr.message}`)
    }
    for (const p of (pins ?? []) as Array<{ pool_id: string; pinned_at: string }>) {
      pinnedAtByPool.set(p.pool_id, p.pinned_at)
    }
  }

  // --- entry counts and the scoring gate ------------------------------------
  // Entry counts and the World Cup arm of "has anything scored", for every pool
  // in ONE read (item 9, step 2; migration 208).
  const entryFacts = await readPoolEntryFacts(supabase, poolIds, label)
  const hasScoringByPool = new Map<string, boolean>()
  for (const [poolId, facts] of entryFacts) {
    if (facts.hasScoring) hasScoringByPool.set(poolId, true)
  }
  // The league arm of the same gate, over the table a league is scored into.
  //
  // ⚠ STILL A GATE, not `final_rank != null`. The league engine ranks every
  // entry from the moment the pool exists — four entries, no fixture played,
  // four rows all on zero, all ranked. "#1 of 4" before a ball is kicked is
  // what this suppresses.
  //
  // ⚠ ADMIN, NOT `supabase`: `league_entry_totals` is RLS-protected and the
  // user's client gets nothing back from it — which once left the Rank tile on
  // "—" on every league card.
  const leaguePoolIds = memberships.filter((m) => isLeague(m.pools)).map((m) => m.pools.pool_id)
  if (leaguePoolIds.length > 0) {
    const { data: leagueScored, error: leagueScoredErr } = await scoringAdmin
      .from('league_entry_totals')
      .select('pool_id')
      .in('pool_id', leaguePoolIds)
      .gt('total_points', 0)
    if (leagueScoredErr) {
      console.error(
        `[${label}] league scoring gate — ${leagueScoredErr.code || 'no-code'}: ${leagueScoredErr.message}`,
      )
    }
    for (const row of (leagueScored ?? []) as Array<{ pool_id: string }>) {
      hasScoringByPool.set(row.pool_id, true)
    }
  }

  // --- where each pool's scores live ----------------------------------------
  // ⚠ THREE-VALUED. A league pool is scored into `league_entry_totals`; a World
  // Cup pool on the shadow flag into `shadow_entry_totals` (RLS deny-all, so
  // the service role reads it); every other World Cup pool on its own
  // `pool_entries` rows. Reading a league pool as a World Cup one finds
  // nothing, silently, because empty is a valid result.
  const shadowPools = await getShadowReadPools(scoringAdmin)
  const sourceFor = (p: CardPoolRow): ScoringSource =>
    isLeague(p) ? 'league' : shadowPools.has(p.pool_id) ? 'shadow' : 'prod'

  const entryIdsBySource = { shadow: [] as string[], league: [] as string[] }
  for (const m of memberships) {
    const source = sourceFor(m.pools)
    if (source === 'prod') continue
    for (const e of m.pool_entries ?? []) entryIdsBySource[source].push(e.entry_id)
  }
  const scoredByEntry = new Map<string, EntryScoring>()
  for (const source of ['shadow', 'league'] as const) {
    if (entryIdsBySource[source].length === 0) continue
    const read = await readEntryScoring(scoringAdmin, entryIdsBySource[source], source)
    for (const [k, v] of read) scoredByEntry.set(k, v)
  }

  // "Best" = lowest leaderboard rank, so the card's rank, points, form and the
  // league facts below all describe the same entry. `scoredByEntry` is passed
  // because a shadow or league pool's ranks are NOT on `pool_entries`.
  const bestByPool = new Map<string, CardEntryRow | null>()
  for (const m of memberships) {
    const entries = m.pool_entries ?? []
    bestByPool.set(m.pools.pool_id, pickBestEntry(entries, scoredByEntry) ?? entries[0] ?? null)
  }

  // League facts the World Cup tables cannot answer: which matchweek is open,
  // when it locks, whether this member has done it. See lib/league/poolCards.ts.
  const leagueFacts = await readLeagueCardFacts(
    scoringAdmin,
    memberships
      .filter((m) => isLeague(m.pools))
      .map((m) => ({
        poolId: m.pools.pool_id,
        seasonId: m.pools.league_season_id,
        leagueMode: m.pools.league_mode,
        tableLockAt: m.pools.league_table_lock_at,
        startMatchweek: m.pools.league_start_matchweek ?? null,
        entryId: bestByPool.get(m.pools.pool_id)?.entry_id ?? null,
      })),
  )

  // --- World Cup only: XP level and pick counts ------------------------------
  // League entries are left out: no league entry has a row in either table.
  const worldCup = memberships.filter((m) => !isLeague(m.pools))
  const wcEntryIds = worldCup.flatMap((m) => (m.pool_entries ?? []).map((e) => e.entry_id))
  const levelByEntry = new Map<string, number>()
  if (wcEntryIds.length > 0) {
    const { data: xpRows, error: xpErr } = await supabase
      .from('entry_xp_state')
      .select('entry_id, current_level')
      .in('entry_id', wcEntryIds)
    if (xpErr) console.error(`[${label}] xp levels — ${xpErr.code || 'no-code'}: ${xpErr.message}`)
    for (const row of (xpRows ?? []) as Array<{ entry_id: string; current_level: number | null }>) {
      levelByEntry.set(row.entry_id, row.current_level ?? 1)
    }
  }

  // Picks are counted only where something shows the count:
  //   - an entry with no XP snapshot, whose level is worked out from its picks;
  //   - the card's own entry in an OPEN pool, for the "6 of 10 picked" pill.
  //     A completed pool's pill says "Results" whatever the count is — unless
  //     the surface asked (`countFinishedPicks`: the app's ring stays).
  //
  // ⚠ A BRACKET PICKER ENTRY'S PICKS ARE NOT IN `predictions`. Its pill counts
  // the three bracket tables, out of the fixed 92. Its LEVEL still counts
  // `predictions` (0, so Level 1 before scoring), which is what its Form tab
  // shows — so it is left out of the level counting, which would read 0 anyway.
  const isBracket = (p: CardPoolRow) => p.prediction_mode === 'bracket_picker'
  const bracketEntryIds = new Set(
    worldCup.filter((m) => isBracket(m.pools)).flatMap((m) => (m.pool_entries ?? []).map((e) => e.entry_id)),
  )
  const toCount = new Set<string>()
  const bracketToCount = new Set<string>()
  for (const id of wcEntryIds) if (!levelByEntry.has(id) && !bracketEntryIds.has(id)) toCount.add(id)
  for (const m of worldCup) {
    const best = bestByPool.get(m.pools.pool_id)
    if (!best || (m.pools.status !== 'open' && !options.countFinishedPicks)) continue
    ;(isBracket(m.pools) ? bracketToCount : toCount).add(best.entry_id)
  }
  const [predCountByEntry, bracketCountByEntry, matchCountByTournament] = await Promise.all([
    countWorldCupPicks(supabase, Array.from(toCount), label),
    countBracketPicks(supabase, Array.from(bracketToCount), label),
    countWorldCupMatches(supabase, worldCup.map((m) => m.pools.tournament_id), label),
  ])

  // --- the app's Profile numbers (`accuracy`) ----------------------------------
  // Every World Cup entry, because the streak is the longest across all of a
  // member's entries. A failure leaves them out rather than failing the cards:
  // they are a Profile statistic, and the card is the thing being looked at.
  const summaryByEntry = new Map<string, ScoreSummaryRow>()
  if (options.accuracy) {
    const ids = { shadow: [] as string[], prod: [] as string[] }
    for (const m of worldCup) {
      const source = sourceFor(m.pools)
      if (source === 'league') continue
      for (const e of m.pool_entries ?? []) ids[source].push(e.entry_id)
    }
    try {
      const [shadowRows, prodRows] = await Promise.all([
        readScoreSummaries(scoringAdmin, ids.shadow, 'shadow'),
        readScoreSummaries(scoringAdmin, ids.prod, 'prod'),
      ])
      for (const row of [...shadowRows, ...prodRows]) summaryByEntry.set(row.entry_id, row)
    } catch (err) {
      console.error(`[${label}] score summaries — ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  // The competition's colour key for the card stripe — `external_league_id`,
  // the same key CreatePoolModal builds a crest URL from, so the two cannot
  // drift apart.
  const leagueIdByTournament = new Map<string, number>()
  const tournamentIds = Array.from(new Set(memberships.map((m) => m.pools.tournament_id).filter(Boolean)))
  if (tournamentIds.length > 0) {
    const { data: comps } = await supabase
      .from('tournaments')
      .select('tournament_id, external_league_id')
      .in('tournament_id', tournamentIds)
    for (const row of (comps ?? []) as Array<{ tournament_id: string; external_league_id: number | null }>) {
      if (row.external_league_id != null) leagueIdByTournament.set(row.tournament_id, row.external_league_id)
    }
  }

  // --- per card ---------------------------------------------------------------
  return Promise.all(
    memberships.map(async (m) => {
      const pool = m.pools
      const entries = m.pool_entries ?? []
      const best = bestByPool.get(pool.pool_id) ?? null
      const bestId = best?.entry_id ?? null

      // Member count AND the first three faces, in ONE query.
      //
      // ⚠ `count: 'exact'` alongside `.limit(3)` still counts the WHOLE pool —
      // PostgREST's Content-Range total ignores the range — so the avatar stack
      // rides along on the count's round trip. Do not split it into two.
      const { data: memberFaces, count: memberCount, error: membersErr } = await supabase
        .from('pool_members')
        .select(
          options.faceAvatars
            ? 'user_id, users!inner(full_name, username, avatar_build, avatar_colour)'
            : 'user_id, users!inner(full_name, username)',
          { count: 'exact' },
        )
        .eq('pool_id', pool.pool_id)
        .order('joined_at', { ascending: true })
        .limit(3)
      // ⚠ Flattened to a string: `PostgrestError`'s message is non-enumerable,
      // and Next's dev overlay printed the object as a bare `{}`.
      if (membersErr) {
        console.error(
          `[pool card] member faces ${pool.pool_id} — ${membersErr.code || 'no-code'}: ` +
            `${membersErr.message} | details=${membersErr.details ?? '-'} | hint=${membersErr.hint ?? '-'}`,
        )
      }
      const members: PoolCardMember[] = ((memberFaces ?? []) as unknown as Array<{
        user_id: string
        users: {
          full_name: string | null
          username: string | null
          avatar_build?: unknown
          avatar_colour?: string | null
        }
      }>).map((f) => ({
        user_id: f.user_id,
        full_name: f.users?.full_name ?? null,
        username: f.users?.username ?? null,
        ...(options.faceAvatars
          ? { avatar_build: f.users?.avatar_build ?? null, avatar_colour: f.users?.avatar_colour ?? null }
          : {}),
      }))

      // A progressive pool's "submitted" comes from its round submissions:
      // the round flow never sets `pool_entries.has_submitted_predictions`.
      let anySubmitted = entries.some((e) => e.has_submitted_predictions)
      let currentRoundLabel: string | null = null
      let openRoundUnsubmitted = false
      if (pool.prediction_mode === 'progressive' && bestId) {
        const rounds = await readRoundProgress(supabase, pool.pool_id, bestId)
        if (rounds.openUnsubmitted.length > 0) {
          openRoundUnsubmitted = true
          anySubmitted = false
          currentRoundLabel = roundLabel(rounds.openUnsubmitted[0])
        } else if (rounds.submittedCount > 0) {
          anySubmitted = true
        }
      }

      const scoring = bestId ? scoredByEntry.get(bestId) : undefined
      const source = sourceFor(pool)
      // Form dots from the same source as the leaderboard. Bounded (5).
      const form = (bestId ? await readRecentForm(scoringAdmin, bestId, source, 5) : []) as ScoreType[]

      const league = leagueFacts.get(pool.pool_id)
      const totalMatches = matchCountByTournament.get(pool.tournament_id) ?? 0
      const bracket = isBracket(pool)
      const bestSummary = bestId ? summaryByEntry.get(bestId) : undefined

      const fields: PoolCardFields = {
        role: m.role,
        joined_at: m.joined_at,
        pinned_at: pinnedAtByPool.get(pool.pool_id) ?? null,
        total_points: cardTotalPoints(scoring, best),
        current_rank: scoring?.current_rank ?? best?.current_rank ?? null,
        // Highest level across this member's entries: the scored snapshot where
        // there is one, else the pre-tournament level from their picks. NULL for
        // a league pool — XP is World Cup machinery, and returned 1 for everyone.
        highest_level: league
          ? null
          : entries.length === 0
            ? 1
            : Math.max(
                ...entries.map((e) =>
                  resolveEntryLevel({
                    snapshotLevel: levelByEntry.get(e.entry_id) ?? null,
                    predictionCount: predCountByEntry.get(e.entry_id) ?? 0,
                    totalMatches,
                  }),
                ),
              ),
        has_submitted_predictions: league ? league.hasSubmitted : anySubmitted,
        picks_due: league ? league.picksDue : true,
        memberCount: memberCount ?? 0,
        members,
        totalEntries: entryFacts.get(pool.pool_id)?.entryCount ?? 0,
        hasScoringStarted: hasScoringByPool.get(pool.pool_id) ?? false,
        // ⚠ THE UNIT IS THE OPEN MATCHWEEK FOR A LEAGUE, not the season: "12 of
        // 380 picked" would be true and useless.
        totalMatches: league ? league.totalPicks : bracket ? BRACKET_PICKER_PICK_TOTAL : totalMatches,
        predictedMatches: league
          ? league.madePicks
          : !bestId
            ? 0
            : bracket
              ? (bracketCountByEntry.get(bestId) ?? 0)
              : (predCountByEntry.get(bestId) ?? 0),
        form,
        currentRoundLabel,
        prediction_deadline: league ? league.deadlineAt : pool.prediction_deadline,
        externalLeagueId: leagueIdByTournament.get(pool.tournament_id) ?? null,
        openMatchweekNumber: league?.openMatchweekNumber ?? null,
        inPlayMatchweekNumber: league?.inPlayMatchweekNumber ?? null,
        matchweekCount: league?.matchweekCount ?? null,
        showdown: league?.showdown ?? null,
        lms: league?.lms ?? null,
        table: league?.table ?? null,
        best_entry_id: bestId,
        best_entry_submitted: best?.has_submitted_predictions === true,
        open_round_unsubmitted: openRoundUnsubmitted,
        ...(options.accuracy
          ? {
              accuracy: bestId
                ? {
                    totalCompleted: bestSummary?.total_completed ?? 0,
                    exactCount: bestSummary?.exact_count ?? 0,
                    correctCount: bestSummary?.correct_count ?? 0,
                  }
                : null,
              streak: Math.max(0, ...entries.map((e) => summaryByEntry.get(e.entry_id)?.streak ?? 0)),
            }
          : {}),
      }
      return { ...pool, ...fields }
    }),
  )
}
