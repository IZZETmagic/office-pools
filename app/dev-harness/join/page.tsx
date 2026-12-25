import { headers } from 'next/headers'
import { JoinPoolClient } from '@/app/join/[pool_code]/JoinPoolClient'
import { poolJoinability } from '@/lib/poolStatus'
import type { GameFacts, SeasonClock } from '@/lib/pools/discoverCard'
import type { DiscoverPool } from '@/lib/pools/discoverPool'
import { resolveDesign } from '@/lib/pools/design'
import { pointsCards } from '@/lib/pools/poolPreview'
import { serverViewerClock } from '@/lib/viewerClock'

// Dev harness (not served on the public site — see ../layout.tsx): the invite page for a sample pool.
//   ?mode=pickem|showdown|last_man_standing|table|cup   ?color=FFD100&accent=0F2A44&emoji=⚽&logo=<url>
//   ?league=39   ?in=1 signed in   ?closed=1   ?name=…   ?desc=…
// Sample data only: nothing is read, and its pool id is made up, so its button cannot join a real pool.
export const dynamic = 'force-dynamic'

type Query = Partial<Record<'mode' | 'color' | 'accent' | 'emoji' | 'logo' | 'league' | 'in' | 'closed' | 'name' | 'desc', string>>

const HOUR = 3_600_000

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams
  const league = q.league ? Number(q.league) : 39
  const mode = q.mode ?? 'pickem'
  const cup = mode === 'cup'
  const clock = serverViewerClock((await headers()).get('x-vercel-ip-timezone'))
  const at = (hours: number) => new Date(clock.now + hours * HOUR).toISOString()
  const seasonClock: SeasonClock | null = cup
    ? null
    : { openMatchweek: 17, openLockAt: at(41.5), openFixtureCount: 10, openLockLeadMinutes: 60, total: 38, lockAt: {} }
  const facts: Record<string, GameFacts> = {
    showdown: { firstDuel: 18 },
    last_man_standing: { round: { number: 3, startsAt: 14, lockAt: at(-400), entries: 12, standing: 7 } },
    table: { table: { clubs: 20, bandsOnly: false, exact: 100, step: 20, champion: 500, top: 100, topSet: 250, europa: 50, conference: 25, relegation: 100, topN: 4, relegationN: 3 } },
    cup: { stage: { key: 'round_16', lockAt: at(41.5) } },
  }
  const pool = {
    poolId: 'harness-not-a-pool',
    poolName: q.name ?? 'Sunshine League',
    poolCode: 'SAMPLE01',
    description: q.desc ?? null,
    createdAt: '2026-10-04T02:30:00Z',
    predictionMode: cup ? 'progressive' : 'league_pickem',
    leagueMode: cup ? null : mode,
    leagueDepth: 'scores',
    leagueStartMatchweek: null,
    leagueTableLockAt: mode === 'table' ? at(200) : null,
    predictionDeadline: null,
    externalLeagueId: league,
    memberCount: 12,
    maxParticipants: null,
    maxEntriesPerUser: 1,
    adminName: 'tomwest',
    brand: resolveDesign(
      { brand_name: q.color ? 'Office League' : null, brand_emoji: q.logo ? null : (q.emoji ?? null), brand_color: q.color ? `#${q.color}` : null, brand_accent: q.accent ? `#${q.accent}` : null, brand_logo_url: q.logo ?? null },
      league,
    ),
    seasonClock,
    gameFacts: facts[mode] ?? null,
  }
  const sample: DiscoverPool = { ...pool, points: pointsCards(pool, { group_exact_score: 100, group_correct_difference: 75, group_correct_result: 50 }) }
  return (
    <JoinPoolClient
      pool={sample}
      signedIn={q.in === '1'}
      closedReason={poolJoinability({ status: 'open', accepting_members: q.closed !== '1' }).reason}
      serverClock={clock}
    />
  )
}
