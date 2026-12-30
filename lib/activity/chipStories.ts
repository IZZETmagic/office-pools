// Showdown's chips in Activity: your opponent played one, yours came back, an admin turned them on.
//
// ⚠ THE FEED READS AS THE SERVER, so the database's rule about who may see a duel does not apply to it. This
// file is where a walk-out nobody has watched yet is kept a secret.
//
// PURE — tested in __tests__/chipStories.test.ts. The reads are in readChipStories.ts.

import { CHIP_NAMES, chipsVisible, type ChipKey, type PlayedChip } from '@/lib/league/duelChips'
import type { FeedItem } from './feed'

export type ChipStoryPool = {
  poolId: string
  poolName: string
  joinedAt: string
  chipsFrom: number | null
  /** When an admin last turned chips on or off, and who. Null in a pool made with them. */
  chipsSetAt: string | null
  chipsSetBy: string | null
}
export type ChipStoryChip = {
  chipId: string
  entryId: string
  chip: ChipKey
  /** The called match, as 'EVE v AST'. */
  matchLabel: string | null
  playedAt: string
  returnedAt: string | null
  returned: PlayedChip['returned']
}
export type ChipStoryDuel = {
  duelId: string
  poolId: string
  matchweek: number
  entryA: string
  entryB: string | null
  settled: boolean
  lockAt: string | null
  chips: ChipStoryChip[]
}
export type ChipStoryInput = {
  viewerId: string
  pools: ChipStoryPool[]
  duels: ChipStoryDuel[]
  /** The viewer's own entries, each with the last duel whose walk-out it has watched. */
  revealSeen: Map<string, string | null>
  nameByEntry: Map<string, string>
  now: number
}

function whyBack(returned: PlayedChip['returned'], opponent: string, matchweek: number, match: string): string | null {
  switch (returned) {
    case 'opponent_no_picks': return `${opponent} made no picks in Matchweek ${matchweek}`
    case 'opponent_left': return `${opponent} left the pool`
    case 'match_moved': return `${match} was moved`
    case 'no_result': return `${match} had no result`
    default: return null
  }
}

export function buildChipStories(i: ChipStoryInput): FeedItem[] {
  const pools = new Map(i.pools.map((p) => [p.poolId, p]))
  const row = (r: Pick<FeedItem, 'activity_id' | 'activity_type' | 'title' | 'body' | 'icon' | 'color_key' | 'metadata' | 'created_at'>, poolId: string): FeedItem =>
    ({ ...r, pool_id: poolId, is_read: true })

  const turnedOn = i.pools.flatMap((p) => {
    if (p.chipsFrom === null || p.chipsSetAt === null || p.chipsSetBy === i.viewerId) return []
    if (Date.parse(p.joinedAt) > Date.parse(p.chipsSetAt)) return []
    return [row({
      activity_id: `chips_on-${p.poolId}-${p.chipsSetAt}`,
      activity_type: 'chips_on',
      title: `Chips start at Matchweek ${p.chipsFrom}`,
      body: 'Three to play on your duels each half of the season',
      icon: 'flame.fill',
      color_key: 'primary',
      metadata: { pool_name: p.poolName },
      created_at: p.chipsSetAt,
    }, p.poolId)]
  })

  const played = i.duels.flatMap((d) => {
    const pool = pools.get(d.poolId)
    if (!pool) return []
    const inPlay = d.lockAt !== null && Date.parse(d.lockAt) <= i.now

    return d.chips.flatMap((c) => {
      const other = c.entryId === d.entryA ? d.entryB : d.entryA
      const metadata = { pool_name: pool.poolName, chip: c.chip, matchweek_number: d.matchweek }

      if (i.revealSeen.has(c.entryId)) {
        if (c.returnedAt === null) return []
        const opponent = (other && i.nameByEntry.get(other)) || 'Your opponent'
        return [row({
          activity_id: `chip_back-${c.chipId}`,
          activity_type: 'chip_back',
          // As every other screen says it: "Your Call-Out", not "Your The Call-Out".
          title: `Your ${CHIP_NAMES[c.chip].replace(/^The /, '')} is back`,
          body: whyBack(c.returned, opponent, d.matchweek, c.matchLabel ?? 'The match'),
          icon: 'bolt.fill',
          color_key: 'accent',
          metadata,
          created_at: c.returnedAt,
        }, d.poolId)]
      }

      if (other === null || !i.revealSeen.has(other)) return []
      const revealSeenDuel = i.revealSeen.get(other) ?? null
      if (!chipsVisible({ duelId: d.duelId, settled: d.settled, inPlay, revealSeenDuel })) return []
      const name = i.nameByEntry.get(c.entryId) || 'Your opponent'
      return [row({
        activity_id: `chip_played-${c.chipId}`,
        activity_type: 'chip_played',
        title: `${name} played ${CHIP_NAMES[c.chip]}${c.matchLabel ? ` on ${c.matchLabel}` : ''}`,
        body: null,
        icon: 'target',
        color_key: 'success',
        metadata,
        created_at: c.playedAt,
      }, d.poolId)]
    })
  })

  return [...turnedOn, ...played]
}
