// =============================================================
// Last Man Standing — every finished round, for the season wall
// =============================================================
// Ryan, 2026-12-23 (option B): "see all match weeks and all rounds". The Predictions tab's wall shows the
// whole season — a column per matchweek, grouped by round — and opens on the current round.
//
// ⚠ TWO READS, NOT ONE, FOR THE DOWNLOAD (plan drafts/2026-12-23_lms_season_wall_plan.md):
// · `readLmsPastRounds` — the finished rounds' numbers, spans and winner counts. A few hundred bytes,
//   sent with the round every time, so the wall draws its headings and the right number of empty
//   columns straight away and nothing jumps when the picks arrive.
// · `readLmsHistory` — those rounds' picks and survivors, SLIM (arrays of small numbers, the club list
//   once), fetched only when the member scrolls back past the current round. A finished round never
//   changes, so clients keep it.
//
// ⚠ READ WITH THE MEMBER'S OWN CLIENT, as `readLmsState` is: migration 086's policies decide which picks
// come back. Every week of a finished round has locked, so nothing is hidden there — but the rule stays
// the database's, not a second copy here.
//
// ⚠ PAGED. PostgREST returns at most 1,000 rows a request and says nothing when it stops: a 50-member
// pool's season is ~1,250 picks. `readAll` keeps asking until a page comes back short.
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

/** A finished round, as the wall's headings need it. */
export type LmsPastRound = {
  round_number: number
  first_matchweek: number
  last_matchweek: number
  /** How many took it — all of them when everyone went out in the same week. */
  winners: number
}

type RoundRow = { round_id: string; round_number: number; first_matchweek: number; last_matchweek: number | null }
type SurvivorRow = { round_id: string; entry_id: string; eliminated_matchweek: number | null; is_winner: boolean }
type PickRow = { round_id: string; entry_id: string; matchweek_number: number; club_id: string; result: 'survived' | 'eliminated' | null }
type ClubRow = { club_id: string; club_name: string; abbreviation?: string | null; crest_url: string | null }

const PAGE = 1000

/** Every row of a query, a page at a time — PostgREST stops at 1,000 without saying so. */
async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) return { rows, error: error.message }
    const got = (data ?? []) as T[]
    rows.push(...got)
    if (got.length < PAGE) return { rows, error: null as string | null }
  }
}

async function readClosedRounds(supabase: SupabaseClient, poolId: string) {
  const { data, error } = await supabase
    .from('league_lms_rounds')
    .select('round_id, round_number, first_matchweek, last_matchweek')
    .eq('pool_id', poolId)
    .not('last_matchweek', 'is', null)
    .order('round_number', { ascending: true })
  return { rounds: (data ?? []) as RoundRow[], error: error ? `league_lms_rounds: ${error.message}` : null }
}

/** The finished rounds, oldest first, with how many won each. */
export async function readLmsPastRounds(
  supabase: SupabaseClient,
  poolId: string,
): Promise<{ rounds: LmsPastRound[]; error: string | null }> {
  const { rounds, error } = await readClosedRounds(supabase, poolId)
  if (error || rounds.length === 0) return { rounds: [], error }
  const ids = rounds.map((r) => r.round_id)
  const winners = await readAll<{ round_id: string }>((from, to) =>
    supabase.from('league_lms_survivors').select('round_id').in('round_id', ids).eq('is_winner', true).range(from, to),
  )
  if (winners.error) return { rounds: [], error: `league_lms_survivors: ${winners.error}` }
  const count = new Map<string, number>()
  for (const w of winners.rows) count.set(w.round_id, (count.get(w.round_id) ?? 0) + 1)
  return {
    rounds: rounds.map((r) => ({
      round_number: r.round_number,
      first_matchweek: r.first_matchweek,
      last_matchweek: r.last_matchweek as number,
      winners: count.get(r.round_id) ?? 0,
    })),
    error: null,
  }
}

// ── the slim history ───────────────────────────────────────────────────────────────────────────

/** A survivor row: [entry, the matchweek they went out (null: never), took the round (1) or not (0)]. */
export type SlimSurvivor = [number, number | null, 0 | 1]
/** A pick: [entry, matchweek, club, survived (1) / went out (0) / not settled (null)]. */
export type SlimPick = [number, number, number, 0 | 1 | null]
/** A round: [number, first matchweek, last matchweek, survivors, picks]. */
export type SlimRound = [number, number, number, SlimSurvivor[], SlimPick[]]

export type LmsHistorySlim = {
  v: 1
  /** Today's entries; the first field of every survivor and pick indexes this. */
  entries: string[]
  /** [name, three-letter code, crest URL] — a pick's club field indexes this. Only clubs a pick used. */
  clubs: Array<[string, string | null, string | null]>
  /** Finished rounds, oldest first. */
  rounds: SlimRound[]
}

/**
 * The slim shape, from the rows. Pure, so it is tested without a database.
 *
 * ⚠ ROWS ARE TODAY'S ENTRIES ONLY: someone who left the pool is not an opponent (migration 134), so their
 * old rows are dropped. ⚠ A pick outside its round's span is dropped too — the wall has no column for it.
 */
export function buildLmsHistory(input: {
  entryIds: string[]
  clubs: ClubRow[]
  rounds: RoundRow[]
  survivors: SurvivorRow[]
  picks: PickRow[]
}): LmsHistorySlim {
  const entryIndex = new Map(input.entryIds.map((id, i) => [id, i]))
  const clubById = new Map(input.clubs.map((c) => [c.club_id, c]))
  const clubIndex = new Map<string, number>()
  const clubs: LmsHistorySlim['clubs'] = []
  const clubAt = (id: string) => {
    let i = clubIndex.get(id)
    if (i === undefined) {
      const c = clubById.get(id)
      i = clubs.length
      clubs.push([c?.club_name ?? 'Unknown club', c?.abbreviation ?? null, c?.crest_url ?? null])
      clubIndex.set(id, i)
    }
    return i
  }

  const closed = input.rounds
    .filter((r): r is RoundRow & { last_matchweek: number } => r.last_matchweek !== null)
    .sort((a, b) => a.round_number - b.round_number)

  const rounds: SlimRound[] = closed.map((r) => {
    const survivors: SlimSurvivor[] = []
    for (const s of input.survivors) {
      if (s.round_id !== r.round_id) continue
      const e = entryIndex.get(s.entry_id)
      if (e === undefined) continue
      survivors.push([e, s.eliminated_matchweek, s.is_winner ? 1 : 0])
    }
    const picks: SlimPick[] = []
    for (const p of input.picks) {
      if (p.round_id !== r.round_id) continue
      if (p.matchweek_number < r.first_matchweek || p.matchweek_number > r.last_matchweek) continue
      const e = entryIndex.get(p.entry_id)
      if (e === undefined) continue
      picks.push([e, p.matchweek_number, clubAt(p.club_id), p.result === 'survived' ? 1 : p.result === 'eliminated' ? 0 : null])
    }
    survivors.sort((a, b) => a[0] - b[0])
    picks.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    return [r.round_number, r.first_matchweek, r.last_matchweek, survivors, picks]
  })

  return { v: 1, entries: input.entryIds, clubs, rounds }
}

/** Every finished round's picks and survivors, slim, for today's entries. */
export async function readLmsHistory(
  supabase: SupabaseClient,
  poolId: string,
  entryIds: string[],
  clubs: ClubRow[],
): Promise<{ history: LmsHistorySlim | null; error: string | null }> {
  const { rounds, error } = await readClosedRounds(supabase, poolId)
  if (error) return { history: null, error }
  if (rounds.length === 0) return { history: buildLmsHistory({ entryIds, clubs, rounds, survivors: [], picks: [] }), error: null }
  const ids = rounds.map((r) => r.round_id)
  const [survivors, picks] = await Promise.all([
    readAll<SurvivorRow>((from, to) =>
      supabase
        .from('league_lms_survivors')
        .select('round_id, entry_id, eliminated_matchweek, is_winner')
        .in('round_id', ids)
        .order('round_id')
        .order('entry_id')
        .range(from, to),
    ),
    readAll<PickRow>((from, to) =>
      supabase
        .from('league_lms_picks')
        .select('round_id, entry_id, matchweek_number, club_id, result')
        .in('round_id', ids)
        .order('round_id')
        .order('entry_id')
        .order('matchweek_number')
        .range(from, to),
    ),
  ])
  if (survivors.error) return { history: null, error: `league_lms_survivors: ${survivors.error}` }
  if (picks.error) return { history: null, error: `league_lms_picks: ${picks.error}` }
  return { history: buildLmsHistory({ entryIds, clubs, rounds, survivors: survivors.rows, picks: picks.rows }), error: null }
}

// ── reading it back ────────────────────────────────────────────────────────────────────────────

export type LmsHistoryPick = { name: string; abbreviation: string | null; crest: string | null; result: 'survived' | 'eliminated' | null }
export type LmsHistoryRound = {
  roundNumber: number
  firstMatchweek: number
  lastMatchweek: number
  /** By entry: the matchweek they went out (null: never) and whether they took the round. */
  survivors: Map<string, { out: number | null; won: boolean }>
  /** By `${entryId}:${matchweek}`. */
  picks: Map<string, LmsHistoryPick>
}

/** The slim shape, back into something a wall can look things up in. */
export function decodeLmsHistory(slim: LmsHistorySlim): LmsHistoryRound[] {
  return slim.rounds.map(([n, first, last, survivors, picks]) => ({
    roundNumber: n,
    firstMatchweek: first,
    lastMatchweek: last,
    survivors: new Map(survivors.map(([e, out, won]) => [slim.entries[e], { out, won: won === 1 }])),
    picks: new Map(
      picks.map(([e, mw, c, r]) => {
        const [name, abbreviation, crest] = slim.clubs[c] ?? ['Unknown club', null, null]
        return [`${slim.entries[e]}:${mw}`, { name, abbreviation, crest, result: r === 1 ? 'survived' : r === 0 ? 'eliminated' : null }]
      }),
    ),
  }))
}
