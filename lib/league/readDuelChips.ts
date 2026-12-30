// Reading a Showdown pool's chips, and the score of a duel with them counted (migration 238).
//
// ⚠ TWO DIFFERENT CLIENTS. `readDuelChips` takes the MEMBER'S OWN, so the database decides which duels it
// covers: a week still sealed is not in the answer. `readDuelScores` needs the ADMIN one, because the scores
// come from tables closed to members, so its caller must have proved membership first.

import type { SupabaseClient } from '@supabase/supabase-js'

import { shortClubName } from './clubName'
import { NO_CHIPS, type ChipKey, type DuelScore, type DuelSideScore, type PlayedChip, type PoolChips } from './duelChips'
import { openMatchweekId, type MatchweekRow } from './read'

type One<T> = T | T[] | null
const one = <T,>(v: One<T> | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null))

type RawClub = { name: string; abbreviation: string | null }
/** The match a chip calls out, as `CHIP_MATCH` reads it. */
export type ChipMatch = One<{ fixture_number: number; home: One<RawClub>; away: One<RawClub> }>
type RawChip = {
  chip_id: string
  duel_id: string
  matchweek_number: number
  half: 1 | 2
  entry_id: string
  chip: ChipKey
  returned_reason: PlayedChip['returned']
  effect: number | null
  effect_entry: string | null
  fixture: ChipMatch
}

export const CHIP_MATCH = `fixture:league_fixtures(fixture_number,
    home:league_clubs!league_fixtures_home_club_id_fkey(name, abbreviation),
    away:league_clubs!league_fixtures_away_club_id_fkey(name, abbreviation))`
const CHIP_COLUMNS = `chip_id, duel_id, matchweek_number, half, entry_id, chip, returned_reason, effect, effect_entry,
  ${CHIP_MATCH}`

/** 'EVE', or the short name for a club without a code. The code is blank-padded in the table. */
const code = (club: RawClub | null) => club?.abbreviation?.trim() || shortClubName(club?.name ?? 'TBD')

/** 'EVE v AST', or null for a chip that calls no match. */
export function chipMatchLabel(match: ChipMatch): string | null {
  const f = one(match)
  return f && `${code(one(f.home))} v ${code(one(f.away))}`
}

function toPlayed(r: RawChip): PlayedChip {
  return {
    chipId: r.chip_id, duelId: r.duel_id, matchweek: r.matchweek_number, half: r.half, entryId: r.entry_id, chip: r.chip,
    fixture: one(r.fixture)?.fixture_number ?? null,
    fixtureLabel: chipMatchLabel(r.fixture),
    returned: r.returned_reason, effect: r.effect, effectEntryId: r.effect_entry,
  }
}

/**
 * Everything the chip screens need to know about a pool.
 *
 * ⚠ A fault is an error and NO chips, never some of them: a chip missing from the list would look like one
 * still to use. A pool without chips costs the one read that says so.
 */
export async function readDuelChips(
  client: SupabaseClient,
  poolId: string,
): Promise<{ chips: PoolChips; error: string | null }> {
  const none = (error: string | null) => ({ chips: NO_CHIPS, error })

  const { data, error } = await client
    .from('pools')
    .select('league_season_id, league_chips_from, league_start_matchweek, season:league_seasons(matchweek_count)')
    .eq('pool_id', poolId)
    .maybeSingle()
  if (error) return none(`pool: ${error.message}`)
  const pool = data as unknown as {
    league_season_id: string | null
    league_chips_from: number | null
    league_start_matchweek: number | null
    season: One<{ matchweek_count: number }>
  } | null
  const season = one(pool?.season)
  if (!pool?.league_season_id || pool.league_chips_from === null || !season) return none(null)

  const [weeks, members, played] = await Promise.all([
    client
      .from('league_matchweeks')
      .select('matchweek_id, matchweek_number, fixture_count, completed_fixture_count, lock_at, first_kickoff_at, ranks_snapshot_at')
      .eq('season_id', pool.league_season_id),
    // People with an entry still playing, the count `league_play_duel_chip` makes.
    client
      .from('pool_members')
      .select('member_id, pool_entries!inner(entry_id)', { count: 'exact', head: true })
      .eq('pool_id', poolId)
      .is('pool_entries.retired_at', null),
    readPlayed(client, poolId),
  ])
  const fault = weeks.error ?? members.error ?? (played.error === null ? null : { message: played.error })
  if (fault) return none(fault.message || 'no reason given')
  // ⚠ A count that fails can come back with no error at all. Read as nought it would say "Needs four members".
  if (members.count === null) return none('members: no count')

  const rows = (weeks.data ?? []) as MatchweekRow[]
  const openId = openMatchweekId(rows, Date.now(), pool.league_start_matchweek)
  const open = rows.find((w) => w.matchweek_id === openId)
  return {
    chips: {
      startsAt: pool.league_chips_from,
      lastMatchweek: season.matchweek_count,
      memberCount: members.count,
      open: open?.lock_at ? { matchweek: open.matchweek_number, lockAt: open.lock_at } : null,
      played: played.rows,
    },
    error: null,
  }
}

/** ⚠ PAGED, like `readPoolDuels`: a database read stops at 1,000 rows without saying so. */
async function readPlayed(client: SupabaseClient, poolId: string): Promise<{ rows: PlayedChip[]; error: string | null }> {
  const PAGE = 1000
  const rows: PlayedChip[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from('league_duel_chips')
      .select(CHIP_COLUMNS)
      .eq('pool_id', poolId)
      .order('matchweek_number', { ascending: true })
      .order('chip_id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) return { rows: [], error: `chips: ${error.message}` }
    const page = (data ?? []) as unknown as RawChip[]
    rows.push(...page.map(toPlayed))
    if (page.length < PAGE) return { rows, error: null }
  }
}

type RawScore = { duel_id: string; entry_a: string; entry_b: string | null }
  & Record<`${'picks' | 'room' | 'call' | 'score' | 'effect'}_${'a' | 'b'}`, number | null>
  & Record<`effect_entry_${'a' | 'b'}`, string | null>

const toSide = (r: RawScore, s: 'a' | 'b'): DuelSideScore => ({
  picks: r[`picks_${s}`] ?? 0,
  room: r[`room_${s}`],
  call: r[`call_${s}`] ?? 0,
  score: r[`score_${s}`] ?? 0,
  effect: r[`effect_${s}`],
  effectEntryId: r[`effect_entry_${s}`],
})

/**
 * Every duel of one matchweek, chips counted, live or settled: `league_duel_scores`. ⚠ Admin client.
 *
 * `byEntry` is the same scores by entry. Nobody is in two duels in one matchweek.
 */
export async function readDuelScores(
  admin: SupabaseClient,
  poolId: string,
  matchweek: number,
): Promise<{ scores: Map<string, DuelScore>; byEntry: Map<string, number>; error: string | null }> {
  const scores = new Map<string, DuelScore>()
  const byEntry = new Map<string, number>()
  const { data, error } = await admin.rpc('league_duel_scores', { p_pool_id: poolId, p_matchweek: matchweek })
  if (error) return { scores, byEntry, error: error.message }
  for (const r of (data ?? []) as RawScore[]) {
    const a = toSide(r, 'a')
    const b = r.entry_b === null || r.score_b === null ? null : toSide(r, 'b')
    scores.set(r.duel_id, { a, b })
    byEntry.set(r.entry_a, a.score)
    if (b && r.entry_b) byEntry.set(r.entry_b, b.score)
  }
  return { scores, byEntry, error: null }
}
