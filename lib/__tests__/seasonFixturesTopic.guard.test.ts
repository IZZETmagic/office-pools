import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { seasonFixturesTopic as webTopic } from '@/lib/league/fixturesTopic'
import { seasonFixturesTopic as appTopic } from '../../mobile/lib/fixturesBroadcast'

// =============================================================
// ONE NAME FOR A SEASON'S FIXTURE TOPIC, IN THREE PLACES
// =============================================================
// Migration 203 sends live fixture state to `season:{id}:fixtures`, and its
// read rule decides who may join. The website and the app each build the
// topic name themselves (the app can't import from the web's lib). If any of
// the three drift, nothing fails: the channel just goes quiet. This holds
// them together.
// =============================================================

const ROOT = join(__dirname, '..', '..')
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8')
const MIGRATION = read('lib/migrations/203_a_fixture_update_goes_out_once_per_season.sql')

const SEASON = '8cbb871e-f21a-4810-bae1-69f517142bf9'
const POOL = '93c4115a-43da-47b7-9c99-463bbd95c053'

/** The read rule's topic pattern, lifted out of the migration as written. */
function policyPattern(): RegExp {
  const m = MIGRATION.match(/realtime\.topic\(\) ~ '([^']+)'/)
  if (!m) throw new Error('203 has no realtime.topic() pattern')
  return new RegExp(m[1])
}

describe('season fixture topic', () => {
  it('the website and the app build the same name', () => {
    expect(webTopic(SEASON)).toBe(appTopic(SEASON))
    expect(webTopic(SEASON)).toBe(`season:${SEASON}:fixtures`)
  })

  it('the migration sends to that same name', () => {
    expect(MIGRATION).toContain(`'season:' || s.season_id::text || ':fixtures'`)
  })

  it('the read rule admits that name and nothing near it', () => {
    const re = policyPattern()
    expect(re.test(webTopic(SEASON))).toBe(true)
    // Not a pool's topic: those stay under 060's membership rule.
    expect(re.test(`pool:${POOL}:leaderboard`)).toBe(false)
    expect(re.test(`season:${SEASON}:fixtures:extra`)).toBe(false)
    expect(re.test(`season:${SEASON}:chat`)).toBe(false)
    expect(re.test(`xseason:${SEASON}:fixtures`)).toBe(false)
    expect(re.test('season:not-a-uuid:fixtures')).toBe(false)
  })

  it('the read rule is read-only, for signed-in users', () => {
    expect(MIGRATION).toMatch(/FOR SELECT\s+TO authenticated/)
    expect(MIGRATION).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL)/)
  })
})

describe('who listens where', () => {
  it('the website hears fixtures on the season topic, not the pool topic', () => {
    const src = read('app/pools/[pool_id]/PoolDetail.tsx')
    expect(src).toContain('.channel(seasonFixturesTopic(seasonId)')
    // Exactly one binding, and it is the season channel's.
    expect(src.match(/event: 'fixtures_update'/g)).toHaveLength(1)
  })

  it('the app match feed and live duel use the season topic', () => {
    expect(read('mobile/lib/useTournamentMatches.ts')).toContain(
      'leaseBroadcast(seasonFixturesTopic(seasonId)',
    )
    expect(read('mobile/lib/useDuelLive.ts')).toContain('seasonFixturesTopic(seasonId)')
  })

  it('the league route sends the season id the app needs for that', () => {
    expect(read('app/api/pools/[pool_id]/league/route.ts')).toContain(
      'league_season_id: pool.league_season_id,',
    )
  })
})
