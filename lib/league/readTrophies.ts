import type { SupabaseClient } from '@supabase/supabase-js'

import { formatNumber } from '@/lib/format'
import { shortClubName } from '@/lib/league/clubName'
import type { LeagueForm } from '@/lib/league/formTab'
import {
  formTrophies,
  roomTrophies,
  topDogOf,
  TROPHIES,
  type FormTrophies,
  type RoomTrophy,
  type TrophyRow,
} from '@/lib/league/trophies'
import { fetchAllRows } from '@/lib/supabase/paginate'

// =============================================================
// League trophies, read (migration 225)
// =============================================================
// The tables are deny-all, so all of this runs on the admin client, and NOTHING HERE ASKS WHO IS CALLING.
// Pass only the caller's own entry, or their own user id.
//
// ⚠ ALL OF THEM THROW on a database error, so a fault is never drawn as "nothing won yet".
// =============================================================

type One<T> = T | T[] | null
const one = <T,>(v: One<T> | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null))

type RawMatch = {
  home_goals: number | null
  away_goals: number | null
  home: One<{ name: string }>
  away: One<{ name: string }>
}

const TROPHY_COLUMNS = `trophy, occasion, matchweek_number,
  fixture:league_fixtures(home_goals, away_goals,
    home:league_clubs!league_fixtures_home_club_id_fkey(name),
    away:league_clubs!league_fixtures_away_club_id_fkey(name))`

type RawTrophy = { trophy: string; occasion: string; matchweek_number: number; fixture: One<RawMatch> }

/** "Arsenal 2–1 Chelsea", with the short names every other club label uses. */
function matchLine(m: RawMatch | null): string | null {
  const home = one(m?.home)?.name
  const away = one(m?.away)?.name
  if (!m || !home || !away) return null
  const score = m.home_goals === null || m.away_goals === null ? 'v' : `${m.home_goals}–${m.away_goals}`
  return `${shortClubName(home)} ${score} ${shortClubName(away)}`
}

const toRow = (r: RawTrophy): TrophyRow => ({
  trophy: r.trophy,
  occasion: r.occasion,
  matchweek: r.matchweek_number,
  match: matchLine(one(r.fixture)),
})

/** How many matches the pool has. 225 scales every season target by this, so ask it rather than count again. */
async function matchesOf(admin: SupabaseClient, poolId: string): Promise<number> {
  const { data, error } = await admin.rpc('league_trophy_target', { p_pool_id: poolId, p_full_season: 380 })
  if (error) throw new Error(`league_trophy_target: ${error.message}`)
  return Number(data ?? 0)
}

/** Enough rows to tell any size a trophy asks about: 12 members, or more than 18 entries. */
const ENOUGH_ENTRIES = 200

/**
 * The Form tab's Trophies card for one entry: who is Top Dog, what it has won and what it still can.
 * `form` is the same read the tab makes, passed on so neither waits for the other. Null when it is.
 */
export async function readFormTrophies(
  admin: SupabaseClient,
  poolId: string,
  entryId: string,
  form: Promise<LeagueForm | null>,
): Promise<FormTrophies | null> {
  const [pool, field, firsts, won, matches, season] = await Promise.all([
    admin.from('pools').select('season:league_seasons(club_count, external_league_id)').eq('pool_id', poolId).maybeSingle(),
    // Everybody who can win, by 225's own test: whoever has left cannot.
    admin
      .from('pool_entries')
      .select('member_id')
      .eq('pool_id', poolId)
      .not('member_id', 'is', null)
      .is('retired_at', null)
      .limit(ENOUGH_ENTRIES),
    admin
      .from('league_entry_rank_history')
      .select('entry_id, matchweek_number, entry:pool_entries(entry_name, member_id, retired_at, user:users!pool_entries_user_id_fkey(username))')
      .eq('pool_id', poolId)
      .eq('rank', 1)
      .order('matchweek_number', { ascending: false }),
    admin.from('league_trophies').select(TROPHY_COLUMNS).eq('entry_id', entryId).eq('pool_id', poolId),
    matchesOf(admin, poolId),
    form,
  ])
  for (const [what, r] of Object.entries({ pool, field, firsts, won })) {
    if (r.error) throw new Error(`${what}: ${r.error.message}`)
  }
  if (!season) return null

  const league = one((pool.data as { season: One<{ club_count: number; external_league_id: number | null }> } | null)?.season)
  const people = (field.data ?? []) as { member_id: string }[]
  const facts = {
    mode: season.mode,
    depth: season.depth,
    members: new Set(people.map((e) => e.member_id)).size,
    entries: people.length,
    clubs: league?.club_count ?? 0,
    matches,
    league: league?.external_league_id ?? null,
  }

  type Holder = { entry_name: string | null; member_id: string | null; retired_at: string | null; user: One<{ username: string | null }> }
  const holders = ((firsts.data ?? []) as { entry_id: string; matchweek_number: number; entry: One<Holder> }[]).map((f) => {
    const e = one(f.entry)
    return {
      entryId: f.entry_id,
      matchweek: f.matchweek_number,
      // The name the rest of the tab uses (224): the entry's own, then the person's username.
      name: e?.entry_name || one(e?.user)?.username || 'Entry',
      left: !e || e.member_id === null || e.retired_at !== null,
    }
  })

  const beat = (matchweek: number): string | null => {
    const d = season.weeks.find((w) => w.matchweek === matchweek)?.duel
    return d?.result === 'won' && d.opponent ? `Beat ${d.opponent} ${formatNumber(d.yours)}–${formatNumber(d.theirs ?? 0)}` : null
  }

  return {
    topDog: topDogOf(facts, holders, entryId),
    trophies: formTrophies(facts, ((won.data ?? []) as unknown as RawTrophy[]).map(toRow), beat),
  }
}

/** The Trophy Room's shelf: every league trophy this member has won, in pools that are not archived. */
export async function readRoomTrophies(admin: SupabaseClient, userId: string): Promise<RoomTrophy[]> {
  type Raw = RawTrophy & {
    pool_id: string
    pool: One<{ pool_name: string; season: One<{ external_league_id: number | null }> }>
    entry: One<{ entry_name: string | null; member_id: string | null; retired_at: string | null }>
  }
  const rows = await fetchAllRows<Raw>(
    (from, to) =>
      admin
        .from('league_trophies')
        .select(
          `pool_id, ${TROPHY_COLUMNS},
           pool:pools!inner(pool_name, archived_at, season:league_seasons(external_league_id)),
           entry:pool_entries!inner(entry_name, member_id, retired_at, user_id)`,
        )
        .eq('entry.user_id', userId)
        .is('pool.archived_at', null)
        .order('entry_id')
        .order('trophy')
        .order('occasion')
        .range(from, to) as unknown as PromiseLike<{ data: Raw[] | null; error: { message: string } | null }>,
    'league trophies',
  )

  // Only a season target's sentence needs the pool's matches.
  const targeted = [...new Set(rows.filter((r) => TROPHIES[r.trophy]?.target).map((r) => r.pool_id))]
  const matches = new Map(await Promise.all(targeted.map(async (id) => [id, await matchesOf(admin, id)] as const)))

  return roomTrophies(
    rows.map((r) => {
      const pool = one(r.pool)
      const entry = one(r.entry)
      return {
        ...toRow(r),
        poolId: r.pool_id,
        poolName: pool?.pool_name ?? 'A pool',
        league: one(pool?.season)?.external_league_id ?? null,
        matches: matches.get(r.pool_id) ?? null,
        entryName: entry?.entry_name ?? null,
        canOpen: !!entry && entry.member_id !== null && entry.retired_at === null,
      }
    }),
  )
}

/** How many of them there are, for the Profile hub. The same rows `readRoomTrophies` returns. */
export async function countRoomTrophies(admin: SupabaseClient, userId: string): Promise<number> {
  const { count, error } = await admin
    .from('league_trophies')
    .select('trophy, pool:pools!inner(archived_at), entry:pool_entries!inner(user_id)', { count: 'exact', head: true })
    .eq('entry.user_id', userId)
    .is('pool.archived_at', null)
  if (error) throw new Error(`league trophy count: ${error.message}`)
  return count ?? 0
}
