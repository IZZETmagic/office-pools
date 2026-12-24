'use client'

// Dev harness: the Discover card and its popup for every game — Pick'em, Showdown, Last Man Standing,
// Predict the Table and the cups — plain and in a pool's own design. Only two public pools exist and both
// are Pick'em, so this is the only place the others can be seen. The REAL components render from sample
// pools. Production never serves /dev-harness (see ../layout.tsx). Sample pools and people only.
//
// Click a card for its popup, or open one with `?pool=<poolId>`. ⚠ Join is the real button: a sample code
// does not exist, so it answers "not found".

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { DiscoverPoolCard } from '@/components/pools/DiscoverPoolCard'
import { PoolPreviewModal } from '@/components/pools/PoolPreviewModal'
import { resolveDesign } from '@/lib/pools/design'
import type { TableFacts } from '@/lib/pools/discoverCard'
import type { DiscoverPool } from '@/lib/pools/discoverPool'
import { pointsCards } from '@/lib/pools/poolPreview'

// Matchweek 17 of 38 locks on Boxing Day morning.
const NOW = new Date('2026-12-24T18:00:00Z')
const CLOCK = {
  openMatchweek: 17,
  openLockAt: '2026-12-26T11:30:00Z',
  openFixtureCount: 10,
  openLockLeadMinutes: 60,
  total: 38,
  lockAt: { 17: '2026-12-26T11:30:00Z', 18: '2026-12-29T18:30:00Z', 19: '2027-01-02T11:30:00Z' },
}
const PRICES = {
  group_exact_score: 100, group_correct_difference: 75, group_correct_result: 50,
  round_32_multiplier: 2, round_16_multiplier: 4, quarter_final_multiplier: 6,
  semi_final_multiplier: 8, third_place_multiplier: 8, final_multiplier: 16,
  pso_enabled: true, pso_exact_score: 100, pso_correct_difference: 75, pso_correct_result: 50,
}
const TABLE: TableFacts = {
  clubs: 20, bandsOnly: false, exact: 100, step: 20, champion: 500, top: 100, topSet: 250,
  europa: 50, conference: null, relegation: 100, topN: 4, relegationN: 3,
}

const LOGO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#fff"/><path d="M6 26c5-6 9-6 14 0s9 6 14 0v8H6z" fill="#1F6F8B"/><circle cx="20" cy="14" r="6" fill="#F2A93B"/></svg>')
const design = (name: string, color: string, accent: string, mark: { logo?: string; emoji?: string }, league: number) =>
  resolveDesign({ brand_name: name, brand_emoji: mark.emoji ?? null, brand_color: color, brand_accent: accent, brand_logo_url: mark.logo ?? null }, league)

function sample(over: Partial<DiscoverPool> & Pick<DiscoverPool, 'poolId' | 'poolName'>): DiscoverPool {
  const pool = {
    poolCode: 'SAMPLE00',
    description: null,
    createdAt: '2026-10-04T12:00:00Z',
    predictionMode: 'league_pickem',
    leagueMode: 'pickem',
    leagueDepth: 'scores',
    leagueStartMatchweek: null,
    leagueTableLockAt: null,
    predictionDeadline: null,
    externalLeagueId: 39,
    memberCount: 24,
    maxParticipants: null,
    maxEntriesPerUser: 1,
    adminName: 'tomwest',
    brand: null,
    seasonClock: CLOCK,
    gameFacts: null,
    ...over,
  }
  return { ...pool, points: pointsCards(pool, PRICES) }
}

const round = (over: object = {}) => ({ round: { number: 3, startsAt: 14, lockAt: '2026-12-05T11:30:00Z', entries: 12, standing: 7, ...over } })
const LMS = { leagueMode: 'last_man_standing', leagueDepth: null }
const CUP = { externalLeagueId: 1, leagueMode: null, leagueDepth: null, seasonClock: null }

const POOLS: DiscoverPool[] = [
  sample({ poolId: 'pickem', poolName: 'The Friday Five' }),
  sample({ poolId: 'showdown', poolName: 'Oak Street Showdown', leagueMode: 'showdown', gameFacts: { firstDuel: 18 }, memberCount: 12 }),
  sample({ poolId: 'lms', poolName: 'Survivors', ...LMS, gameFacts: round(), memberCount: 12 }),
  sample({ poolId: 'lms-open', poolName: 'Last One In', ...LMS, gameFacts: round({ number: 4, startsAt: 17, lockAt: '2026-12-26T11:30:00Z', standing: 12 }), externalLeagueId: 140 }),
  sample({ poolId: 'lms-big', poolName: 'Two Hundred Survivors', ...LMS, gameFacts: round({ entries: 192, standing: 104 }), memberCount: 192 }),
  sample({ poolId: 'table', poolName: 'Final Table', leagueMode: 'table', leagueDepth: null, leagueTableLockAt: '2026-12-31T12:00:00Z', gameFacts: { table: TABLE } }),
  sample({ poolId: 'table-closed', poolName: 'Table Talk', leagueMode: 'table', leagueDepth: null, leagueTableLockAt: '2026-08-15T12:00:00Z', gameFacts: { table: TABLE }, externalLeagueId: 135 }),
  sample({ poolId: 'cup', poolName: 'Office World Cup', ...CUP, predictionMode: 'progressive', gameFacts: { stage: { key: 'round_16', lockAt: '2026-12-27T00:00:00Z' } }, memberCount: 35 }),
  sample({ poolId: 'cup-full', poolName: 'All In Before Kick-off', ...CUP, predictionMode: 'full_tournament', predictionDeadline: '2026-12-30T18:00:00Z' }),
  sample({ poolId: 'cup-bracket', poolName: 'Bracket Busters', ...CUP, predictionMode: 'bracket_picker', predictionDeadline: '2026-12-30T18:00:00Z' }),
  // The same games in a pool's own design, where the league's logo leads the strip.
  sample({ poolId: 'd-pickem', poolName: 'The Friday Five', brand: design('Bayview Bank', '#0F2A44', '#1F6F8B', { logo: LOGO }, 39) }),
  sample({ poolId: 'd-showdown', poolName: 'Oak Street Showdown', leagueMode: 'showdown', gameFacts: { firstDuel: 18 }, externalLeagueId: 140, brand: design('Oak Street', '#F4E7B8', '#2E7D4F', { emoji: '🌳' }, 140) }),
  sample({ poolId: 'd-lms', poolName: 'Survivors', ...LMS, gameFacts: round({ entries: 192, standing: 104 }), externalLeagueId: 135, brand: design('Calcio Club', '#111827', '#F2A93B', { emoji: '🔥' }, 135) }),
  sample({ poolId: 'd-table', poolName: 'Final Table', leagueMode: 'table', leagueDepth: null, leagueTableLockAt: '2026-12-31T12:00:00Z', gameFacts: { table: { ...TABLE, clubs: 18 } }, externalLeagueId: 78, brand: design('Die Runde', '#FFD100', '#111827', { emoji: '📋' }, 78) }),
  sample({ poolId: 'd-cup', poolName: 'Office World Cup', ...CUP, predictionMode: 'progressive', gameFacts: { stage: { key: 'round_16', lockAt: '2026-12-27T00:00:00Z' } }, brand: design('Bayview Bank', '#7A1F2B', '#C9A227', { logo: LOGO }, 1) }),
  sample({ poolId: 'd-ucl', poolName: 'Midweek Nights', externalLeagueId: 2, brand: design('Peak Outdoors', '#0B3C6F', '#5FB3E6', { emoji: '⛰️' }, 2) }),
  sample({ poolId: 'd-l1', poolName: 'Ligue des Amis', externalLeagueId: 61, brand: design('Les Amis', '#1B4D3E', '#E3A12B', { emoji: '🥐' }, 61) }),
  // No picture of its own: the league's logo is already the tile, so it is not drawn twice.
  sample({ poolId: 'd-nopic', poolName: 'Colours Only', brand: design('Five-a-Side Club', '#5B21B6', '#F2A93B', {}, 39) }),
]

function Harness() {
  const wanted = useSearchParams().get('pool')
  const [open, setOpen] = useState<DiscoverPool | null>(() => POOLS.find((p) => p.poolId === wanted) ?? null)
  return (
    <main className="min-h-screen bg-snow p-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {POOLS.map((pool, i) => (
          <DiscoverPoolCard key={pool.poolId} pool={pool} now={NOW} index={i} onOpen={() => setOpen(pool)} />
        ))}
      </div>
      {open && <PoolPreviewModal pool={open} now={NOW} onClose={() => setOpen(null)} />}
    </main>
  )
}

export default function Page() {
  return (
    <Suspense>
      <Harness />
    </Suspense>
  )
}
