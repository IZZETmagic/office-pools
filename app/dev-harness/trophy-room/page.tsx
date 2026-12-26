'use client'

// Dev harness: the Trophy Room, from sample pools. &theme=dark, &v=none (nothing won), &v=failed (every read
// failed), &phone=1 holds the page at a phone's width. Production never serves /dev-harness (see ../layout.tsx).

import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'

import { TrophyRoom } from '@/app/profile/_doors/TrophyRoom'
import { roomTrophies, type RoomTrophyRow } from '@/lib/league/trophies'
import { tallyBadges } from '@/lib/profile/trophies'

const POOLS = {
  grief: { poolId: 'p1', poolName: 'Monday Grief', league: 39, matches: 330 },
  liga: { poolId: 'p2', poolName: 'La Liga Lunch Club', league: 140, matches: 380 },
  long: { poolId: 'p3', poolName: 'The Very Long Pool Name That Never Quite Fits', league: 78, matches: 306 },
}
const won = (pool: keyof typeof POOLS, trophy: string, occasions: (number | string)[], over: Partial<RoomTrophyRow> = {}): RoomTrophyRow[] =>
  occasions.map((o) => ({ ...POOLS[pool], trophy, occasion: String(o), matchweek: typeof o === 'number' ? o : 12, match: null, entryName: 'Mia', canOpen: true, ...over }))

const ROWS = [
  ...won('grief', 'on_fire', [8, 12]), ...won('liga', 'on_fire', [9, 11, 17]), ...won('long', 'on_fire', [4]),
  ...won('grief', 'ice_breaker', [6, 7, 8, 9, 11, 12, 13, 14, 15, 16]),
  ...won('grief', 'stadium_regular', ['2026-10', '2026-11']), ...won('grief', 'knockout', [15]),
  ...won('liga', 'sharpshooter', ['season']), ...won('long', 'sharpshooter', ['season']),
  ...won('grief', 'manager_of_the_month', ['2026-11'], { canOpen: false }), ...won('liga', 'big_match', [10]),
  ...won('long', 'perfect_week', [3]), ...won('long', 'perfect_week', [5], { entryName: 'Mia again' }),
]
const BADGES = tallyBadges(
  ['oracle', 'oracle', 'sharpshooter', 'dark_horse', 'on_fire', 'lightning_rod'].map((badgeId, i) => ({
    badgeId, poolId: `w${i % 2}`, poolName: i % 2 ? 'Office Cup' : 'Family Cup', unlockedAt: `2026-07-0${i + 1}T12:00:00Z`, entryName: 'Mia',
  })),
)
const PODIUM = { first: 1, second: 0, third: 1, finishes: [{ poolId: 'w0', poolName: 'Family Cup', rank: 1 as const, field: 14 }, { poolId: 'w1', poolName: 'Office Cup', rank: 3 as const, field: 40 }] }

const VIEWS = {
  full: { trophies: roomTrophies(ROWS), badges: BADGES, podium: PODIUM },
  none: { trophies: [], badges: [], podium: { first: 0, second: 0, third: 0, finishes: [] } },
  failed: { trophies: null, badges: null, podium: null },
}

function View() {
  const q = useSearchParams()
  const view = VIEWS[(q.get('v') as keyof typeof VIEWS) ?? 'full'] ?? VIEWS.full
  return (
    <div className={q.get('theme') === 'dark' ? 'dark dark-scope' : ''}>
      <main className="min-h-screen bg-surface-secondary text-ink" style={q.get('phone') ? { width: 390, margin: '0 auto' } : undefined}>
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <TrophyRoom {...view} />
        </div>
      </main>
    </div>
  )
}

export default function TrophyRoomHarness() {
  return (
    <Suspense>
      <View />
    </Suspense>
  )
}
