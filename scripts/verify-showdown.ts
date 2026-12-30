// =============================================================
// verify-showdown — the fixture list is real, and the duels are fair
// =============================================================
// L-J. Showdown is a LAYER over the weekly accuracy number, and its pairing is a
// PUBLISHED ROUND-ROBIN rather than the concept note's random draw — because
// gate 5 says every element of uncertainty must be inherited from the sport, and
// who you happen to draw is our dice, not the football's.
//
// That substitution is only honest if the round-robin is actually a round-robin.
// A circle method that looks right and quietly repeats a pair while starving
// another is WORSE than the random draw it replaced: it claims fairness it does
// not deliver. So the first thing asserted here is the mathematical property
// itself, over a full cycle:
//
//   · every pair meets exactly once per cycle
//   · nobody is scheduled twice in one matchweek
//   · over multiple cycles no opponent count differs by more than one
//   · in an odd pool everybody gets the same number of byes
//
// Then the scoring: 500 / 250 / 0 added to accuracy (121), who won stored beside
// it (237), what the three chips do to it (238), and — the one that
// would silently break another mode — that a Pick'em pool's cascade is
// UNCHANGED by it.
//
// And 164/165, the draw itself: a pool's first duel week is drawn 24 hours
// before that week's first KICKOFF, everyone who joins before a draw is in it,
// a drawn week never changes (the stamp), and a roster change starts a new pass
// with the pairs who have met played last.
//
//   npx tsx scripts/verify-showdown.ts
//
// ⚠ START IT JUST AFTER AN EVEN MINUTE, NEVER NEAR THE TOP OF AN HOUR. It settles matchweeks in pools that belong
// to a real person, and `league-outbox` (every two minutes) and `league-notices` (hourly) send what they find.
// It takes about twenty seconds and leaves nothing behind.
//
// Exits 1 on any failure. Scratch season, torn down in a `finally`.
// =============================================================

import { readFileSync } from 'fs'
import { resolve } from 'path'

;(() => {
  const envContent = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8')
  for (const line of envContent.split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const i = t.indexOf('=')
    if (i === -1) continue
    const k = t.slice(0, i).trim()
    let v = t.slice(i + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (!process.env[k]) process.env[k] = v
  }
})()

import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '../lib/supabase/server'
import { DUEL_WIN, DUEL_TIE, DUEL_LOSS, DUEL_STAKES_WIN } from '../lib/league/duelPoints'

const admin = createAdminClient()

// A scratch member, used ONLY by the seal check. Everything else in this file
// runs as service_role, which is exactly why the seal needs its own identity —
// see `theSeal()`.
const SEAL_EMAIL = 'scratch-116-seal@example.invalid'
const SEAL_PASSWORD = 'scratch-116-seal-pw-not-a-real-account'

const S = 'dd100000-0000-4000-8000-'
const SEASON = `${S}000000000001`
const POOL_EVEN = `${S}000000000002` // 6 entries
const POOL_ODD  = `${S}000000000003` // 5 entries -> byes
const POOL_PICK = `${S}000000000004` // control: pickem, cascade must not move
const POOL_LATE = `${S}000000000005` // created after matchweeks 1-4 have locked
const POOL_GROW = `${S}000000000006` // 164: two members, then three, then four
// ⚠ The scratch season needs its OWN tournament. Migration 111 raises unless a
// pool's tournament and league season resolve to the same (external_provider,
// external_league_id, external_season) triple — and this script used to borrow
// whichever league pool `.limit(1)` returned, which is a real competition with
// a real triple. That worked until 111 landed and then failed in setup with
// "this pool names two different competitions".
const TOURNAMENT = `${S}000000000009`
const MEM = (n: number) => `${S}00000000001${n}`
const MW = (n: number) => `${S}0000000000${(20 + n).toString().padStart(2, '0')}`
const CLUB = (n: number) => `${S}00000000004${n}`
const FIX = (n: number) => `${S}0000000000${(50 + n).toString().padStart(2, '0')}`
const E = (n: number) => `${S}0000000000${(70 + n).toString().padStart(2, '0')}`
const G = (n: number) => `${S}0000000001${n.toString().padStart(2, '0')}` // POOL_GROW's entries

const WEEKS = 12
const HOUR = 3600e3
const at = (msFromNow: number) => new Date(Date.now() + msFromNow).toISOString()
/**
 * Matchweek n kicks off (n + 1) days from setup, so even matchweek 1's draw —
 * 24 hours before its first kickoff (164) — is still ahead when the pools are
 * created. The lock is an hour before the kickoff, as production's is (101).
 */
const kickoffOf = (n: number) => (n + 1) * 24 * HOUR
/** Move a matchweek's clock: its first kickoff, with the lock an hour before. */
async function setKickoff(n: number, msFromNow: number) {
  await must(`kickoff mw${n}`, admin.from('league_matchweeks')
    .update({ first_kickoff_at: at(msFromNow), lock_at: at(msFromNow - HOUR) })
    .eq('matchweek_id', MW(n)).select('matchweek_id'))
}
/** A matchweek that has been played: kicked off and locked in the past. */
const play = (n: number) => setKickoff(n, -2 * HOUR)
let failures = 0
const ok = (m: string, x = '') => console.log(`    ✓ ${m}${x ? `  — ${x}` : ''}`)
const bad = (m: string, x = '') => { failures++; console.log(`    ✗ ${m}${x ? `  — ${x}` : ''}`) }
const note = (m: string) => console.log(`    · ${m}`)
const head = (m: string) => console.log(`\n  ${m}\n  ${'-'.repeat(68)}`)
const eq = (m: string, a: unknown, e: unknown) =>
  a === e ? ok(m, String(a)) : bad(m, `expected ${String(e)}, got ${String(a)}`)

async function must<T>(label: string, p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(`${label}: ${error.message}`)
  return data
}

type Duel = {
  duel_id: string; matchweek_number: number
  entry_a: string; entry_b: string | null
  points_a: number | null; points_b: number | null
  accuracy_a: number | null; accuracy_b: number | null
  result: string | null
  settled_at: string | null
}
/** A pairing's identity regardless of side; a bye is `entry|BYE`. UUIDs contain '-', so not that. */
const pairKey = (d: { entry_a: string; entry_b: string | null }) =>
  d.entry_b ? [d.entry_a, d.entry_b].sort().join('|') : `${d.entry_a}|BYE`
const revealsAt = async (poolId: string, n: number) => await must(`reveals_at mw${n}`,
  admin.rpc('league_duel_reveals_at', { p_pool_id: poolId, p_matchweek_number: n })) as unknown as string | null
const isRevealed = async (poolId: string, n: number) => await must(`revealed mw${n}`,
  admin.rpc('league_duel_is_revealed', { p_pool_id: poolId, p_matchweek_number: n })) as unknown as boolean
const sameInstant = (a: string | null, b: string | null) =>
  a !== null && b !== null && new Date(a).getTime() === new Date(b).getTime()

const duelsOf = (poolId: string) =>
  must('duels', admin.from('league_duels')
    .select('duel_id, matchweek_number, entry_a, entry_b, points_a, points_b, accuracy_a, accuracy_b, result, settled_at')
    .eq('pool_id', poolId).order('matchweek_number')) as Promise<Duel[]>

/** What an entry's picks were worth in a matchweek, which has one match here. */
const give = (entry: string, mw: number, pts: number) =>
  must(`score ${entry}`, admin.from('league_match_scores').insert({
    entry_id: entry, fixture_id: FIX(mw), pool_id: POOL_EVEN,
    matchweek_number: mw, fixture_number: mw, kicked_off_at: new Date().toISOString(),
    actual_home_score: 1, actual_away_score: 0, predicted_outcome: 'home',
    score_type: 'winner', base_points: pts, total_points: pts,
  }).select('entry_id'))

async function generate(poolId: string) {
  const { data, error } = await admin.rpc('league_generate_duel_schedule', { p_pool_id: poolId })
  if (error) throw new Error(`generate: ${error.message}`)
  return data as { written?: number; rounds_per_cycle?: number; from_matchweek?: number; skipped?: string }
}

async function setup() {
  head('Setup — one season, three pools: six entries, five entries, and a control')

  const users = await must('admin user',
    admin.from('users').select('user_id').eq('username', 'IZZETmagic').limit(1))
  const adminUser = ((users ?? [])[0] as { user_id: string }).user_id
  const future = (h: number) => new Date(Date.now() + h * 3600e3).toISOString()

  // Matches the scratch season's triple exactly, and format='league' — both
  // halves of migration 111's rule. Borrowing a real tournament raises.
  await must('scratch tournament', admin.from('tournaments').insert({
    tournament_id: TOURNAMENT, name: '__scratch 116 (auto-deleted)',
    tournament_type: 'league', year: 2026, num_teams: 4, num_groups: 1,
    teams_per_group: 4, start_date: '2026-08-01', end_date: '2027-05-30',
    prediction_deadline: future(24), status: 'upcoming',
    external_provider: 'scratch', external_league_id: -100, external_season: -2026,
    format: 'league',
  }).select('tournament_id'))
  const tournamentId = TOURNAMENT

  await must('season', admin.from('league_seasons').insert({
    season_id: SEASON, competition_slug: 'scratch-100', competition_name: 'Scratch 100',
    season_label: '2026/2027', season_start_year: 2026, country_code: 'GB',
    club_count: 4, matchweek_count: WEEKS, external_provider: 'scratch',
    external_league_id: -100, external_season: -2026, regular_season_phase: 'regular',
  }).select('season_id'))

  await must('clubs', admin.from('league_clubs').insert(
    [1, 2, 3, 4].map((n) => ({
      club_id: CLUB(n), season_id: SEASON, name: `Scratch FC ${n}`,
      short_name: `SFC${n}`, abbreviation: `S${n}`, external_club_id: -1000 - n,
    })),
  ).select('club_id'))

  for (let n = 1; n <= WEEKS; n++) {
    await must(`mw${n}`, admin.from('league_matchweeks').insert({
      matchweek_id: MW(n), season_id: SEASON, matchweek_number: n, label: `MW${n}`,
      provider_round: `r${n}`, fixture_count: 1, completed_fixture_count: 0,
      first_kickoff_at: at(kickoffOf(n)), lock_at: at(kickoffOf(n) - HOUR),
    }).select('matchweek_id'))
    await must(`fx${n}`, admin.from('league_fixtures').insert({
      fixture_id: FIX(n), season_id: SEASON, matchweek_id: MW(n), fixture_number: n,
      home_club_id: CLUB(1), away_club_id: CLUB(2), kickoff_at: at(kickoffOf(n)),
      status: 'scheduled', is_completed: false, external_fixture_id: `scratch-100-${n}`,
    }).select('fixture_id'))
  }

  const pools: Array<[string, string, number, number[]]> = [
    [POOL_EVEN, 'showdown', 1, [1, 2, 3, 4, 5, 6]],
    [POOL_ODD, 'showdown', 2, [7, 8, 9, 10, 11]],
    [POOL_PICK, 'pickem', 3, [12, 13]],
  ]
  for (const [pid, mode, memN, entries] of pools) {
    await must(`pool ${mode}`, admin.from('pools').insert({
      pool_id: pid, tournament_id: tournamentId, admin_user_id: adminUser,
      pool_name: `__scratch 100 ${mode} ${memN} (auto-deleted)`,
      prediction_deadline: future(24 * WEEKS), status: 'open',
      prediction_mode: 'league_pickem', league_season_id: SEASON,
      league_mode: mode, league_depth: 'results', max_entries_per_user: 20,
      // ⚠ 075's tier cap allows ONE entry per member on any pool with a
      // `tier_enforced_from`, and the column defaults to now(). These scratch
      // pools hang every entry off one member, so they are grandfathered —
      // exactly as every pool from before 075 is.
      tier_enforced_from: null,
      // The create route stores a start for every Showdown pool (164/165).
      league_start_matchweek: mode === 'showdown' ? 1 : null,
    }).select('pool_id'))
    await must(`membership ${memN}`, admin.from('pool_members').insert({
      member_id: MEM(memN), pool_id: pid, user_id: adminUser, role: 'admin',
    }).select('member_id'))
    for (const n of entries) {
      await must(`entry ${n}`, admin.from('pool_entries').insert({
        entry_id: E(n), member_id: MEM(memN), entry_name: `E${n}`, entry_number: n,
      }).select('entry_id'))
    }
  }
  ok('scratch season built', `${WEEKS} matchweeks, 6 + 5 + 2 entries`)
}

// ---------------------------------------------------------------- the maths

async function roundRobin() {
  head('1. The fixture list is a genuine round-robin')

  const gen = await generate(POOL_EVEN)
  eq('a cycle is n-1 rounds for six entries', gen.rounds_per_cycle, 5)
  eq('three duels every matchweek, twelve matchweeks', gen.written, 36)

  const duels = await duelsOf(POOL_EVEN)

  // Nobody plays twice in a week — the partial unique indexes should make this
  // impossible, so a failure here means the generator is emitting a pair the
  // database then silently dropped via ON CONFLICT DO NOTHING.
  let doubleBooked = 0
  for (let mw = 1; mw <= WEEKS; mw++) {
    const inWeek = duels.filter((d) => d.matchweek_number === mw)
    const seen = new Set<string>()
    for (const d of inWeek) {
      for (const e of [d.entry_a, d.entry_b].filter(Boolean) as string[]) {
        if (seen.has(e)) doubleBooked++
        seen.add(e)
      }
    }
    if (inWeek.length !== 3) bad(`matchweek ${mw} has three duels`, String(inWeek.length))
  }
  eq('nobody is scheduled twice in a matchweek', doubleBooked, 0)

  // THE property: one full cycle covers all 15 pairs exactly once.
  const key = (a: string, b: string) => [a, b].sort().join('|')
  const cycle = duels.filter((d) => d.matchweek_number <= 5)
  const pairCounts = new Map<string, number>()
  for (const d of cycle) if (d.entry_b) pairCounts.set(key(d.entry_a, d.entry_b), (pairCounts.get(key(d.entry_a, d.entry_b)) ?? 0) + 1)
  eq('one cycle covers all fifteen pairs', pairCounts.size, 15)
  eq('…each exactly once', [...pairCounts.values()].every((v) => v === 1), true)
  note('6 entries → 15 distinct pairs → 5 matchweeks × 3 duels. Nothing left over')

  // Across 12 matchweeks (2.4 cycles) opponent counts must stay within one.
  const opponents = new Map<string, Map<string, number>>()
  for (const d of duels) {
    if (!d.entry_b) continue
    for (const [x, y] of [[d.entry_a, d.entry_b], [d.entry_b, d.entry_a]] as const) {
      if (!opponents.has(x)) opponents.set(x, new Map())
      opponents.get(x)!.set(y, (opponents.get(x)!.get(y) ?? 0) + 1)
    }
  }
  let spread = 0
  for (const m of opponents.values()) {
    const counts = [...m.values()]
    spread = Math.max(spread, Math.max(...counts) - Math.min(...counts))
  }
  eq('across 12 matchweeks no opponent count differs by more than one', spread <= 1, true)
  note('this is the gate-5 substitution doing its job — a random draw cannot promise it')
}

async function byes() {
  head('2. An odd pool: byes, and they rotate')

  const gen = await generate(POOL_ODD)
  eq('five entries still gives a five-round cycle', gen.rounds_per_cycle, 5)

  const duels = await duelsOf(POOL_ODD)
  const cycle = duels.filter((d) => d.matchweek_number <= 5)
  const byeCount = new Map<string, number>()
  for (const d of cycle) if (!d.entry_b) byeCount.set(d.entry_a, (byeCount.get(d.entry_a) ?? 0) + 1)

  eq('five byes in a five-matchweek cycle', [...byeCount.values()].reduce((a, b) => a + b, 0), 5)
  eq('…one each, so nobody sits out twice while another never does', byeCount.size, 5)
  eq('…and every entry appears exactly once per matchweek', cycle.length, 15)
  note('padding entry rides the rotation, so the bye lands on a different person each week')
}

// ---------------------------------------------------------------- the duel

async function scoring() {
  head(`3. ${DUEL_WIN} for a win, ${DUEL_TIE} for a draw, ${DUEL_LOSS} for a loss — added to accuracy (121)`)

  const mw1 = (await duelsOf(POOL_EVEN)).filter((d) => d.matchweek_number === 1)
  eq('three duels to settle', mw1.length, 3)

  // Scores chosen AFTER reading the pairings, so the test never assumes who was
  // drawn against whom. Duel 1 narrow win, duel 2 landslide, duel 3 a draw.
  const plan: Array<[string, number]> = [
    [mw1[0].entry_a, 10], [mw1[0].entry_b!, 9],
    [mw1[1].entry_a, 200], [mw1[1].entry_b!, 100],
    [mw1[2].entry_a, 5], [mw1[2].entry_b!, 5],
  ]
  for (const [entry, pts] of plan) await give(entry, 1, pts)

  const res = await must('settle', admin.rpc('league_score_duels', {
    p_pool_id: POOL_EVEN, p_matchweek_number: 1,
  }))
  eq('all three settled', (res as { settled?: number }).settled, 3)

  const after = (await duelsOf(POOL_EVEN)).filter((d) => d.matchweek_number === 1)
  const byId = new Map(after.map((d) => [d.duel_id, d]))
  const d1 = byId.get(mw1[0].duel_id)!, d2 = byId.get(mw1[1].duel_id)!, d3 = byId.get(mw1[2].duel_id)!

  eq('a one-point win pays the full win', d1.points_a, DUEL_WIN)
  eq('…and the loser gets nothing', d1.points_b, DUEL_LOSS)
  eq('a hundred-point win pays exactly the same', d2.points_a, DUEL_WIN)
  note('the margin does not carry — that is what makes it a league table and not a totals race')
  eq('equal accuracy is a draw', d3.points_a, DUEL_TIE)
  eq('…for both', d3.points_b, DUEL_TIE)
  eq('the accuracy that decided it is recorded', d1.accuracy_a, 10)
  eq('the narrow win is stored as a win for the first name (237)', d1.result, 'a')
  eq('…and the draw as a draw', d3.result, 'draw')
  const unplayed = (await duelsOf(POOL_EVEN)).filter((d) => d.matchweek_number === 2)
  eq('a duel still to come has no result', unplayed.every((d) => d.result === null), true)

  // Matchweek 1 is now a played week — kicked off and locked, as it would be in
  // production before anything could settle it. Every later section reads it
  // that way, and a settled week that is still "open" is a state the product
  // cannot reach.
  await play(1)

  head('4. Duel points are added to the table — one total, not a cascade (121)')

  const totals = await must('totals', admin.from('league_entry_totals')
    .select('entry_id, duel_points, total_points, final_rank').eq('pool_id', POOL_EVEN))
  const t = new Map(((totals ?? []) as Array<{ entry_id: string; duel_points: number; final_rank: number | null }>)
    .map((r) => [r.entry_id, r]))

  eq('a row for every entry, including any who never picked', (totals ?? []).length, 6)
  eq('narrow winner holds a win', t.get(d1.entry_a)?.duel_points, DUEL_WIN)
  eq('landslide loser holds nothing', t.get(d2.entry_b!)?.duel_points, DUEL_LOSS)
  eq('both drawers hold a draw', t.get(d3.entry_a)?.duel_points, DUEL_TIE)

  // The point of the mode: a won duel on ten pick points beats a lost one on a
  // hundred, because the duel is worth half a perfect week.
  const winnerRank = t.get(d1.entry_a)?.final_rank ?? 999
  const loserRank = t.get(d2.entry_b!)?.final_rank ?? 999
  eq('winning a small duel outranks losing a big one', winnerRank < loserRank, true)
  note(`rank ${winnerRank} (${DUEL_WIN} duel + 10 pick) above rank ${loserRank} (${DUEL_LOSS} duel + 100 pick)`)
}

async function controlPool() {
  head('5. The control — a Pick’em pool must be untouched by all of this')

  for (const [entry, pts] of [[E(12), 50], [E(13), 90]] as const) {
    await must(`control score ${entry}`, admin.from('league_match_scores').insert({
      entry_id: entry, fixture_id: FIX(1), pool_id: POOL_PICK,
      matchweek_number: 1, fixture_number: 1, kicked_off_at: new Date().toISOString(),
      actual_home_score: 1, actual_away_score: 0, predicted_outcome: 'home',
      score_type: 'winner', base_points: pts, total_points: pts,
    }).select('entry_id'))
    await must(`control total ${entry}`, admin.from('league_entry_totals').upsert({
      entry_id: entry, pool_id: POOL_PICK, total_points: pts, match_points: pts,
    }, { onConflict: 'entry_id' }).select('entry_id'))
  }
  await must('rank control', admin.rpc('league_finalize_ranks', { p_pool_id: POOL_PICK }))

  const rows = await must('control totals', admin.from('league_entry_totals')
    .select('entry_id, duel_points, total_points, final_rank').eq('pool_id', POOL_PICK))
  const m = new Map(((rows ?? []) as Array<{ entry_id: string; duel_points: number; final_rank: number | null }>)
    .map((r) => [r.entry_id, r]))

  eq('duel points are zero for a Pick’em pool', [...m.values()].every((r) => r.duel_points === 0), true)
  eq('the higher pick score still ranks first', m.get(E(13))?.final_rank, 1)
  eq('…and the lower second', m.get(E(12))?.final_rank, 2)
  note('the new leading key is constant here, so the settled cascade is unchanged')

  const noDuels = await must('control duels', admin.from('league_duels')
    .select('duel_id').eq('pool_id', POOL_PICK))
  eq('a Pick’em pool has no fixture list at all', (noDuels ?? []).length, 0)
}

async function regeneration() {
  head('6. Regenerating never rewrites a played duel')

  const before = (await duelsOf(POOL_EVEN)).filter((d) => d.matchweek_number === 1)
  const beforeKey = before.map((d) => `${d.entry_a}|${d.entry_b}|${d.points_a}`).sort().join(',')

  // A seventh entry joins mid-season — the fixture list has to change from here
  // forward without touching what has already been played.
  await must('late entry', admin.from('pool_entries').insert({
    entry_id: E(14), member_id: MEM(1), entry_name: 'E14 late', entry_number: 14,
  }).select('entry_id'))

  const gen = await generate(POOL_EVEN)
  eq('regeneration starts after the last settled matchweek', gen.from_matchweek ?? 0, 2)

  const after = (await duelsOf(POOL_EVEN)).filter((d) => d.matchweek_number === 1)
  const afterKey = after.map((d) => `${d.entry_a}|${d.entry_b}|${d.points_a}`).sort().join(',')
  eq('matchweek 1 is byte-for-byte what it was', afterKey === beforeKey, true)
  note('a settled duel is a result, not a plan')

  const mw2 = (await duelsOf(POOL_EVEN)).filter((d) => d.matchweek_number === 2)
  eq('the new entry is in the forward schedule',
    mw2.some((d) => d.entry_a === E(14) || d.entry_b === E(14)), true)
  eq('seven entries means a bye somewhere in the week', mw2.some((d) => d.entry_b === null), true)

  // ⭐ 164: the join starts a NEW PASS, and it is a full round-robin of the new
  // roster. Seven entries pad to eight seats — seven rounds, matchweeks 2–8.
  // The old generator restarted the circle from the calendar and forgot who
  // had met; this asserts it remembers.
  const all = await duelsOf(POOL_EVEN)
  const pass = all.filter((d) => d.matchweek_number >= 2 && d.matchweek_number <= 8)
  const counts = new Map<string, number>()
  for (const d of pass) counts.set(pairKey(d), (counts.get(pairKey(d)) ?? 0) + 1)
  const meetings = [...counts.entries()].filter(([k]) => !k.endsWith('|BYE'))
  const byeRows = [...counts.entries()].filter(([k]) => k.endsWith('|BYE'))
  eq('the pass after the join covers all 21 pairs of the seven', meetings.length, 21)
  eq('…each exactly once', meetings.every(([, c]) => c === 1), true)
  eq('…and seven byes, one each', byeRows.length === 7 && byeRows.every(([, c]) => c === 1), true)

  const mw1Pairs = new Set(after.map(pairKey))
  eq('nobody meets their matchweek-1 opponent again in matchweek 2',
    mw2.some((d) => mw1Pairs.has(pairKey(d))), false)
  note('pairs that already met are played LAST in the new pass, never first')
}

async function neverInThePast() {
  head('7. The redraw line — and a pool never duels in weeks it missed (095/164)')

  // Matchweeks 1–4 are played. POOL_ODD's whole season was drawn back in
  // section 2, and matchweek 5 is now the open week — but nobody has seen it.
  for (const n of [1, 2, 3, 4]) await play(n)

  // ⭐ 164 REVERSES 100's GUARD. 100 froze the open matchweek the moment it held
  // a draw, which shut out everyone who joined after the second member. Under
  // the seal (116) an unrevealed week can be redrawn invisibly, so it is.
  eq('matchweek 5 has a draw nobody has seen', await isRevealed(POOL_ODD, 5), false)
  const gen = await generate(POOL_ODD)
  eq('…so the rebuild starts AT it, not after it', gen.from_matchweek ?? 0, 5)

  const kept = (await duelsOf(POOL_ODD)).filter((d) => d.matchweek_number < 5)
  eq('the played weeks are left alone', kept.length, 4 * 3)
  note('a locked week keeps its fixture list — its picks are already in')

  // And the moment it IS drawn, it is fixed.
  const shape5 = (await duelsOf(POOL_ODD)).filter((d) => d.matchweek_number === 5).map(pairKey).sort().join(',')
  await must('stamp mw5', admin.from('league_duels').update({ drawn_at: new Date().toISOString() })
    .eq('pool_id', POOL_ODD).eq('matchweek_number', 5).select('duel_id'))
  const genAfter = await generate(POOL_ODD)
  eq('a DRAWN open week is left alone, so the rebuild starts after it', genAfter.from_matchweek ?? 0, 6)
  eq('…and its pairings are exactly what was drawn',
     (await duelsOf(POOL_ODD)).filter((d) => d.matchweek_number === 5).map(pairKey).sort().join(','), shape5)

  // A pool created now, starting at matchweek 7 — the create route stores the
  // start (164/165), and the pool owns its first draw.
  const late = await must('late pool', admin.from('pools').insert({
    pool_id: POOL_LATE, tournament_id: TOURNAMENT,
    admin_user_id: (await must('u', admin.from('pool_members')
      .select('user_id').eq('member_id', MEM(1))) as Array<{ user_id: string }>)[0].user_id,
    pool_name: '__scratch 100 late joiner (auto-deleted)',
    prediction_deadline: at(90 * 24 * HOUR),
    status: 'open', prediction_mode: 'league_pickem', league_season_id: SEASON,
    league_mode: 'showdown', league_depth: 'results', max_entries_per_user: 20,
    tier_enforced_from: null, league_start_matchweek: 7,
  }).select('pool_id, admin_user_id'))
  await must('late mem', admin.from('pool_members').insert({
    member_id: MEM(4), pool_id: POOL_LATE,
    user_id: (late as Array<{ admin_user_id: string }>)[0].admin_user_id, role: 'admin',
  }).select('member_id'))
  for (const n of [20, 21]) {
    await must(`late entry ${n}`, admin.from('pool_entries').insert({
      entry_id: E(n), member_id: MEM(4), entry_name: `L${n}`, entry_number: n,
    }).select('entry_id'))
  }
  const lateGen = await generate(POOL_LATE)
  eq('a pool starting at matchweek 7 is first drawn for matchweek 7', lateGen.from_matchweek ?? 0, 7)
  const lateDuels = await duelsOf(POOL_LATE)
  eq('…and holds NOTHING before it', lateDuels.filter((d) => d.matchweek_number < 7).length, 0)
  eq('…and has no reveal at all for a week it does not play', await revealsAt(POOL_LATE, 6), null)

  // ⭐ "Remember pools can be started at different matchweeks." Same season,
  // same week, two answers: POOL_LATE's FIRST draw is a day before matchweek 7's
  // kickoff; POOL_ODD is mid-season there and follows the season rule (with
  // matchweek 6 unsettled, the floor: a day before the LOCK, an hour earlier).
  const mw7 = await must('mw7', admin.from('league_matchweeks')
    .select('first_kickoff_at, lock_at').eq('matchweek_id', MW(7)).single()) as { first_kickoff_at: string; lock_at: string }
  const dayBefore = (iso: string) => new Date(new Date(iso).getTime() - 24 * HOUR).toISOString()
  eq('the late pool draws matchweek 7 a day before its first kickoff',
     sameInstant(await revealsAt(POOL_LATE, 7), dayBefore(mw7.first_kickoff_at)), true)
  eq('…while the older pool opens it on the season\'s clock',
     sameInstant(await revealsAt(POOL_ODD, 7), dayBefore(mw7.lock_at)), true)

  // A season with nothing open left schedules nothing rather than falling back
  // to matchweek 1.
  // ⚠ LOCKED FOR ONE CALL, THEN PUT BACK. Later sections need open weeks, and while a real match is being played
  // the live sync settles any matchweek whose window looks closed, this season's too.
  const locks = (await must('locks', admin.from('league_matchweeks')
    .select('matchweek_id, lock_at').eq('season_id', SEASON))) as Array<{ matchweek_id: string; lock_at: string }>
  await must('lock all', admin.from('league_matchweeks')
    .update({ lock_at: at(-HOUR) })
    .eq('season_id', SEASON).select('matchweek_id'))
  const none = await generate(POOL_ODD)
  await Promise.all(locks.map((w) => must('unlock', admin.from('league_matchweeks')
    .update({ lock_at: w.lock_at }).eq('matchweek_id', w.matchweek_id).select('matchweek_id'))))
  eq('a finished season schedules nothing', none.skipped, 'no open matchweek left')
}

async function theSeal() {
  head('8. The seal — open once drawn, and drawn means for good (116/119/120/164)')

  // ⚠ WHY THIS SECTION EXISTS AT ALL.
  //
  // Every other check in this file runs as `admin` — the service-role client,
  // which carries `bypassrls`. The policy is invisible to it. A service-role-only
  // test of a row-level policy PASSES WITH THE SEAL WIDE OPEN, which is worse
  // than no test: it reports a guarantee nobody is providing. So this one check
  // needs a real member's JWT.
  //
  // State when this runs: matchweek 1 has been played (section 3) and its draw
  // stamped (section 10); matchweek 2 onwards is in the future and unsettled.

  const created = await admin.auth.admin.createUser({
    email: SEAL_EMAIL, password: SEAL_PASSWORD, email_confirm: true,
  })
  if (created.error || !created.data.user) {
    bad('scratch auth user', created.error?.message ?? 'no user returned')
    return
  }
  const authUserId = created.data.user.id

  // ⚠ DO NOT INSERT the `users` row. `on_auth_user_created -> handle_new_user`
  // on auth.users already wrote one, and inserting a second violates
  // users_email_key. Read what the trigger made instead — which is also the
  // only way to be testing the same shape a real signup produces.
  let userId: string | null = null
  for (let attempt = 0; attempt < 10 && !userId; attempt++) {
    const { data } = await admin.from('users')
      .select('user_id').eq('auth_user_id', authUserId).maybeSingle()
    userId = (data as { user_id: string } | null)?.user_id ?? null
    if (!userId) await new Promise((r) => setTimeout(r, 200))
  }
  if (!userId) {
    bad('scratch app user', 'handle_new_user did not produce a users row')
    return
  }

  await must('scratch membership', admin.from('pool_members').insert({
    // 'player', not 'member' — pool_members_role_check allows admin | player |
    // spectator only.
    member_id: MEM(9), pool_id: POOL_EVEN, user_id: userId, role: 'player',
  }).select('member_id'))

  const member = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
  const signedIn = await member.auth.signInWithPassword({
    email: SEAL_EMAIL, password: SEAL_PASSWORD,
  })
  if (signedIn.error) {
    bad('sign in as the scratch member', signedIn.error.message)
    return
  }

  const memberWeeks = async () => {
    const { data, error } = await member
      .from('league_duels').select('matchweek_number').eq('pool_id', POOL_EVEN)
    // An RLS refusal is empty rows, never an error. An error means the policy
    // raised — most likely a helper revoked from the caller, which is the
    // hazard `league_duel_is_revealed` is SECURITY DEFINER to avoid.
    if (error) throw new Error(`member read: ${error.message}`)
    return new Set((data ?? []).map((d) => d.matchweek_number as number))
  }

  const asAdmin = await must('duels as service_role',
    admin.from('league_duels').select('matchweek_number').eq('pool_id', POOL_EVEN))
  const adminWeeks = new Set((asAdmin as Array<{ matchweek_number: number }>)
    .map((d) => d.matchweek_number))
  const seen = await memberWeeks()

  eq('service_role still sees the whole season', adminWeeks.size, WEEKS)
  eq('the member sees only the duel that has been drawn', [...seen].sort((a, b) => a - b).join(','), '1')
  eq('…and every later matchweek is withheld',
     [...adminWeeks].filter((w) => w > 1).every((w) => !seen.has(w)), true)
  note('a service-role-only test of this policy would pass with the seal wide open')

  eq('matchweek 2 is sealed while matchweek 1 is unsettled', await isRevealed(POOL_EVEN, 2), false)

  // ⚠ THE REVEAL FOLLOWS THE RESULT — by 24 HOURS (129; 164 restored it after
  // 138 was found never applied). Settled 25 hours ago opens the next week and
  // nothing further.
  await must('settle mw1 25h ago', admin.from('league_matchweeks')
    .update({ ranks_snapshot_at: at(-25 * HOUR) })
    .eq('matchweek_id', MW(1)).select('matchweek_id'))
  eq('a day after the result, the next duel opens', await isRevealed(POOL_EVEN, 2), true)
  eq('…and only the next one', await isRevealed(POOL_EVEN, 3), false)
  await must('settle mw1 an hour ago', admin.from('league_matchweeks')
    .update({ ranks_snapshot_at: at(-HOUR) })
    .eq('matchweek_id', MW(1)).select('matchweek_id'))
  eq('…but not within the day — the recap gets its own breath', await isRevealed(POOL_EVEN, 2), false)
  await must('unsettle mw1', admin.from('league_matchweeks')
    .update({ ranks_snapshot_at: null }).eq('matchweek_id', MW(1)).select('matchweek_id'))

  // The 24-hour floor (120). A postponed matchweek settles only when its window
  // closes (094), which without this reveals the opponent as picks close.
  await setKickoff(2, 2 * HOUR)
  eq('a matchweek about to lock opens even with its predecessor unsettled',
     await isRevealed(POOL_EVEN, 2), true)
  note('unreachable in a normal week — settlement leads the next lock by 66h at the tightest')
  await setKickoff(2, kickoffOf(2))

  // ⭐ THE STAMP (164). A drawn duel stays drawn whatever the fixture list does
  // next. Push matchweek 1's kickoff a month out — the clock now says sealed —
  // and the member must still see it. This is 138's re-seal hazard, closed.
  const stamped = await must('mw1 stamps', admin.from('league_duels')
    .select('drawn_at').eq('pool_id', POOL_EVEN).eq('matchweek_number', 1))
  eq('matchweek 1 was stamped when it was drawn',
     (stamped as Array<{ drawn_at: string | null }>).every((d) => d.drawn_at !== null), true)
  await setKickoff(1, 30 * 24 * HOUR)
  eq('…so moving its kickoff later cannot re-seal it', (await memberWeeks()).has(1), true)
  eq('…and the predicate agrees', await isRevealed(POOL_EVEN, 1), true)
  await play(1)

  // A non-member sees nothing at all — the membership half of the policy is
  // still doing its job, not just the reveal half.
  await must('drop scratch membership',
    admin.from('pool_members').delete().eq('member_id', MEM(9)).select('member_id'))
  eq('a non-member sees no duels at all', (await memberWeeks()).size, 0)

  await member.auth.signOut()
}

async function theDrawWaits() {
  head('10. THE DRAW WAITS FOR THE POOL — two members, then three, then four (164)')

  // Ryan, 2026-10-04: "the match ups should not just be picked once there are
  // two people in the pool." His own pool drew and revealed its first duel the
  // second mhcaldwell11 joined, and KevC — six days early — was left out.

  const adminUser = (await must('u', admin.from('pool_members')
    .select('user_id').eq('member_id', MEM(1))) as Array<{ user_id: string }>)[0].user_id
  await must('grow pool', admin.from('pools').insert({
    pool_id: POOL_GROW, tournament_id: TOURNAMENT, admin_user_id: adminUser,
    pool_name: '__scratch 164 growing (auto-deleted)',
    prediction_deadline: at(90 * 24 * HOUR), status: 'open',
    prediction_mode: 'league_pickem', league_season_id: SEASON,
    league_mode: 'showdown', league_depth: 'results', max_entries_per_user: 20,
    tier_enforced_from: null, league_start_matchweek: 1,
  }).select('pool_id'))
  await must('grow member', admin.from('pool_members').insert({
    member_id: MEM(5), pool_id: POOL_GROW, user_id: adminUser, role: 'admin',
  }).select('member_id'))
  const join = async (n: number) => {
    await must(`grow entry ${n}`, admin.from('pool_entries').insert({
      entry_id: G(n), member_id: MEM(5), entry_name: `G${n}`, entry_number: n,
    }).select('entry_id'))
    return generate(POOL_GROW)
  }

  await join(1)
  const two = await join(2)
  eq('the first duel week is the pool\'s own start', (two as { first_duel_matchweek?: number }).first_duel_matchweek, 1)

  const mw1 = await must('mw1', admin.from('league_matchweeks')
    .select('first_kickoff_at, lock_at').eq('matchweek_id', MW(1)).single()) as { first_kickoff_at: string; lock_at: string }
  const expected = new Date(new Date(mw1.first_kickoff_at).getTime() - 24 * HOUR).toISOString()
  eq('its draw is 24 hours before the first KICKOFF — not the lock',
     sameInstant(await revealsAt(POOL_GROW, 1), expected), true)
  eq('…and with two members it is still sealed', await isRevealed(POOL_GROW, 1), false)
  note('before 164 this was -infinity: drawn and revealed the second the second member joined')

  await join(3)
  const withThree = (await duelsOf(POOL_GROW)).filter((d) => d.matchweek_number === 1)
  eq('a third member who joins before the draw is IN the first week',
     withThree.some((d) => d.entry_a === G(3) || d.entry_b === G(3)), true)
  eq('…with a bye somewhere, as three must have', withThree.some((d) => d.entry_b === null), true)

  // The draw. Pull matchweek 1 to 23 hours out — its draw instant passes — and
  // run the stamp the cron runs every minute.
  await setKickoff(1, 23 * HOUR)
  eq('once the draw instant passes, the week is revealed', await isRevealed(POOL_GROW, 1), true)
  // ⚠ The production cron runs this every minute and may get there first, so
  // assert the STATE, never the count this call returned.
  await must('stamp', admin.rpc('league_stamp_drawn_duels'))
  const drawn = (await must('drawn', admin.from('league_duels')
    .select('duel_id, drawn_at, entry_a, entry_b').eq('pool_id', POOL_GROW).eq('matchweek_number', 1))) as
    Array<{ duel_id: string; drawn_at: string | null; entry_a: string; entry_b: string | null }>
  eq('the stamp makes the draw permanent', drawn.length > 0 && drawn.every((d) => d.drawn_at !== null), true)
  eq('…stamped with the instant it opened, not the instant the cron noticed',
     drawn.every((d) => Math.abs(new Date(d.drawn_at!).getTime() - (Date.now() - HOUR)) < 60e3), true)

  const before = drawn.map((d) => d.duel_id).sort().join(',')
  await join(4)
  const afterJoin = (await duelsOf(POOL_GROW))
  const mw1After = afterJoin.filter((d) => d.matchweek_number === 1)
  eq('a member who joins AFTER the draw does not change it — same duels, same ids',
     mw1After.map((d) => d.duel_id).sort().join(','), before)
  eq('…and is not in it', mw1After.some((d) => d.entry_a === G(4) || d.entry_b === G(4)), false)
  const mw2 = afterJoin.filter((d) => d.matchweek_number === 2)
  eq('…but is in the next week\'s', mw2.some((d) => d.entry_a === G(4) || d.entry_b === G(4)), true)

  // Four entries: three rounds, matchweeks 2–4, a full round-robin of the new
  // roster — and matchweek 1's pair does not meet again straight away.
  const pass = afterJoin.filter((d) => d.matchweek_number >= 2 && d.matchweek_number <= 4)
  const counts = new Map<string, number>()
  for (const d of pass) counts.set(pairKey(d), (counts.get(pairKey(d)) ?? 0) + 1)
  eq('the first pass after the join is all six pairs of the four, once each',
     counts.size === 6 && [...counts.values()].every((c) => c === 1), true)
  const mw1Pair = mw1After.find((d) => d.entry_b !== null)!
  eq('matchweek 1\'s pair does not meet again in matchweek 2',
     mw2.some((d) => pairKey(d) === pairKey(mw1Pair)), false)

  // Two pools, one season, different start weeks: different first draws.
  // POOL_GROW's matchweek 3 follows the season rule (the floor: the lock minus a
  // day = kickoff minus 25 hours); a pool STARTING at 3 is drawn at kickoff
  // minus 24. The create route stores the start with this same function.
  eq('the create route\'s resolver: a start whose draw has passed rolls to the next week',
     await must('resolver', admin.rpc('league_showdown_first_matchweek_for',
       { p_season_id: SEASON, p_floor: 1, p_at: new Date().toISOString() })) as unknown as number, 2)
  note('Ryan\'s call: one stored start, never a picks-only first week')

  await setKickoff(1, kickoffOf(1))
}

async function theShuffle() {
  head('9. The round order is permuted per cycle, and it is deterministic')

  // Migration 118. The seal has a half-life: with n entries a member has met
  // everyone by round n-1, so the tail of each cycle is deducible. Sequential
  // round order made that far worse — cycle 1 repeated cycle 0 exactly, so once
  // you had seen one cycle you knew the rest of the season outright.
  //
  // What must NOT change is the pair multiset. Section 1 already asserts that
  // property directly against whatever the generator produced, so if the
  // permutation broke the round-robin this script would have failed before
  // reaching here. This section checks the two things section 1 cannot see.

  const shape = (rows: Array<{ matchweek_number: number; entry_a: string; entry_b: string | null }>) =>
    rows
      .map((d) => `${d.matchweek_number}:${[d.entry_a, d.entry_b ?? '-'].sort().join('|')}`)
      .sort()
      .join(',')

  // 1. DETERMINISM. Regenerating with an unchanged roster must produce a
  //    byte-identical future — under a sealed draw nobody could see it churn.
  const before = shape(await duelsOf(POOL_ODD))
  await generate(POOL_ODD)
  const after = shape(await duelsOf(POOL_ODD))
  eq('regenerating an unchanged pool changes nothing', after === before, true)
  note('random() here would redraw the season on every join, invisibly')

  // 2. THE PERMUTATION IS LIVE. Two cycles of the same pool must not use the
  //    same round order — that is the whole point. Compared by the SET of
  //    opponents each matchweek pairs, since the round index is not stored.
  const odd = await duelsOf(POOL_ODD)
  const rounds = 5 // n-1 for five entries padded to six
  const weekShape = (mw: number) =>
    odd.filter((d) => d.matchweek_number === mw)
       .map((d) => [d.entry_a, d.entry_b ?? '-'].sort().join('|'))
       .sort().join(',')
  const cycle0 = Array.from({ length: rounds }, (_, i) => weekShape(i + 1))
  const cycle1 = Array.from({ length: rounds }, (_, i) => weekShape(i + 1 + rounds))
  eq('cycle 1 does not simply repeat cycle 0', cycle0.join('#') !== cycle1.join('#'), true)

  // …but it IS the same set of rounds, reordered. Every matchweek of cycle 0
  // must reappear somewhere in cycle 1.
  const asSet = new Set(cycle0)
  eq('…it is the same rounds in a different order',
     cycle1.every((w) => asSet.has(w)) && new Set(cycle1).size === asSet.size, true)
  note('same pairs, same byes, same counts — only which week they land in moved')
}

async function nobodyToBeat() {
  head('11. No opponent, or one who left, is a bye — not a win and not a draw (100, 134, 237)')

  // Not matchweek 1: the seal (section 8) closed it, which settled every Showdown pool in the
  // season while everybody was still in, and a settled duel is never settled again.
  const odd = await duelsOf(POOL_ODD)
  eq('matchweek 1 settled before anybody left',
     odd.filter((d) => d.matchweek_number === 1).every((d) => d.settled_at !== null), true)
  const week = odd.filter((d) => d.matchweek_number === 2)
  eq('…and matchweek 2 has not settled yet', week.length === 3 && week.every((d) => d.settled_at === null), true)
  const bye = week.find((d) => d.entry_b === null)!
  const [left, played] = week.filter((d) => d.entry_b !== null)
  await must('somebody leaves', admin.from('pool_entries')
    .update({ retired_at: new Date().toISOString(), retired_reason: 'left' })
    .eq('entry_id', left.entry_b!).select('entry_id'))
  await must('settle odd', admin.rpc('league_score_duels', { p_pool_id: POOL_ODD, p_matchweek_number: 2 }))

  const after = new Map((await duelsOf(POOL_ODD)).map((d) => [d.duel_id, d]))
  const says = (d: Duel) => { const x = after.get(d.duel_id)!; return `${x.points_a}/${x.points_b} ${x.result}` }
  eq('a bye pays 250 and nobody won it', says(bye), '250/null none')
  eq('an opponent who left is the same', says(left), '250/0 none')
  eq('two who scored nothing drew', says(played), '250/250 draw')
}

async function theThreeChips() {
  head('12. The three chips: what they do, when they are refused, when they come back (238)')
  note('every case is in scripts/sql/showdown/238_test.sql; this is the same functions on the live tables')

  const owner = (await must('u', admin.from('pool_members')
    .select('user_id').eq('member_id', MEM(1))) as Array<{ user_id: string }>)[0].user_id
  const playChip = async (d: Duel, entry: string, chip: string, match: number | null = null, user = owner) => {
    const r = await must(`play ${chip}`, admin.rpc('league_play_duel_chip', {
      p_duel_id: d.duel_id, p_entry_id: entry, p_user_id: user, p_chip: chip, p_fixture_number: match,
    })) as unknown as { ok: boolean; reason?: string }
    return r.ok ? 'ok' : r.reason
  }
  const chipOf = async (d: Duel, entry: string) => (await must('chip', admin.from('league_duel_chips')
    .select('chip, returned_reason, effect').eq('duel_id', d.duel_id).eq('entry_id', entry)) as
    Array<{ chip: string; returned_reason: string | null; effect: number | null }>)
    .map((c) => `${c.chip} ${c.returned_reason ?? c.effect}`).join(', ')
  const chipsFrom = (mw: number | null) => must('switch', admin.from('pools')
    .update({ league_chips_from: mw }).eq('pool_id', POOL_EVEN).select('pool_id'))

  // Weeks 11 and 12 are still to come, and in the same half.
  const all = (await duelsOf(POOL_EVEN)).filter((d) => d.entry_b !== null && d.settled_at === null)
  const [won, called, roomed] = all.filter((d) => d.matchweek_number === 11)
  const next = all.filter((d) => d.matchweek_number === 12)

  eq('off: nothing can be played', await playChip(won, won.entry_a, 'stakes'), 'chips_off')
  await chipsFrom(12)
  eq('on from matchweek 12: not yet in 11', await playChip(won, won.entry_a, 'stakes'), 'not_started')
  await chipsFrom(1)
  eq('before the reveal', await playChip(won, won.entry_a, 'stakes'), 'sealed')
  await must('drawn', admin.from('league_duels').update({ drawn_at: at(-HOUR) })
    .eq('pool_id', POOL_EVEN).in('matchweek_number', [11, 12]).select('duel_id'))
  eq('somebody else\'s entry', await playChip(won, won.entry_a, 'stakes', null, E(1)), 'not_your_entry')
  eq('one person holds every entry here, and the room needs four', await playChip(won, won.entry_a, 'room'), 'needs_four')
  eq('a Call-Out with no match', await playChip(won, won.entry_a, 'call'), 'pick_a_match')
  eq('…or one from another matchweek', await playChip(won, won.entry_a, 'call', 12), 'wrong_match')
  eq('Double Stakes', await playChip(won, won.entry_a, 'stakes'), 'ok')
  eq('…sent twice is still one', await playChip(won, won.entry_a, 'stakes'), 'ok')
  eq('a second chip that matchweek', await playChip(won, won.entry_a, 'call', 11), 'already_played')
  const again = next.find((d) => d.entry_a === won.entry_a || d.entry_b === won.entry_a)
  if (again) eq('the same chip again in the half', await playChip(again, won.entry_a, 'stakes'), 'used_this_half')
  eq('The Call-Out', await playChip(called, called.entry_a, 'call', 11), 'ok')
  eq('their opponent cannot call the same match', await playChip(called, called.entry_b!, 'call', 11), 'match_taken')
  await must('take the room', admin.from('league_duel_chips').insert({
    duel_id: roomed.duel_id, pool_id: POOL_EVEN, matchweek_number: 11, half: 2, entry_id: roomed.entry_a, chip: 'room',
  }).select('chip_id'))

  // Picks: 30–20, 100–0 with that match called, and the room (20) against 10.
  for (const [entry, pts] of [[won.entry_a, 30], [won.entry_b!, 20], [called.entry_a, 100], [called.entry_b!, 0],
                              [roomed.entry_a, 0], [roomed.entry_b!, 10]] as Array<[string, number]>) await give(entry, 11, pts)
  const live = new Map((await must('live', admin.rpc('league_duel_scores', { p_pool_id: POOL_EVEN, p_matchweek: 11 })) as unknown as
    Array<{ duel_id: string; score_a: number; score_b: number | null }>).map((s) => [s.duel_id, `${s.score_a}-${s.score_b}`]))
  eq('Double Stakes changes no score', live.get(won.duel_id), '30-20')
  eq('a called match counts double', live.get(called.duel_id), '200-0')
  // 0, 0, 10, 20, 30, 100: the middle is 15.
  eq('the room\'s score stands in for their picks', live.get(roomed.duel_id), '15-10')

  await must('settle', admin.rpc('league_score_duels', { p_pool_id: POOL_EVEN, p_matchweek_number: 11 }))
  const after = new Map((await duelsOf(POOL_EVEN)).map((d) => [d.duel_id, d]))
  const says = (d: Duel) => { const x = after.get(d.duel_id)!; return `${x.accuracy_a}-${x.accuracy_b} ${x.points_a}/${x.points_b} ${x.result}` }
  eq('a win with Double Stakes', says(won), `30-20 ${DUEL_STAKES_WIN}/${DUEL_LOSS} a`)
  eq('…and the chip remembers what it paid', await chipOf(won, won.entry_a), `stakes ${DUEL_STAKES_WIN}`)
  eq('the called match never got a result, so it counted once', says(called), `100-0 ${DUEL_WIN}/${DUEL_LOSS} a`)
  eq('…and the chip came back', await chipOf(called, called.entry_a), 'call no_result')
  eq('the room won it', says(roomed), `15-10 ${DUEL_WIN}/${DUEL_LOSS} a`)
  eq('…and the chip remembers the score it used', await chipOf(roomed, roomed.entry_a), 'room 15')

  // Whoever had the Call-Out back can call again, against somebody who then leaves.
  const second = next.find((d) => d.entry_a === called.entry_a || d.entry_b === called.entry_a)
  if (!second) { note('that member has no opponent in matchweek 12, so the last three were not tried'); return }
  const foe = second.entry_a === called.entry_a ? second.entry_b! : second.entry_a
  eq('a chip that came back can be played again', await playChip(second, called.entry_a, 'call', 12), 'ok')
  await must('they leave', admin.from('pool_entries')
    .update({ retired_at: new Date().toISOString(), retired_reason: 'left' }).eq('entry_id', foe).select('entry_id'))
  await must('return', admin.rpc('league_return_duel_chips', { p_pool_id: POOL_EVEN }))
  eq('and comes back when the opponent leaves', await chipOf(second, called.entry_a), 'call opponent_left')
  const third = next.find((d) => d.duel_id !== second.duel_id && d.duel_id !== again?.duel_id) ?? second
  await setKickoff(12, HOUR / 2)
  eq('once picks lock, nothing can be played', await playChip(third, third.entry_a, 'call', 12), 'closed')
}

async function teardown() {
  head('Teardown')

  // The seal check's scratch identity. Removed first, because the app `users`
  // row references the auth user.
  await admin.from('pool_members').delete().eq('member_id', MEM(9))
  const { data: sealUser } = await admin.from('users')
    .select('user_id, auth_user_id').eq('email', SEAL_EMAIL).maybeSingle()
  if (sealUser) {
    await admin.from('users').delete().eq('user_id', (sealUser as { user_id: string }).user_id)
    const authId = (sealUser as { auth_user_id: string | null }).auth_user_id
    if (authId) await admin.auth.admin.deleteUser(authId)
  }

  for (const pid of [POOL_EVEN, POOL_ODD, POOL_PICK, POOL_LATE, POOL_GROW]) {
    await admin.from('pool_entries').delete().eq('pool_id', pid)
    await admin.from('pools').delete().eq('pool_id', pid)
  }
  await admin.from('league_seasons').delete().eq('season_id', SEASON)
  await admin.from('tournaments').delete().eq('tournament_id', TOURNAMENT)

  const left: string[] = []
  for (const [t, col, val] of [
    ['pools', 'pool_id', POOL_EVEN], ['pools', 'pool_id', POOL_ODD],
    ['pools', 'pool_id', POOL_PICK], ['pools', 'pool_id', POOL_LATE],
    ['pools', 'pool_id', POOL_GROW], ['league_duels', 'pool_id', POOL_GROW],
    ['league_seasons', 'season_id', SEASON], ['league_duels', 'pool_id', POOL_EVEN],
    ['league_fixtures', 'season_id', SEASON], ['users', 'email', SEAL_EMAIL],
    ['league_duel_chips', 'pool_id', POOL_EVEN],
    ['tournaments', 'tournament_id', TOURNAMENT],
  ] as const) {
    const { count } = await admin.from(t).select('*', { count: 'exact', head: true }).eq(col, val)
    if ((count ?? 0) > 0) left.push(`${t}=${count}`)
  }
  if (left.length) bad('scratch data fully removed', left.join(', '))
  else ok('scratch data fully removed', 'production is exactly as it was found')
}

;(async () => {
  console.log('\n  SHOWDOWN — migrations 083-085, 116-121, 164-165, 237-238')
  console.log('  ' + '='.repeat(68))
  try {
    await setup()
    await roundRobin()
    await byes()
    await theDrawWaits()
    await scoring()
    await controlPool()
    await regeneration()
    await theSeal()
    await theShuffle()
    await neverInThePast()
    await nobodyToBeat()
    await theThreeChips()
  } catch (err) {
    bad('threw', err instanceof Error ? err.message : String(err))
  } finally {
    await teardown()
  }
  console.log('\n  ' + '='.repeat(68))
  console.log(failures === 0 ? '  ALL CHECKS PASSED\n' : `  ${failures} CHECK(S) FAILED\n`)
  process.exit(failures === 0 ? 0 : 1)
})()
