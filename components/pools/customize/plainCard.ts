import type { WebPoolCard } from '@/lib/pools/webCard'

/** A pool's card with its name, game and league but no numbers: the preview for somebody who isn't in it. */
export function plainCard(p: { poolId: string; poolName: string; league: number | null; predictionMode: string; leagueMode: string | null }): WebPoolCard {
  return {
    poolId: p.poolId,
    poolName: p.poolName,
    externalLeagueId: p.league,
    predictionMode: p.predictionMode,
    leagueMode: p.leagueMode,
    isAdmin: false,
    memberCount: 0,
    brand: null,
    finishedLabel: null,
    cells: [
      { kind: 'value', value: '—', caption: 'Rank', muted: true },
      { kind: 'value', value: '0', caption: 'Points', muted: true },
      { kind: 'ring', caption: 'Picks' },
    ],
    status: { kind: 'open' },
    ring: { completed: 0, total: 0, singleDecision: false },
    home: { rank: '—', of: null, rankMuted: true, faces: [], more: 0, points: '0 pts', lms: null },
    // A preview is never sorted; the facts are only there to complete the card.
    order: {
      name: p.poolName, status: 'open', joinedAt: new Date(0).toISOString(), totalPoints: 0,
      askingForPicks: false, picksStarted: false, nextLock: null, pinnedAt: null,
    },
  }
}
