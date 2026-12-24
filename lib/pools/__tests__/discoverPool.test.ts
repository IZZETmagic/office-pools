import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { MatchweekRow } from '../discoverCard'
import { sortDiscoverPools, toDiscoverPools, type DiscoverPoolRow } from '../discoverPool'

const NOW = new Date('2026-12-24T12:00:00Z')
const at = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString()

const WEEKS: MatchweekRow[] = [
  { season_id: 'pl', matchweek_number: 17, lock_at: at(43), first_kickoff_at: at(44), fixture_count: 10 },
  { season_id: 'pl', matchweek_number: 18, lock_at: at(110), first_kickoff_at: at(111), fixture_count: 10 },
  { season_id: 'liga', matchweek_number: 18, lock_at: at(20), first_kickoff_at: at(21), fixture_count: 10 },
]

const row = (over: Partial<DiscoverPoolRow> = {}): DiscoverPoolRow => ({
  pool_id: 'a', pool_name: 'galacticoco', pool_code: 'ABC123', description: null, created_at: '2026-08-25T12:00:00Z',
  prediction_mode: 'league_pickem', league_mode: 'pickem', league_depth: 'scores', league_start_matchweek: null,
  league_table_lock_at: null, league_season_id: 'pl', prediction_deadline: '2027-05-30T15:00:00Z',
  max_participants: null, max_entries_per_user: 1,
  brand_name: null, brand_emoji: null, brand_color: null, brand_accent: null, brand_logo_url: null,
  tournaments: { external_league_id: 39 }, admin: { username: 'casey', full_name: 'Casey Doe' },
  pool_settings: { group_exact_score: 100, group_correct_difference: 75, group_correct_result: 50 },
  ...over,
})
const build = (...rows: DiscoverPoolRow[]) => toDiscoverPools(rows, new Map([['a', 4], ['b', 9]]), WEEKS, NOW)

describe('toDiscoverPools', () => {
  it('carries what the card and the preview need', () => {
    const [pool] = build(row())
    expect(pool).toMatchObject({ poolId: 'a', memberCount: 4, externalLeagueId: 39, adminName: 'casey', brand: null })
    expect(pool.points[0].rows[0]).toEqual({ label: 'Exact score', points: 100 })
    expect(pool.gameFacts).toBeNull()
    expect(pool.seasonClock).toMatchObject({ openMatchweek: 17, total: 18, openFixtureCount: 10, openLockLeadMinutes: 60 })
  })

  it('reads an embed as an object or a one-row array', () => {
    const [pool] = build(row({ tournaments: [{ external_league_id: 140 }], admin: [{ username: ' ', full_name: 'Casey Doe' }] }))
    expect(pool.externalLeagueId).toBe(140)
    expect(pool.adminName).toBe('Casey Doe')
  })

  it('sends only the one lock a later-starting pool needs, not the whole season', () => {
    expect(build(row())[0].seasonClock?.lockAt).toEqual({})
    expect(build(row({ league_start_matchweek: 18 }))[0].seasonClock?.lockAt).toEqual({ 18: at(110) })
  })

  it('gives each pool its own game facts, and prices the Table from them', () => {
    const table = { clubs: 20, bandsOnly: false, exact: 80, step: 10, champion: 500, top: 100, topSet: 250, europa: 50, conference: null, relegation: 100, topN: 4, relegationN: 3 }
    const [pool, other] = toDiscoverPools(
      [row({ league_mode: 'table' }), row({ pool_id: 'b', league_mode: 'showdown' })],
      new Map(), WEEKS, NOW, new Map([['a', { table }]]),
    )
    expect(pool.points[0].rows[0].points).toBe(80)
    expect(other.gameFacts).toBeNull()
  })

  it('a pool with any design saved is drawn in it', () => {
    expect(build(row({ brand_color: '#0B5C77' }))[0].brand?.color).toBe('#0B5C77')
  })
})

describe('sortDiscoverPools', () => {
  const names = (sort: Parameters<typeof sortDiscoverPools>[1]) =>
    sortDiscoverPools(
      build(
        row({ pool_name: 'PL', created_at: at(-10) }),
        row({ pool_id: 'b', pool_name: 'Liga', league_season_id: 'liga', created_at: at(-20) }),
        row({ pool_id: 'c', pool_name: 'Over', league_season_id: 'gone', created_at: at(-5), prediction_deadline: at(1) }),
      ),
      sort,
      NOW,
    ).map((p) => p.poolName)

  it('⚠ Ending Soon is the next picks lock, never the season’s end; nothing to lock goes last', () => {
    expect(names('locks')).toEqual(['Liga', 'PL', 'Over'])
  })
  it('newest and most players', () => {
    expect(names('newest')).toEqual(['Over', 'PL', 'Liga'])
    expect(names('members')).toEqual(['Liga', 'PL', 'Over'])
  })
})

describe('a Last Man Standing round under way', () => {
  it('has nothing for a joiner to lock, so Ending Soon puts it last', () => {
    const facts = new Map([['a', { round: { number: 3, startsAt: 16, lockAt: at(-90), entries: 9, standing: 4 } }]])
    const pools = toDiscoverPools([row({ league_mode: 'last_man_standing' }), row({ pool_id: 'b' })], new Map(), WEEKS, NOW, facts)
    expect(sortDiscoverPools(pools, 'locks', NOW).map((p) => p.poolId)).toEqual(['b', 'a'])
  })
})

describe('the search route', () => {
  it('leaves archived pools out — archiving does not change `status`', () => {
    const code = readFileSync(new URL('../../../app/api/pools/search/route.ts', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')
    expect(code).toMatch(/\.is\('archived_at', null\)/)
  })
  it('⚠ a failed read of the game facts never costs the list', () => {
    const code = readFileSync(new URL('../../../app/api/pools/search/route.ts', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')
    expect(code).toMatch(/rpc\('public_pool_game_facts'/)
    expect(code.match(/const readError = .*/)![0]).not.toContain('factsRes')
  })
})

describe('migration 222', () => {
  const sql = readFileSync(new URL('../../migrations/222_a_public_pool_says_where_its_game_is.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '')
  it('answers for public pools only, to signed-in members only, and never says who', () => {
    expect(sql).toMatch(/and p\.is_private = false/)
    expect(sql).toMatch(/revoke all on function public\.public_pool_game_facts\(uuid\[\]\) from public, anon/)
    const built = [...sql.matchAll(/'(\w+)',/g)].map((m) => m[1])
    expect(built).toContain('standing')
    expect(built.filter((key) => /id$|name|entry|user/i.test(key))).toEqual([])
  })
})
